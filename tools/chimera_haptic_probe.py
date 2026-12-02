"""Offline WAV adapter for the existing TIHULU voice analyzer; no device access."""
import argparse
import json
from pathlib import Path
import stat
import struct
import subprocess
import sys
import tempfile
import wave

RATE = 16000
MIN_SAMPLES = 400
MAX_SAMPLES = 80000
MAX_WAV_BYTES = 2 * 1024 * 1024


def read_pcm(path):
    path = Path(path)
    if not path.is_file() or path.stat().st_size > MAX_WAV_BYTES:
        raise ValueError("Expected a local regular WAV file of at most 2 MiB.")
    with path.open("rb") as stream:
        import os
        info = os.fstat(stream.fileno())
        if not stat.S_ISREG(info.st_mode) or info.st_size > MAX_WAV_BYTES:
            raise ValueError("Expected a bounded regular WAV file.")
        with wave.open(stream, "rb") as source:
            if (source.getnchannels(), source.getsampwidth(), source.getframerate(), source.getcomptype()) != (1, 2, RATE, "NONE"):
                raise ValueError("Use mono 16-bit PCM WAV at 16000 Hz; no implicit resampling.")
            count = source.getnframes()
            if not MIN_SAMPLES <= count <= MAX_SAMPLES:
                raise ValueError("Expected 400-80000 samples (25 ms to 5 s).")
            raw = source.readframes(count)
            if len(raw) != count * 2:
                raise ValueError("Truncated WAV data.")
    return {"sampleRate": RATE, "samples": [value / 32768.0 for (value,) in struct.iter_unpack("<h", raw)]}


def analyze(pcm, engine):
    """Use the already-built offline engine, never the native executable."""
    binary = Path(engine).resolve(strict=True)
    if binary.name != "tihulu-mac-instrument-engine" or not binary.is_file():
        raise ValueError("Select the built tihulu-mac-instrument-engine executable.")
    with tempfile.TemporaryDirectory(prefix="tihulu-haptic-probe-") as directory:
        payload = Path(directory) / "pcm.json"
        payload.write_text(json.dumps(pcm, allow_nan=False), encoding="utf-8")
        result = subprocess.run([str(binary), "voice", "analyze", str(payload)],
                                capture_output=True, text=True, timeout=120, check=True)
    response = json.loads(result.stdout)
    expected_frames = (len(pcm["samples"]) - MIN_SAMPLES) // 160 + 1
    if (not isinstance(response, dict) or response.get("hardware") is not False
            or response.get("frames") != expected_frames
            or not isinstance(response.get("events"), list)
            or len(response["events"]) > expected_frames):
        raise ValueError("Unexpected offline voice analyzer response.")
    return response


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("wav", type=Path, help="Local, prepared mono PCM WAV")
    parser.add_argument("--engine", type=Path, help="Optional built offline engine; otherwise emit input JSON")
    args = parser.parse_args()
    try:
        pcm = read_pcm(args.wav)
        output = analyze(pcm, args.engine) if args.engine else pcm
        print(json.dumps(output, allow_nan=False, separators=(",", ":")))
    except (OSError, EOFError, ValueError, wave.Error, subprocess.SubprocessError) as error:
        print(f"Haptic voice probe: {error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
