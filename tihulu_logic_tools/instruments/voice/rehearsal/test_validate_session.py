import copy
import hashlib
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from build import build
from test_build import fixture, pcm
from validate_session import MAX_SESSION_BYTES, load_session, validate_session


SOURCE = {"tihuluCommit": "a" * 40, "upstreamCommit": "b" * 40}


def receipt(artifact, clips=("tr-speech",)):
    import zipfile

    with zipfile.ZipFile(artifact) as archive:
        digests = {name[:-4]: hashlib.sha256(archive.read(name)).hexdigest()
                   for name in archive.namelist() if name.endswith(".wav")}
    return {
        "schemaVersion": 1,
        "evidence": "physical-trackpad-session-user-observation",
        **SOURCE,
        "observations": [
            {"clip": clip, "wavSHA256": digests[clip], "output": "Force Touch trackpad",
             "profile": "Voice", "studioBuild": "Preview 502", "felt": "Felt a bounded pulse"}
            for clip in clips
        ],
    }


class PhysicalSessionTests(unittest.TestCase):
    def test_personal_excerpt_checks_bytes_even_if_the_download_was_renamed(self):
        data = pcm()
        with tempfile.TemporaryDirectory() as directory:
            wav = Path(directory) / "renamed.wav"
            wav.write_bytes(data)
            note = {"schemaVersion": 1, "evidence": "personal-excerpt-trackpad-user-observation",
                    "wavName": "sung-excerpt.wav", "wavSHA256": hashlib.sha256(data).hexdigest(),
                    "output": "test output", "profile": "test profile", "felt": "synthetic input"}
            result = validate_session(wav, note)
            self.assertEqual(result["recordedFields"], ["felt"])
            self.assertNotIn("available", result)
            changed = bytearray(data)
            changed[-1] ^= 1
            wav.write_bytes(changed)
            with self.assertRaisesRegex(ValueError, "checksum"):
                validate_session(wav, note)
            wav.write_bytes(data[:-2])
            with self.assertRaisesRegex(ValueError, "incomplete"):
                validate_session(wav, {**note, "wavSHA256": hashlib.sha256(data[:-2]).hexdigest()})

    def test_personal_excerpt_requires_an_observation_and_rejects_reference_fields(self):
        note = {"schemaVersion": 1, "evidence": "personal-excerpt-trackpad-user-observation",
                "wavName": "take.wav", "wavSHA256": "0"*64, "output": "testing", "profile": "testing"}
        for extra in ({}, {"heard": "  "}, {"felt": "synthetic", "clip": "tr-song"}):
            with self.subTest(extra=extra), self.assertRaises(ValueError):
                validate_session(Path("unused.wav"), {**note, **extra})

    def test_accepts_a_partial_or_complete_session(self):
        for clips in (("tr-speech",), ("tr-speech", "en-speech", "tr-song", "en-song")):
            with self.subTest(clips=clips):
                artifact = fixture()
                result = validate_session(artifact, receipt(artifact, clips))
                self.assertEqual((result["status"], result["observed"], result["available"]),
                                 ("PASS", len(clips), 4))
                self.assertEqual(result["clips"], list(clips))

    def test_physical_receipts_accept_browser_equivalent_numeric_schema(self):
        artifact = fixture()
        session = receipt(artifact)
        for token in ("1", "1.0", "1e0"):
            with self.subTest(token=token):
                session["schemaVersion"] = json.loads(token)
                self.assertEqual(validate_session(artifact, session)["observed"], 1)

    def test_cli_reports_a_bad_wav_as_a_validation_failure(self):
        def malformed_audio(report, members):
            audio = b"invalid WAV file"
            members[0] = (members[0][0], audio)
            report["cases"][0]["drySHA256"] = hashlib.sha256(audio).hexdigest()

        artifact = fixture(malformed_audio)
        with tempfile.TemporaryDirectory() as directory:
            archive = Path(directory) / "rehearsal.zip"
            archive.write_bytes(artifact.getvalue())
            session = Path(directory) / "physical.json"
            session.write_text(json.dumps(receipt(artifact)))
            run = subprocess.run(
                [sys.executable, Path(__file__).with_name("validate_session.py"), archive, session],
                capture_output=True, text=True,
            )
        self.assertEqual(run.returncode, 1)
        self.assertTrue(run.stderr.startswith("FAIL:"), run.stderr)
        self.assertNotIn("Traceback", run.stderr)

    def test_validates_downloaded_clip_for_each_language_and_mode(self):
        artifact = fixture()
        for clip in ("tr-speech", "tr-song", "en-speech", "en-song"):
            with self.subTest(clip=clip):
                single = receipt(artifact, (clip,))
                single.update(single.pop("observations")[0])
                single["evidence"] = "physical-trackpad-user-observation"
                result = validate_session(artifact, single)
                self.assertEqual(result["evidence"], single["evidence"])
                self.assertEqual((result["clips"], result["observed"], result["available"]),
                                 ([clip], 1, 4))

    def test_coverage_counts_documented_fields_even_for_negative_observations(self):
        artifact = fixture()
        session = receipt(artifact, ("en-song", "tr-song"))
        first, second = session["observations"]
        first.update(heard="Synthetic: silence", felt="Synthetic: no vibration")
        second.pop("felt")
        second["afterStop"] = "Synthetic: playback continued"
        result = validate_session(artifact, session)
        self.assertEqual(result["recordedByField"], {"heard": 1, "felt": 1, "afterStop": 1})
        single = {**session, **first, "evidence": "physical-trackpad-user-observation"}
        del single["observations"]
        self.assertEqual(validate_session(artifact, single)["recordedByField"],
                         {"heard": 1, "felt": 1, "afterStop": 0})

    def test_single_clip_rejects_mixed_shapes_and_invalid_evidence(self):
        artifact = fixture()
        single = receipt(artifact)
        observation = single.pop("observations")[0]
        single.update(observation, evidence="physical-trackpad-user-observation")
        for update in ({"observations": [observation]}, {"upstreamCommit": "0" * 40},
                       {"wavSHA256": "0" * 64}, {"felt": ""}, {"output": ""},
                       {"evidence": "dry-wav-listener-observation"}):
            with self.subTest(update=update), self.assertRaises(ValueError):
                validate_session(artifact, {**single, **update})

    def test_rejects_source_or_wav_mismatch(self):
        for mutate, message in (
            (lambda value: value.update(tihuluCommit="c" * 40), "tihuluCommit"),
            (lambda value: value["observations"][0].update(wavSHA256="0" * 64), "WAV checksum"),
        ):
            with self.subTest(message=message):
                artifact = fixture()
                session = receipt(artifact)
                mutate(session)
                with self.assertRaisesRegex(ValueError, message):
                    validate_session(artifact, session)

    def test_rejects_unknown_or_duplicate_clips(self):
        artifact = fixture()
        for mutate in (
            lambda value: value["observations"][0].update(clip="xx-speech"),
            lambda value: value["observations"].append(copy.deepcopy(value["observations"][0])),
        ):
            session = receipt(artifact)
            mutate(session)
            with self.subTest(session=session), self.assertRaisesRegex(ValueError, "unknown or duplicate"):
                validate_session(artifact, session)

    def test_requires_output_profile_and_an_actual_observation(self):
        artifact = fixture()
        for mutate in (
            lambda item: item.pop("output"),
            lambda item: item.update(profile="  "),
            lambda item: item.pop("felt"),
        ):
            session = receipt(artifact)
            mutate(session["observations"][0])
            with self.subTest(session=session), self.assertRaises(ValueError):
                validate_session(artifact, session)

    def test_rejects_unknown_fields_and_oversized_text(self):
        artifact = fixture()
        for mutate in (
            lambda item: item.update(unverified=True),
            lambda item: item.update(felt="x" * 2001),
            lambda item: item.update(output="trackpad\nother"),
        ):
            session = receipt(artifact)
            mutate(session["observations"][0])
            with self.subTest(session=session), self.assertRaises(ValueError):
                validate_session(artifact, session)

    def test_multiline_fields_preserve_browser_line_endings(self):
        artifact = fixture()
        session = receipt(artifact)
        for field in ("felt", "heard", "afterStop"):
            for separator in ("\r", "\r\n"):
                session["observations"][0][field] = "önce" + separator + "after"
                with self.subTest(field=field, separator=separator), self.assertRaisesRegex(ValueError, "line endings"):
                    validate_session(artifact, session)
            session["observations"][0][field] = "önce\nafter"
            self.assertEqual(validate_session(artifact, session)["observed"], 1)

    def test_text_validation_uses_browser_trim_boundaries(self):
        artifact = fixture()
        session = receipt(artifact)
        note = session["observations"][0]
        # JS trim preserves NEXT LINE and the four control separators.
        for edge in ("\u0085", "\x1c", "\x1d", "\x1e", "\x1f"):
            with self.subTest(preserved=repr(edge)):
                note["heard"] = edge + "Synthetic note" + edge
                self.assertEqual(validate_session(artifact, session)["observed"], 1)
        # JS trim removes a leading/trailing BOM, including on a single-line field.
        note["heard"] = "Synthetic note"
        for value in ("\ufeffVoice", "Voice\ufeff"):
            note["profile"] = value
            with self.subTest(rejected=repr(value)), self.assertRaisesRegex(ValueError, "trimmed"):
                validate_session(artifact, session)

    def test_emoji_respect_browser_field_lengths(self):
        artifact = fixture()
        for field, limit in (("output", 160), ("heard", 2000)):
            with self.subTest(field=field):
                session = receipt(artifact)
                observation = session["observations"][0]
                observation[field] = "🎵" * (limit // 2)
                self.assertEqual(validate_session(artifact, session)["observed"], 1)
                observation[field] += "ş"
                with self.assertRaisesRegex(ValueError, "UTF-16"):
                    validate_session(artifact, session)

    def test_rejects_the_wrong_schema_evidence_or_root_shape(self):
        artifact = fixture()
        for mutate in (
            lambda value: value.update(schemaVersion=True),
            lambda value: value.update(evidence="dry-wav-listener-observation"),
            lambda value: value.update(extra="unknown"),
            lambda value: value.update(observations=[]),
        ):
            session = receipt(artifact)
            mutate(session)
            with self.subTest(session=session), self.assertRaises(ValueError):
                validate_session(artifact, session)

    def test_maximum_escaped_four_card_export_can_be_resumed(self):
        artifact = fixture()
        clips = ("tr-speech", "tr-song", "en-speech", "en-song")
        session = receipt(artifact, clips)
        for observation in session["observations"]:
            for name in ("output", "profile", "studioBuild"):
                observation[name] = "\x01" * 160
            for name in ("heard", "felt", "afterStop"):
                observation[name] = "\x01" * 2000
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "session.json"
            path.write_text(json.dumps(session, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
            self.assertGreater(path.stat().st_size, 64 * 1024)
            self.assertEqual(validate_session(artifact, load_session(path))["observed"], 4)

    def test_generated_import_uses_validator_byte_limit(self):
        self.assertIn(f"file.size > {MAX_SESSION_BYTES}", build(fixture()))

    def test_session_file_has_a_bounded_size(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "session.json"
            path.write_text(json.dumps({"data": "x" * MAX_SESSION_BYTES}))
            with self.assertRaisesRegex(ValueError, "at most"):
                load_session(path)


if __name__ == "__main__":
    unittest.main()
