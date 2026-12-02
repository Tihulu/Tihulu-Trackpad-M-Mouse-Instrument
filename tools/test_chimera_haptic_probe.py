"""Offline WAV-adapter tests; optional exact engine integration from CI."""
import json
import math
from pathlib import Path
import struct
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


if __name__ == "__main__":
    unittest.main()
