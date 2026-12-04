import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

from build import REFERENCES
from test_build import fixture, pcm
from validate_listening_notes import validate_listening_notes


class ListeningNoteValidationTests(unittest.TestCase):
    def setUp(self):
        self.digest = hashlib.sha256(pcm()).hexdigest()
        self.row = {"clip": "en-speech", "wavSHA256": self.digest, "note": "Synthetic transcript",
                    "sourceTextOpened": False}
        self.notes = {"schemaVersion": 1, "evidence": "dry-wav-listener-observation",
                      "tihuluCommit": "a" * 40, "upstreamCommit": "b" * 40, "observations": [self.row]}

    def test_cli_partial_transcript_is_counted_without_echoing_it(self):
        with tempfile.TemporaryDirectory() as directory:
            archive = Path(directory) / "h5.zip"
            path = Path(directory) / "notes.json"
            archive.write_bytes(fixture().getvalue())
            path.write_text(json.dumps(self.notes), encoding="utf-8")
            result = subprocess.run([sys.executable, Path(__file__).with_name("validate_listening_notes.py"),
                                     archive, path], check=True, capture_output=True, text=True)
            self.assertNotIn(self.row["note"], result.stdout)
            self.assertEqual(json.loads(result.stdout), {
                "status": "PASS", "evidence": self.notes["evidence"], "tihuluCommit": "a" * 40,
                "upstreamCommit": "b" * 40, "observed": 1, "available": 4, "clips": ["en-speech"],
                "recordedByField": {"note": 1, "firstToSecondPitch": 0, "sourceTextOpened": 0},
            })

    def test_cli_accepts_utf8_signature_and_rejects_damaged_transcript(self):
        with tempfile.TemporaryDirectory() as directory:
            archive = Path(directory) / "h5.zip"
            path = Path(directory) / "notes.json"
            archive.write_bytes(fixture().getvalue())
            self.row["note"] = "Çığ ve şarkı"
            encoded = json.dumps(self.notes, ensure_ascii=False).encode("utf-8-sig")
            command = [sys.executable, Path(__file__).with_name("validate_listening_notes.py"), archive, path]
            path.write_bytes(encoded)
            checked = subprocess.run(command, check=True, capture_output=True, text=True)
            self.assertEqual(json.loads(checked.stdout)["clips"], ["en-speech"])
            path.write_bytes(encoded.replace("ğ".encode(), b"\xff"))
            failed = subprocess.run(command, capture_output=True, text=True)
            self.assertNotEqual(failed.returncode, 0)
            self.assertIn("FAIL", failed.stderr)
            self.assertEqual(failed.stdout, "")

    def test_unanswered_source_disclosure_is_bound_to_the_wav_and_never_counted(self):
        source = {"clip": "tr-song", "wavSHA256": self.digest}
        notes = dict(self.notes, openedSources=[source])
        with self.assertRaisesRegex(ValueError, "no source text"):
            validate_listening_notes(fixture(), notes)
        with patch.dict(REFERENCES, {("tr", "song", self.digest): "Sentetik"}):
            self.assertEqual(validate_listening_notes(fixture(), notes), validate_listening_notes(fixture(), self.notes))
            for bad in ([], None, [source, source], [dict(source, clip="en-speech")],
                        [dict(source, wavSHA256="0" * 64)], [dict(source, clip="foreign")],
                        [dict(source, note="unexpected")]):
                with self.subTest(bad=bad), self.assertRaises(ValueError):
                    validate_listening_notes(fixture(), dict(notes, openedSources=bad))

    def test_reference_access_is_context_for_both_songs_and_never_counts_as_an_answer(self):
        baseline = validate_listening_notes(fixture(), self.notes)
        for access in ({"referenceMidiRequested": True}, {"referenceScoreOpened": True},
                       {"referenceMidiRequested": True, "referenceScoreOpened": True}):
            self.assertEqual(validate_listening_notes(fixture(), self.notes | access), baseline | access)
            with self.assertRaises(ValueError):
                validate_listening_notes(fixture(), self.notes | access | {"observations": []})

    def test_reference_access_requires_an_explicit_true(self):
        for field in ("referenceMidiRequested", "referenceScoreOpened"):
            for value in (1, 0, False, None, "true", [], {}):
                with self.subTest(field=field, value=value), self.assertRaisesRegex(ValueError, "reference access"):
                    validate_listening_notes(fixture(), self.notes | {field: value})

    def test_pitch_only_and_reveal_require_eligible_recording(self):
        key = ("tr", "song", self.digest)
        row = dict(self.row, clip="tr-song", note="", sourceTextOpened=True)
        for pitch in ("up", "same", "down", "unsure"):
            notes = dict(self.notes, observations=[self.row, dict(row, firstToSecondPitch=pitch)])
            with self.subTest(pitch=pitch), patch.dict(REFERENCES, {key: "Sentetik"}):
                result = validate_listening_notes(fixture(), notes)
                self.assertEqual(result["recordedByField"], {"note": 1, "firstToSecondPitch": 1, "sourceTextOpened": 1})
        for row in (dict(self.row, sourceTextOpened=True), dict(row, sourceTextOpened=False, firstToSecondPitch="up")):
            with self.subTest(row=row), self.assertRaises(ValueError):
                validate_listening_notes(fixture(), dict(self.notes, observations=[row]))
        with patch.dict(REFERENCES, {("en", "speech", self.digest): "Synthetic"}), self.assertRaises(ValueError):
            validate_listening_notes(fixture(), dict(self.notes, observations=[dict(self.row, firstToSecondPitch="up")]))

    def test_rejects_mismatched_asset_and_foreign_receipt(self):
        for change in ({"schemaVersion": True}, {"extra": 1}, {"evidence": "physical-trackpad-user-observation"},
                       {"upstreamCommit": "c" * 40}, {"observations": []}, {"observations": [self.row, self.row]},
                       {"observations": [dict(self.row, wavSHA256="0" * 64)]}):
            with self.subTest(change=change), self.assertRaises(ValueError):
                validate_listening_notes(fixture(), {**self.notes, **change})
        corrupt = fixture(lambda report, members: members.__setitem__(0, (members[0][0], b"changed WAV")))
        with self.assertRaisesRegex(ValueError, "checksum"):
            validate_listening_notes(corrupt, self.notes)

    def test_rejects_malformed_answers_and_preserves_browser_text_bounds(self):
        with patch.dict(REFERENCES, {("en", "song", self.digest): "Synthetic"}):
            for change in ({"note": ""}, {"note": None}, {"note": "from\r\nclipboard"}, {"note": "\ufeffedge"},
                           {"note": "🎵" * 1001}, {"sourceTextOpened": 1}, {"extra": "foreign"},
                           {"firstToSecondPitch": ""}, {"firstToSecondPitch": "upward"}):
                with self.subTest(change=change), self.assertRaises(ValueError):
                    row = {**self.row, "clip": "en-song", **change}
                    validate_listening_notes(fixture(), dict(self.notes, observations=[row]))
        row = dict(self.row, note="🎵" * 1000)
        self.assertEqual(validate_listening_notes(fixture(), dict(self.notes, observations=[row]))["observed"], 1)


if __name__ == "__main__":
    unittest.main()
