"""Export the canonical Swift/web scale catalogue into constexpr lookup tables."""
import argparse
import json
import math
from pathlib import Path


def generate(source, output):
    program = source.read_text(encoding="utf-8")
    start = program.index("const presets = ") + len("const presets = ")
    entries, _ = json.JSONDecoder().raw_decode(program[start:])
    if not entries or len({p["id"] for p in entries}) != len(entries):
        raise ValueError("Scale catalogue has missing or repeated IDs")
    # Chromatic mappings only need 12 slots alongside the original tuning degrees.
    lines = ["// Generated from the repository's canonical scale-catalog.mjs.",
             "#pragma once", "#include <array>", "namespace tihulu::scale {",
             "struct Preset { const char* id; const char* label; const char* group;",
             "    bool periodic; bool chromatic; const double* steps; int count;",
             "    std::array<int, 12> slots; };"]
    rows = []
    for i, preset in enumerate(entries):
        steps = preset["steps"]
        if not steps or steps[0] != 0 or any(not math.isfinite(x) for x in steps):
            raise ValueError(preset["id"])
        rounded = [math.floor(x + 0.5) for x in steps]
        chromatic = bool(preset["octavePeriodic"] and
                         all(0 <= k < 12 for k in rounded) and len(set(rounded)) == len(rounded))
        slots = [rounded.index(k) if chromatic and k in rounded else -1 for k in range(12)]
        lines.append(f"inline constexpr double steps{i}[] = {{" + ", ".join(map(str, steps)) + "};")
        fields = [json.dumps(preset[key], ensure_ascii=False) for key in ("id", "label", "group")]
        fields.extend((str(preset["octavePeriodic"]).lower(), str(chromatic).lower(),
                       f"steps{i}", str(len(steps)), "{" + ", ".join(map(str, slots)) + "}"))
        rows.append("    {" + ", ".join(fields) + "}")
    lines += ["inline constexpr Preset presets[] = {", ",\n".join(rows), "};", "}"]
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text("\n".join(lines) + "\n", encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("catalog", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    generate(args.catalog, args.output)
