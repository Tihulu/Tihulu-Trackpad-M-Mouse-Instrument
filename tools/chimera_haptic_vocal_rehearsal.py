"""Render public, deterministic CHIMERA fixtures and inspect offline haptic plans.

No user audio, device activation, installed AU, or physical acceptance.
"""
import argparse
import hashlib
import json
import math
from pathlib import Path
import statistics
import struct
import subprocess
import wave


CASES = {
    "en": ("text", "A small bird sings.", "Little bird"),
    "tr": ("turkish", "İki ışık, küçük kuş göğe uçar.", "Küçük kuş"),
}
NOTES = [57.0, 57.0 + 12.0 / 53.0, 69.0]
SCORE_STEP_CENTS = 1200.0 / 53.0


def require(condition, message):
    if not condition:
        raise ValueError(message)


def invoke(binary, *args):
    run = subprocess.run([str(binary), *map(str, args)], check=True,
                         stdout=subprocess.PIPE, text=True, timeout=180)
    return run.stdout


def write_json(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, allow_nan=False, indent=2) + "\n",
                    encoding="utf-8")


def prepare_pcm(source, prepared):
    with wave.open(str(source), "rb") as wav:
        require((wav.getnchannels(), wav.getsampwidth(), wav.getframerate(), wav.getcomptype())
                == (1, 2, 48000, "NONE"), f"{source.name}: expected mono 48 kHz PCM16")
        count = wav.getnframes()
        require(1920 <= count <= 240000, f"{source.name}: expected 40 ms to 5 s; no truncation")
        data = wav.readframes(count)
    require(len(data) == count * 2, f"{source.name}: truncated WAV")
    values = struct.unpack(f"<{count}h", data)
    # Fixed 3:1 box-filter decimation for this analysis fixture, not a
    # production audio resampler. Retain the prepared audio for comparison.
    decimated = [round(sum(values[i:i+3]) / 3) for i in range(0, count - 2, 3)]
    samples = [v / 32768.0 for v in decimated]
    require(max(map(abs, samples)) > 0.005, f"{source.name}: unexpectedly silent")
    with wave.open(str(prepared), "wb") as out:
        out.setnchannels(1)
        out.setsampwidth(2)
        out.setframerate(16000)
        out.writeframes(struct.pack(f"<{len(decimated)}h", *decimated))
    return {"sampleRate": 16000, "samples": samples}


def validate_plan(plan, seconds, label):
    require(plan.get("hardware") is False and plan.get("analysisOnly") is True,
            f"{label}: expected analysis-only output")
    events = plan["events"]
    require(isinstance(events, list) and events, f"{label}: no haptic events")
    last = -1.0
    for event in events:
        t, frame = event["time"], event["frame"]
        require(math.isfinite(t) and last <= t <= seconds, f"{label}: event time")
        last = t
        require(0.5 <= frame["durationMS"] <= 120 and 0 <= frame["level"] <= 1,
                f"{label}: event bounds")
        tones = frame["tones"]
        require(1 <= len(tones) <= 6, f"{label}: tone count")
        for tone in tones:
            require(98 <= tone["frequencyHz"] <= 3951 and 0 <= tone["amplitude"] <= 1,
                    f"{label}: tone bounds")
    rows = plan["analysisFrames"]
    require(len(rows) == plan["frames"], f"{label}: missing diagnostics")
    return rows


def pitch_report(rows):
    result = []
    for i, midi in enumerate(NOTES):
        # t0=0.3 s, 2 beats at 120 BPM => one second per note.
        start = 0.3 + i + 0.35
        end = 0.3 + i + 0.80
        hz = 440 * 2 ** ((midi - 69) / 12)
        observed = [row["fundamentalHz"] for row in rows
                    if start <= row["time"] < end and row["fundamentalHz"] is not None
                    and math.isfinite(row["fundamentalHz"]) and row["fundamentalHz"] > 0]
        median = statistics.median(observed) if observed else None
        cents = 1200 * math.log2(median / hz) if median is not None else None
        result.append({"scoreHz": hz, "windowStart": start, "windowEnd": end,
                       "voicedWindows": len(observed), "estimatedHz": median,
                       "centsFromScore": cents,
                       "within15CentsOfScore": cents is not None and abs(cents) <= 15})
    return result


def singing_score_check(comparison):
    # Each sustained note has 45 diagnostic hops in its scoring window.
    # An accurate median from only a few voiced hops cannot pass the fixture.
    notes_pass = all(note["voicedWindows"] >= 23 and note["within15CentsOfScore"]
                     for note in comparison)
    low, high = (note["estimatedHz"] for note in comparison[:2])
    step = 1200 * math.log2(high / low) if low and high else None
    # An identical pitch midway between the first two notes can pass both
    # absolute tolerances. Require the measured rise to resolve one EDO step.
    step_pass = step is not None and abs(step - SCORE_STEP_CENTS) < SCORE_STEP_CENTS / 2
    return {"measuredStepCents": step, "targetStepCents": SCORE_STEP_CENTS,
            "sustainedNotesPass": notes_pass, "microtonalStepPass": step_pass,
            "passed": notes_pass and step_pass}


def rehearsal(chimera, engine, output, upstream, tihulu):
    output.mkdir(parents=True, exist_ok=False)
    report = {"upstreamCommit": upstream, "tihuluCommit": tihulu,
              "fixtureValidation": "offline only", "physicalAcceptance": "NOT_RUN",
              "pronunciationAcceptance": "NOT_RUN", "auHostAcceptance": "NOT_RUN",
              "cases": []}
    for lang, (command, speech, lyrics) in CASES.items():
        speech_path = output / f"{lang}-speech.wav"
        invoke(chimera, "render", command, speech_path, speech, "female")
        syllables = json.loads(invoke(chimera, "syllables", lyrics, lang))
        require(isinstance(syllables, list) and len(syllables) == 3,
                f"{lang}: expected three syllables for the reference score")
        score = output / f"{lang}-score.json"
        write_json(score, {"lang": lang, "lyrics": lyrics, "bpm": 120,
                           "t0": 0.3, "vibrato": 0, "notes": [[n, 2] for n in NOTES]})
        song_path = output / f"{lang}-song.wav"
        invoke(chimera, "render", "notes", score, song_path, "female")
        for kind, source in (("speech", speech_path), ("song", song_path)):
            stem = f"{lang}-{kind}"
            pcm = prepare_pcm(source, output / f"{stem}-16k.wav")
            seconds = len(pcm["samples"]) / 16000
            pcm_path = output / f"{stem}-pcm.json"
            write_json(pcm_path, pcm)
            row = {"language": lang, "mode": kind, "seconds": seconds,
                   "pcmSamples": len(pcm["samples"]), "pcmJSONBytes": pcm_path.stat().st_size,
                   "drySHA256": hashlib.sha256(source.read_bytes()).hexdigest()}
            commands = [("speech", ["voice", "analyze", pcm_path, "--include-analysis"])]
            if kind == "song":
                commands.append(("singing", ["voice", "sing", pcm_path]))
            for name, args in commands:
                plan = json.loads(invoke(engine, *args))
                frames = validate_plan(plan, seconds, f"{stem}/{name}")
                write_json(output / f"{stem}-{name}-haptics.json", plan)
                summary = {"frames": plan["frames"], "events": len(plan["events"])}
                if kind == "song":
                    summary["scoreComparison"] = pitch_report(frames)
                    if name == "singing":
                        summary["scoreCheck"] = singing_score_check(summary["scoreComparison"])
                row[name] = summary
            pcm_path.unlink()
            report["cases"].append(row)
    require(len(report["cases"]) == 4, "Missing bilingual fixtures")
    write_json(output / "report.json", report)
    print(json.dumps(report, ensure_ascii=False, allow_nan=False, indent=2))
    for row in report["cases"]:
        if row["mode"] == "song":
            require(row["singing"]["scoreCheck"]["passed"],
                    f"{row['language']}: singing pitch regression; see report.json")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ("chimera", "engine", "output"):
        parser.add_argument(f"--{name}", type=Path, required=True)
    parser.add_argument("--upstream-commit", required=True)
    parser.add_argument("--tihulu-commit", required=True)
    args = parser.parse_args()
    rehearsal(args.chimera.resolve(strict=True), args.engine.resolve(strict=True),
              args.output.resolve(), args.upstream_commit, args.tihulu_commit)


if __name__ == "__main__":
    main()
