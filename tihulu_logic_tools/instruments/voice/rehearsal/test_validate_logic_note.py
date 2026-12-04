import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
import zipfile

from build_kit import COMPONENT, MELODY, MIDI, OPENING
from validate_logic_note import validate_logic_note


class LogicNoteTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)
        self.kit = self.root / "kit.zip"
        self.note = {
            "schemaVersion": 1, "evidence": "logic-host-user-observation",
            "component": COMPONENT, "componentSHA256": hashlib.sha256(b"AU archive").hexdigest(),
            "midi": MIDI, "midiSHA256": hashlib.sha256(b"held region").hexdigest(),
            "hostVersion": "Synthetic version", "observation": "Synthetic host report\nİkinci satır",
        }
        self.write_kit()

    def write_kit(self, midi=b"held region", component=b"AU archive"):
        with zipfile.ZipFile(self.kit, "w") as archive:
            archive.writestr("Logic/" + COMPONENT, component)
            archive.writestr("Logic/" + MIDI, midi)

    def test_cli_validates_receipts_without_echoing_user_text(self):
        path = self.root / "note.json"
        for fields in ({}, {"output": "Synthetic output"}):
            with self.subTest(fields=fields):
                path.write_text(json.dumps({**self.note, **fields}), encoding="utf-8")
                result = subprocess.run([sys.executable, Path(__file__).with_name("validate_logic_note.py"),
                                         self.kit, path], capture_output=True, text=True, check=True)
                self.assertEqual(json.loads(result.stdout), {
                    key: self.note[key] for key in ("component", "componentSHA256", "midi", "midiSHA256", "evidence")
                } | {"status": "PASS"})

    def test_reports_only_the_explicit_performance_mode(self):
        for mode in ("Sing", "Play"):
            for extra in ({}, {"output": "Synthetic output"}):
                with self.subTest(mode=mode, extra=extra):
                    note = {**self.note, **extra, "mode": mode}
                    summary = validate_logic_note(self.kit, note)
                    self.assertEqual(summary, validate_logic_note(self.kit, self.note) | {"mode": mode})

    def test_rejects_noncanonical_performance_modes(self):
        for mode in ("sing", "PLAY", "Unknown", "", None, 1, True, [], {}):
            with self.subTest(mode=mode), self.assertRaisesRegex(ValueError, "mode"):
                validate_logic_note(self.kit, {**self.note, "mode": mode})

    def test_melody_note_requires_the_matching_region_in_the_kit(self):
        note = {**self.note, "midi": MELODY}
        with self.assertRaises(ValueError):
            validate_logic_note(self.kit, note)
        with zipfile.ZipFile(self.kit, "a") as archive:
            archive.writestr("Logic/" + MELODY, b"melody region")
        with self.assertRaisesRegex(ValueError, "SHA-256"):
            validate_logic_note(self.kit, note)
        note["midiSHA256"] = hashlib.sha256(b"melody region").hexdigest()
        self.assertEqual(validate_logic_note(self.kit, note)["midi"], MELODY)

    def test_melody_note_identifies_only_the_explicit_song_language(self):
        with zipfile.ZipFile(self.kit, "a") as archive:
            archive.writestr("Logic/" + MELODY, b"held region")
        note = {**self.note, "midi": MELODY}
        for mode in ({}, {"mode": "Play"}, {"mode": "Sing"}):
            legacy = validate_logic_note(self.kit, note | mode)
            self.assertNotIn("songLanguage", legacy)
            for lang in ("tr", "en"):
                with self.subTest(mode=mode, lang=lang):
                    record = note | mode | {"songLanguage": lang}
                    self.assertEqual(validate_logic_note(self.kit, record), legacy | {"songLanguage": lang})

    def test_invalid_or_misplaced_song_language_is_rejected(self):
        for midi, lang in [(MIDI, "tr")] + [(MELODY, value) for value in ("TR", "de", "", None, True, [], {})]:
            with self.subTest(midi=midi, lang=lang), self.assertRaisesRegex(ValueError, "songLanguage"):
                validate_logic_note(self.kit, {**self.note, "midi": midi, "songLanguage": lang})

    def test_short_region_uses_its_own_digest_and_accepts_either_sung_language(self):
        with zipfile.ZipFile(self.kit, "a") as archive:
            archive.writestr("Logic/" + OPENING, b"two notes")
            archive.writestr("Logic/" + MELODY, b"three notes")
        for lang in ("tr", "en"):
            note = self.note | {"midi": OPENING, "midiSHA256": hashlib.sha256(b"two notes").hexdigest(),
                                "songLanguage": lang}
            self.assertEqual(validate_logic_note(self.kit, note)["songLanguage"], lang)
            with self.assertRaisesRegex(ValueError, "SHA-256"):
                validate_logic_note(self.kit, note | {"midi": MELODY})

    def test_requires_matching_actual_packaged_bytes(self):
        for changed in ({"midi": b"older region"}, {"component": b"different AU"}):
            self.write_kit(**changed)
            with self.subTest(changed=changed), self.assertRaisesRegex(ValueError, "SHA-256"):
                validate_logic_note(self.kit, self.note)

    def test_rejects_malformed_or_foreign_receipts(self):
        for change in ({"extra": 0}, {"evidence": "dry-wav-listener-observation"}, {"midi": "../foreign"},
                       {"schemaVersion": True}, {"hostVersion": "two\nlines"}, {"output": ""},
                       {"observation": "line\r\nnext"}, {"observation": "🎵" * 1001}, {"observation": "\ufeffbad edge"}):
            with self.subTest(change=change), self.assertRaises(ValueError):
                validate_logic_note(self.kit, {**self.note, **change})
