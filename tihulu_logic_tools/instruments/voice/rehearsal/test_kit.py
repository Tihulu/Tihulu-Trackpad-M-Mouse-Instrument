import base64
import hashlib
import io
import json
import re
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest.mock import patch

from build import CASES, H5_SONG_DIGESTS, build, receipt_report
from build_kit import COMPONENT, DMG_NAME, MELODY, MIDI, OPENING, build_kit
from expression_midi import build_expression_midi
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

    def test_excerpt_embeds_only_the_same_verified_openings_as_the_listening_page(self):
        with zipfile.ZipFile(self.vocals) as vocals:
            digest = hashlib.sha256(vocals.read("tr-song.wav")).hexdigest()
        for languages in ([], ["tr"], ["en"], ["tr", "en"]):
            with self.subTest(languages=languages), patch.dict(H5_SONG_DIGESTS, dict.fromkeys(languages, digest)):
                build_kit(self.vocals, self.preview, self.output)
                with zipfile.ZipFile(self.output) as kit:
                    page = kit.read("START-HERE.html").decode()
                    excerpt = kit.read("Vocal-Excerpt.html").decode()
                payload = re.search(r'<script type="application/json" id="opening-wavs">(.*?)</script>', excerpt)
                openings = json.loads(payload.group(1))
                self.assertEqual(set(openings), {f"{language}-song" for language in languages})
                for clip, encoded in openings.items():
                    audio = re.search(r'<audio [^>]*aria-labelledby="' + clip + r'"[^>]*>', page).group()
                    self.assertIn(f'data-opening-src="data:audio/wav;base64,{encoded}"', audio)
                    self.assertTrue(base64.b64decode(encoded, validate=True).startswith(b"RIFF"))

    def test_packaged_reference_report_matches_the_original_four_wavs(self):
        build_kit(self.vocals, self.preview, self.output)
        with zipfile.ZipFile(self.vocals) as source:
            pin = hashlib.sha256(source.read("report.json")).hexdigest()
        with patch("build.KIT_REPORT_SHA256", pin):
            self.assertEqual(receipt_report(self.output), receipt_report(self.vocals))

    def test_packaged_note_validation_rejects_changed_wav_or_report(self):
        build_kit(self.vocals, self.preview, self.output)
        with zipfile.ZipFile(self.output) as source:
            files = {name: source.read(name) for name in source.namelist()}
        pin = hashlib.sha256(files["WAV/report.json"]).hexdigest()
        damaged = self.output.with_name("damaged.zip")
        for changed in ("WAV/tr-song.wav", "WAV/report.json"):
            with self.subTest(changed=changed), zipfile.ZipFile(damaged, "w") as archive:
                for name, value in files.items():
                    archive.writestr(name, value + b" " if name == changed else value)
            with patch("build.KIT_REPORT_SHA256", pin), self.assertRaises(ValueError):
                receipt_report(damaged)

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

    def build_logic_kit(self):
        au = self.output.with_name("au.zip")
        with zipfile.ZipFile(au, "w") as archive:
            archive.writestr(COMPONENT, b"AU fixture")
            archive.writestr("PROVENANCE.txt", b"fixture revision")
        with patch("build_kit.AU_SHA", hashlib.sha256(au.read_bytes()).hexdigest()):
            build_kit(self.vocals, self.preview, self.output, au=au)

    def test_logic_kit_preserves_component_and_reference_midi(self):
        self.build_logic_kit()
        with zipfile.ZipFile(self.output) as kit:
            self.assertEqual(kit.read("Logic/" + COMPONENT), b"AU fixture")
            self.assertEqual(hashlib.sha256(kit.read("Logic/" + MIDI)).hexdigest(),
                             "e42f67eeac409f81f8d312210c80a368b2f287a54ad30e8d612f043d0a56dc11")
            self.assertEqual(kit.read("Logic/CHIMERA-Master-Expression.mid"), build_expression_midi())
            for name in (COMPONENT, MIDI, "CHIMERA-Master-Expression.mid", MELODY, OPENING):
                self.assertIn(f'href="Logic/{name}"'.encode(), kit.read("START-HERE.html"))
        build_kit(self.vocals, self.preview, self.output)
        with zipfile.ZipFile(self.output) as kit:
            self.assertNotIn(b'id="logic-mpe"', kit.read("START-HERE.html"))
            self.assertNotIn("Logic/" + MELODY, kit.namelist())
            self.assertNotIn("Logic/" + OPENING, kit.namelist())
            self.assertNotIn("Logic/CHIMERA-Master-Expression.mid", kit.namelist())
            self.assertNotIn(b"CHIMERA-Master-Expression.mid", kit.read("START-HERE.html"))

    def test_logic_opening_pairs_contain_the_exact_audition_wav_and_score(self):
        with zipfile.ZipFile(self.vocals) as vocals:
            digest = hashlib.sha256(vocals.read("tr-song.wav")).hexdigest()
        for languages in ([], ["en"], ["tr"], ["tr", "en"]):
            with self.subTest(languages=languages), patch.dict(H5_SONG_DIGESTS, dict.fromkeys(languages, digest)):
                self.build_logic_kit()
                with zipfile.ZipFile(self.output) as kit:
                    page = kit.read("START-HERE.html").decode()
                    self.assertNotIn("{{OPENING_PAIRS}}", page)
                    pairs = re.findall(r'<a class="opening-pair" href="([^"]+)" download>', page)
                    self.assertEqual(set(pairs), {f"Logic/CHIMERA-Opening-{lang}.zip" for lang in languages})
                    self.assertEqual(set(pairs), {name for name in kit.namelist() if name.startswith("Logic/CHIMERA-Opening-")})
                    for lang in languages:
                        clip = f"{lang}-song"
                        audio = re.search(r'<audio [^>]*aria-labelledby="' + clip + r'"[^>]*>', page).group()
                        wav = re.search(r'data-opening-src="data:audio/wav;base64,([^"]+)"', audio).group(1)
                        data = kit.read(f"Logic/CHIMERA-Opening-{lang}.zip")
                        with zipfile.ZipFile(io.BytesIO(data)) as archive:
                            self.assertEqual(archive.namelist(), [f"{clip}-first-two.wav", OPENING])
                            self.assertEqual(archive.read(f"{clip}-first-two.wav"), base64.b64decode(wav))
                            self.assertEqual(archive.read(OPENING), kit.read(f"Logic/{OPENING}"))

    def test_opening_pairs_require_a_logic_kit_and_build_reproducibly(self):
        with zipfile.ZipFile(self.vocals) as vocals:
            digest = hashlib.sha256(vocals.read("tr-song.wav")).hexdigest()
        with patch.dict(H5_SONG_DIGESTS, {"tr": digest, "en": digest}):
            self.build_logic_kit()
            expected = self.output.read_bytes()
            # Reuse the same input archive bytes, including ZIP timestamps.
            au = self.output.with_name("au.zip")
            with patch("build_kit.AU_SHA", hashlib.sha256(au.read_bytes()).hexdigest()):
                build_kit(self.vocals, self.preview, self.output, au=au)
            self.assertEqual(self.output.read_bytes(), expected)
            build_kit(self.vocals, self.preview, self.output)
            with zipfile.ZipFile(self.output) as kit:
                self.assertFalse(any(name.startswith("Logic/CHIMERA-Opening-") for name in kit.namelist()))
                self.assertNotIn(b'class="opening-pair"', kit.read("START-HERE.html"))

    def test_wrong_au_and_output_alias_preserve_inputs_and_previous_kit(self):
        au = self.output.with_name("au.zip")
        au.write_bytes(b"other revision")
        self.output.write_bytes(b"prior")
        with self.assertRaisesRegex(ValueError, "SHA-256"):
            build_kit(self.vocals, self.preview, self.output, au=au)
        self.assertEqual(self.output.read_bytes(), b"prior")
        with self.assertRaisesRegex(ValueError, "separate"):
            build_kit(self.vocals, self.preview, au, au=au)
        self.assertEqual(au.read_bytes(), b"other revision")

    def test_refuses_input_as_destination(self):
        for path in (self.vocals, self.preview):
            with self.subTest(path=path), self.assertRaisesRegex(ValueError, "separate"):
                build_kit(self.vocals, self.preview, path)
