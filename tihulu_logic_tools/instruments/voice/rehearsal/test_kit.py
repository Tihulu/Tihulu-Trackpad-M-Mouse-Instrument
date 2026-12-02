import base64
import hashlib
import re
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest.mock import patch

from build import CASES, build
from build_kit import DMG_NAME, build_kit
from test_build import fixture


class RehearsalKitTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        root = Path(directory.name)
        self.vocals, self.preview, self.output = (root / f"{n}.zip" for n in ("vocals", "preview", "kit"))
        self.vocals.write_bytes(fixture().getvalue())
        with zipfile.ZipFile(self.preview, "w") as archive:
            archive.writestr(DMG_NAME, b"fixture preview")
            archive.writestr("PREVIEW-PROVENANCE.txt", b"fixture provenance")
        for key, path in (("H5_SHA", self.vocals), ("PREVIEW_SHA", self.preview)):
            pin = patch("build_kit." + key, hashlib.sha256(path.read_bytes()).hexdigest())
            pin.start()
            self.addCleanup(pin.stop)

    def test_build_replays_and_keeps_all_four_embedded_and_external_wavs_identical(self):
        build_kit(self.vocals, self.preview, self.output)
        first = self.output.read_bytes()
        build_kit(self.vocals, self.preview, self.output)
        self.assertEqual(self.output.read_bytes(), first)
        with zipfile.ZipFile(self.output) as kit:
            page = kit.read("START-HERE.html").decode()
            self.assertIn('id="studio-kit"', page)
            self.assertNotIn('id="studio-kit"', build(self.vocals))
            audios = re.findall(r'src="data:audio/wav;base64,([^"]+)"', page)
            self.assertEqual(len(audios), len(CASES))
            for (lang, mode, _, _), encoded in zip(CASES, audios):
                self.assertEqual(base64.b64decode(encoded), kit.read(f"WAV/{lang}-{mode}.wav"))
            manifest = kit.read("SHA256SUMS").decode().splitlines()
            expected = {name for name in kit.namelist() if name != "SHA256SUMS"}
            self.assertEqual({line.split("  ")[1] for line in manifest}, expected)
            for line in manifest:
                digest, name = line.split("  ")
                self.assertEqual(digest, hashlib.sha256(kit.read(name)).hexdigest())

    def test_rejects_wrong_artifact_before_replacing_a_previous_kit(self):
        self.output.write_bytes(b"previous")
        for path in (self.vocals, self.preview):
            original = path.read_bytes()
            path.write_bytes(original + b"changed")
            with self.subTest(path=path), self.assertRaisesRegex(ValueError, "SHA-256"):
                build_kit(self.vocals, self.preview, self.output)
            self.assertEqual(self.output.read_bytes(), b"previous")
            path.write_bytes(original)

    def test_excerpt_opens_in_a_separate_tab_from_unsaved_observations(self):
        build_kit(self.vocals, self.preview, self.output)
        with zipfile.ZipFile(self.output) as kit:
            page = kit.read("START-HERE.html").decode()
            anchor = re.search(r'<a [^>]*href="Vocal-Excerpt.html"[^>]*>', page)
            self.assertIsNotNone(anchor)
            self.assertIn('target="_blank"', anchor.group())
            self.assertIn('rel="noopener"', anchor.group())
            self.assertIn("Vocal-Excerpt.html", kit.namelist())

    def test_refuses_input_as_destination(self):
        for path in (self.vocals, self.preview):
            with self.subTest(path=path), self.assertRaisesRegex(ValueError, "separate"):
                build_kit(self.vocals, self.preview, path)
