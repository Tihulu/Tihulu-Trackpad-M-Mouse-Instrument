"""Offline WAV-adapter tests; optional exact engine integration from CI."""
import json
import math
from pathlib import Path
import struct
import statistics
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch
import wave

from chimera_haptic_probe import analyze, read_pcm


def fixture(path, samples, rate=16000, channels=1, width=2):
    with wave.open(str(path), "wb") as out:
        out.setparams((channels, width, rate, 0, "NONE", "not compressed"))
        out.writeframes(struct.pack(f"<{len(samples)}h", *samples) if width == 2 else bytes(len(samples)))


class ProbeTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        self.path = Path(self.directory.name) / "voice.wav"

    def test_signed_normalization(self):
        fixture(self.path, [-32768, 0, 32767] + [0] * 397)
        result = read_pcm(self.path)
        self.assertEqual(result["sampleRate"], 16000)
        self.assertEqual(result["samples"][:3], [-1.0, 0.0, 32767 / 32768])

    def test_duration_boundaries(self):
        for count in (400, 80000):
            fixture(self.path, [0] * count)
            self.assertEqual(len(read_pcm(self.path)["samples"]), count)
        for count in (399, 80001):
            fixture(self.path, [0] * count)
            with self.assertRaises(ValueError):
                read_pcm(self.path)

    def test_reject_other_formats(self):
        for params in ({"rate": 48000}, {"channels": 2}, {"width": 1}):
            fixture(self.path, [0] * 800, **params)
            with self.assertRaises(ValueError):
                read_pcm(self.path)

    def test_truncated(self):
        fixture(self.path, [0] * 400)
        self.path.write_bytes(self.path.read_bytes()[:-2])
        with self.assertRaises(ValueError):
            read_pcm(self.path)

    def test_malformed(self):
        self.path.write_bytes(b"not a WAV file")
        with self.assertRaises((wave.Error, EOFError)):
            read_pcm(self.path)

    def test_oversized(self):
        self.path.write_bytes(b"\0" * (2 * 1024 * 1024 + 1))
        with self.assertRaises(ValueError):
            read_pcm(self.path)

    def test_non_file(self):
        with self.assertRaises(ValueError):
            read_pcm(self.path.parent)

    def test_cli_invalid_no_stdout(self):
        self.path.write_bytes(b"invalid")
        result = subprocess.run([sys.executable, str(Path(__file__).with_name("chimera_haptic_probe.py")), str(self.path)], capture_output=True)
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(result.stdout, b"")

    def test_engine_contract(self):
        engine = self.path.parent / "tihulu-mac-instrument-engine"
        engine.touch()
        pcm = {"sampleRate": 16000, "samples": [0.0] * 400}
        for response in ({"hardware": True, "frames": 1, "events": []},
                         {"hardware": False, "frames": 2, "events": []},
                         {"hardware": False, "frames": 1, "events": [0, 1]}):
            with patch("chimera_haptic_probe.subprocess.run", return_value=subprocess.CompletedProcess([], 0, json.dumps(response))):
                with self.assertRaises(ValueError):
                    analyze(pcm, engine)
        expected = {"hardware": False, "frames": 1, "events": []}
        def fake_run(args, **kwargs):
            self.assertEqual(args[:3], [str(engine.resolve()), "voice", "analyze"])
            self.assertEqual(json.loads(Path(args[3]).read_text()), pcm)
            self.assertTrue(kwargs["check"])
            return subprocess.CompletedProcess(args, 0, json.dumps(expected))
        with patch("chimera_haptic_probe.subprocess.run", side_effect=fake_run):
            self.assertEqual(analyze(pcm, engine), expected)


    def test_analysis_opt_in_and_contract(self):
        engine = self.path.parent / "tihulu-mac-instrument-engine"
        engine.touch()
        pcm = {"sampleRate": 16000, "samples": [0.0] * 400}
        row = {"time": 0.0, "voiced": False, "fundamentalHz": None, "level": 0.0}
        good = {"hardware": False, "analysisOnly": True, "hopSeconds": 0.01,
                "frames": 1, "events": [], "analysisFrames": [row]}
        with patch("chimera_haptic_probe.subprocess.run", return_value=subprocess.CompletedProcess([], 0, json.dumps(good))) as run:
            self.assertEqual(analyze(pcm, engine, True), good)
            self.assertEqual(run.call_args.args[0][-1], "--include-analysis")
        for invalid in (
            {**good, "analysisFrames": []},
            {**good, "analysisOnly": False},
            {**good, "analysisFrames": [{**row, "fundamentalHz": 110}]},
            {**good, "analysisFrames": [{**row, "voiced": True, "fundamentalHz": 110}]},
            {**good, "analysisFrames": [{**row, "time": 0.1}]},
            {**good, "analysisFrames": [{**row, "level": float("nan")}]},
            {**good, "analysisFrames": [{**row, "voiced": 0}]},
        ):
            with patch("chimera_haptic_probe.subprocess.run", return_value=subprocess.CompletedProcess([], 0, json.dumps(invalid))):
                with self.assertRaises(ValueError):
                    analyze(pcm, engine, True)

    def test_analysis_requires_engine(self):
        fixture(self.path, [0] * 400)
        result = subprocess.run([sys.executable, str(Path(__file__).with_name("chimera_haptic_probe.py")),
                                 str(self.path), "--include-analysis"], capture_output=True)
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(result.stdout, b"")


def run_engine_test(binary):
    # Synthetic PCM exercises the pipeline, not CHIMERA synthesis or hardware.
    with tempfile.TemporaryDirectory() as directory:
        path = Path(directory) / "voice.wav"
        fixture(path, [0] * 800)
        silence = analyze(read_pcm(path), binary)
        assert silence["events"] == []
        fixture(path, [int(12000 * math.sin(2 * math.pi * 160 * i / 16000)) for i in range(1600)])
        voiced = analyze(read_pcm(path), binary)
        assert voiced["events"] and voiced["hardware"] is False
        assert voiced == analyze(read_pcm(path), binary)
        # Compare diagnostic and original outputs: opt-in must not change playback data.
        fixture(path, [0] * 800)
        quiet = analyze(read_pcm(path), binary, True)
        assert quiet["events"] == []
        assert all(not row["voiced"] and row["fundamentalHz"] is None for row in quiet["analysisFrames"])
        for hz in (160, 220, 220 * 2 ** (1 / 53), 440):
            fixture(path, [int(12000 * math.sin(2 * math.pi * hz * i / 16000)) for i in range(1600)])
            pcm = read_pcm(path)
            detail = analyze(pcm, binary, True)
            rows = detail.pop("analysisFrames")
            assert detail == analyze(pcm, binary)
            pitches = [row["fundamentalHz"] for row in rows if row["voiced"]]
            assert pitches and all(70 <= pitch <= 250 for pitch in pitches)
            median = statistics.median(pitches)
            cents = 1200 * math.log2(median / hz)
            print(f"H2 synthetic estimator only: input={hz:.3f} Hz median={median:.3f} Hz error={cents:+.2f} cents")
            if hz == 440:
                assert cents < -900, "Current speech estimator is bounded below high singing range"
        with tempfile.TemporaryDirectory() as invalid_dir:
            payload = Path(invalid_dir) / "input.json"
            payload.write_text(json.dumps({"sampleRate": 16000, "samples": [0.0] * 400}))
            unknown = subprocess.run([str(binary), "voice", "analyze", str(payload), "--unknown"],
                                     capture_output=True, timeout=20)
            assert unknown.returncode != 0 and not unknown.stdout


if __name__ == "__main__":
    unittest.main()
