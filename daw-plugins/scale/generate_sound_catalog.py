"""Compile Scale Piano's shared sound bank into bounded, allocation-free DSP data."""
import argparse
import json
import math
from pathlib import Path, PurePosixPath


LEGACY_IDS = (
    "grand-piano", "electric-piano", "drawbar-organ", "baglama", "oud", "kanun-sampled", "kanun",
    "ney", "tanbur", "kemence", "mey", "analog-lead", "warm-pad", "pulse-keys", "sub-bass",
    "bright-piano", "upright-piano", "reed-electric-piano", "clavinet", "harpsichord", "church-organ",
    "reed-organ", "accordion", "nylon-guitar", "steel-guitar", "muted-guitar", "harp", "mandolin",
    "violin", "viola", "cello", "string-ensemble", "flute", "clarinet", "oboe", "bassoon", "trumpet",
    "french-horn", "trombone", "marimba", "vibraphone", "glockenspiel", "tubular-bell", "celesta",
    "finger-bass", "picked-bass", "acoustic-bass", "glass-pad", "soft-lead", "saw-pad",
)
EXPANSION_IDS = (
    "cura", "divan-sazi", "cumbus", "kabak-kemane", "yayli-tanbur", "kaval", "zurna", "tulum",
    "sitar", "sarod", "bouzouki-warm", "charango", "koto", "shamisen", "balalaika", "santur",
    "clean-electric", "jazz-guitar", "funk-guitar", "chorus-guitar", "overdrive-guitar", "fuzz-guitar",
    "choir-ah", "choir-oo", "chamber-choir", "vocal-air", "vocoder", "kalimba-bright", "handpan", "steel-pan",
    "music-box", "wood-block", "crystal-bowl", "felt-grand", "tack-piano", "fm-keys", "harmonica",
    "bandoneon", "pizzicato", "double-bass", "piccolo", "alto-sax", "tenor-sax", "bass-clarinet",
    "muted-trumpet", "tuba",
)
MAX_PARTIALS = 16


def number(value, lower=0, upper=100000):
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
        raise ValueError(f"Not a finite sound-bank number: {value!r}")
    if not lower <= value <= upper:
        raise ValueError(f"Sound-bank number outside [{lower}, {upper}]: {value}")
    return repr(float(value))


def quoted(value):
    if not isinstance(value, str) or not value:
        raise ValueError("Missing sound-bank text")
    return json.dumps(value, ensure_ascii=False)


def generate(source, output):
    bank = json.loads(source.read_text(encoding="utf-8"))
    if bank["schema"] != 1:
        raise ValueError("Unsupported sound-bank schema")
    groups = {item["id"]: item["name"] for item in bank["groups"]}
    if len(groups) != len(bank["groups"]):
        raise ValueError("Repeated sound-bank group ID")
    entries = bank["presets"]
    if not entries or len(entries) > 256 or len({p["id"] for p in entries}) != len(entries):
        raise ValueError("Missing, repeated or unbounded sound IDs")
    automated_ids = LEGACY_IDS + EXPANSION_IDS
    if tuple(p["id"] for p in entries[:len(automated_ids)]) != automated_ids:
        raise ValueError("The existing sound IDs/order must remain stable; append new sounds")
    if set(groups) != {p["group"] for p in entries}:
        raise ValueError("Empty or undefined sound group")
    sample_banks = list(bank["sampleBanks"])
    sample_rows, filenames = [], set()
    for bank_index, bank_id in enumerate(sample_banks):
        anchors = bank["sampleBanks"][bank_id]
        if not anchors or len(anchors) > 64:
            raise ValueError("Missing or unbounded recorded sample bank")
        for sample in anchors:
            path = PurePosixPath(sample["file"])
            if len(path.parts) != 2 or path.parts[0] != "samples" or path.suffix != ".flac":
                raise ValueError("Sample must be a local samples/*.flac asset")
            if path.name in filenames or not (source.parent / str(path)).is_file():
                raise ValueError(f"Missing or repeated sample asset: {path}")
            filenames.add(path.name)
            sample_rows.append("    {" + ", ".join((str(bank_index), quoted(path.name),
                                                     number(sample["midi"], 0, 127))) + "}")
    if len(sample_rows) > 128:
        raise ValueError("Unbounded total sample count")
    rows = []
    for preset in entries:
        group = groups[preset["group"]]
        kind = preset["kind"]
        if kind not in ("harmonic", "inharmonic", "sample"):
            raise ValueError(f"Unknown sound synthesis kind: {kind}")
        partials, ratios = preset["partials"], preset["ratios"]
        adsr = preset["adsr"]
        if len(adsr) != 4 or len(partials) != len(ratios) or len(partials) > MAX_PARTIALS:
            raise ValueError(f"Invalid bounded oscillator/envelope data: {preset['id']}")
        if kind == "sample":
            if partials or preset["sampleBank"] not in sample_banks or any(adsr):
                raise ValueError("Recorded sounds must use real samples and their recorded envelope")
            sample_index = sample_banks.index(preset["sampleBank"])
        else:
            if not partials or not any(partials) or preset["sampleBank"] is not None:
                raise ValueError("Modeled sounds must contain their own partials")
            if kind == "harmonic" and any(r != i + 1 for i, r in enumerate(ratios)):
                raise ValueError("Harmonic ratios must agree with the shared periodic-wave bins")
            sample_index = -1
        values = [quoted(preset["id"]), quoted(preset["name"]["en"]), quoted(preset["name"]["tr"]),
                  quoted(preset["group"]), quoted(group["en"]), quoted(group["tr"]),
                  f"SoundKind::{kind}", str(len(partials)),
                  "{" + ", ".join(number(v, -8, 8) for v in partials) + "}",
                  "{" + ", ".join(number(v, 0.001, 64) for v in ratios) + "}",
                  "{" + ", ".join(number(v, 0, 1 if i == 2 else 30) for i, v in enumerate(adsr)) + "}"]
        for field, upper in (("cutoff", 24000), ("pair", 50), ("noise", 1), ("air", 1),
                             ("naturalDecay", 30), ("brightnessDecay", 30), ("gain", 4)):
            values.append(number(preset[field], 0, upper))
        values.append(str(sample_index))
        rows.append("    {" + ", ".join(values) + "}")
    lines = [
        "// Generated from studio/Resources/scale-piano/sound-bank.json. Do not edit.",
        "#pragma once", "#include <array>", "#include <cstddef>", "#include <iterator>", "#include <string_view>",
        "namespace tihulu::scale {", "enum class SoundKind { harmonic, inharmonic, sample };",
        "struct SoundGroup { const char* id; const char* label; };",
        "inline constexpr SoundGroup soundGroups[] = {",
        ",\n".join("    {" + quoted(key) + ", " + quoted(name["en"]) + "}" for key, name in groups.items()),
        "};", "inline constexpr int soundGroupCount = static_cast<int>(std::size(soundGroups));",
        f"inline constexpr int maxSoundPartials = {MAX_PARTIALS};",
        "struct SoundPreset {",
        "    const char* id; const char* label; const char* labelTR;",
        "    const char* group; const char* groupLabel; const char* groupLabelTR;",
        "    SoundKind kind; int partialCount;",
        "    std::array<double, maxSoundPartials> partials, ratios;",
        "    std::array<double, 4> adsr;",
        "    double cutoff, pair, noise, air, naturalDecay, brightnessDecay, gain;",
        "    int sampleBank;", "};", "inline constexpr SoundPreset sounds[] = {",
        ",\n".join(rows), "};", "inline constexpr int soundCount = static_cast<int>(std::size(sounds));",
        "inline int soundIndexForID(std::string_view id) {",
        "    for (int i = 0; i < soundCount; ++i) if (id == sounds[i].id) return i;",
        "    return 0;", "}",
        "struct SoundSampleReference { int bank; const char* filename; double midi; };",
        "inline constexpr SoundSampleReference soundSampleReferences[] = {",
        ",\n".join(sample_rows), "};",
        "inline constexpr std::size_t soundSampleCount = std::size(soundSampleReferences);", "}",
    ]
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text("\n".join(lines) + "\n", encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("catalog", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    generate(args.catalog, args.output)
