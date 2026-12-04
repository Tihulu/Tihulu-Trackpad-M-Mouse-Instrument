import base64
import hashlib
import io
import json
import re
import unittest
from unittest.mock import patch
import warnings
import wave
import zipfile

from build import CASES, H5_SONG_DIGESTS, PLAN_FOR_WAV, REFERENCES, build


def pcm(rate=48000):
    output = io.BytesIO()
    with wave.open(output, "wb") as target:
        target.setparams((1, 2, rate, 0, "NONE", "not compressed"))
        target.writeframes(b"\x00\x01" * 1920)
    return output.getvalue()


def fixture(transform=None):
    audio = pcm()
    cases = []
    members = []
    for language, mode, _, _ in CASES:
        cases.append({"language": language, "mode": mode, "drySHA256": hashlib.sha256(audio).hexdigest()})
        members.append((f"{language}-{mode}.wav", audio))
    report = {"tihuluCommit": "a" * 40, "upstreamCommit": "b" * 40, "cases": cases}
    if transform:
        transform(report, members)
    output = io.BytesIO()
    with zipfile.ZipFile(output, "w") as archive:
        for name, value in members + [("report.json", json.dumps(report))]:
            archive.writestr(name, value)
    output.seek(0)
    return output


class ListeningPageTests(unittest.TestCase):
    def test_builds_four_embedded_clips_and_omits_unknown_transcripts(self):
        page = build(fixture())
        self.assertEqual(page.count('src="data:audio/wav;base64,'), 4)
        self.assertNotIn("<details>", page)
        self.assertNotIn("{{", page)
        for language, mode, _, _ in CASES:
            self.assertIn(f'data-clip="{language}-{mode}"', page)

    def test_h5_opening_uses_exact_input_samples_up_to_the_third_attack(self):
        frames = bytes(range(256)) * 1125  # Three seconds with distinguishable sample bytes.
        source = io.BytesIO()
        with wave.open(source, "wb") as wav:
            wav.setparams((1, 2, 48000, 0, "NONE", "not compressed"))
            wav.writeframes(frames)
        full = source.getvalue()
        digest = hashlib.sha256(full).hexdigest()

        def use_same_audio(report, members):
            for case in report["cases"]:
                case["drySHA256"] = digest
            members[:] = [(name, full) for name, _ in members]

        with patch.dict(H5_SONG_DIGESTS, {"en": digest}):
            page = build(fixture(use_same_audio))
        tags = re.findall(r'<audio [^>]+>', page)
        self.assertEqual(len(tags), 4)
        opening_tag, = [tag for tag in tags if 'data-opening-src=' in tag]
        self.assertIn('aria-labelledby="en-song"', opening_tag)
        self.assertIn('data-full-duration="3.0"', opening_tag)
        sources = re.findall(r'(?: src| data-opening-src)="data:audio/wav;base64,([^"]+)"', opening_tag)
        original, excerpt = [base64.b64decode(value) for value in sources]
        self.assertEqual(original, full)
        with wave.open(io.BytesIO(excerpt), "rb") as clip:
            self.assertEqual((clip.getframerate(), clip.getnchannels(), clip.getsampwidth()), (48000, 1, 2))
            self.assertEqual(clip.getnframes(), 110400)
            self.assertEqual(clip.readframes(110401), frames[:220800])

    def test_transcript_match_alone_cannot_enable_timed_opening(self):
        digest = hashlib.sha256(pcm()).hexdigest()
        with patch.dict(REFERENCES, {("tr", "song", digest): "Sentetik"}):
            page = build(fixture())
        self.assertIn('data-pitch="tr"', page)
        self.assertNotIn(' data-opening-src=', page)

    def test_includes_one_combined_physical_session_export(self):
        page = build(fixture())
        self.assertEqual(page.count('id="physical-save"'), 1)
        self.assertEqual(page.count('id="physical-progress"'), 1)
        self.assertEqual(page.count('id="physical-load"'), 1)
        self.assertEqual(page.count('id="physical-status"'), 1)
        self.assertEqual(page.count('name="studioBuild"'), 1)
        self.assertIn('"physical-trackpad-session-user-observation"', page)
        self.assertIn('"chimera-trackpad-session.json"', page)
        self.assertIn("parsePhysicalSession", page)

    def test_timeline_uses_only_the_matching_plan(self):
        plan = json.dumps({"events": [
            {"time": 0.01, "frame": {"level": 0.75, "durationMS": 6}},
        ]}).encode()
        wav_hash = hashlib.sha256(pcm()).hexdigest()
        with patch.dict(PLAN_FOR_WAV, {wav_hash: hashlib.sha256(plan).hexdigest()}):
            for payload, expected in ((plan, 1), (plan + b" ", 0)):
                with self.subTest(expected=expected):
                    page = build(fixture(lambda _, files: files.append(
                        ("tr-song-singing-haptics.json", payload))))
                    self.assertEqual(page.count('<figure class="timeline">'), expected)
                    self.assertEqual(page.count('<rect x="10.00" y="25.00" '
                                                'width="6.0000" height="75.00"/>'), expected)
                    self.assertEqual(page.count('<audio controls'), 4)

    def test_rejects_modified_wav(self):
        with self.assertRaisesRegex(ValueError, "checksum"):
            build(fixture(lambda report, files: files.__setitem__(0, (files[0][0], files[0][1] + b"x"))))

    def test_rejects_missing_or_duplicated_cases(self):
        for mutate in (lambda cases: cases.pop(), lambda cases: cases.__setitem__(0, cases[1])):
            with self.subTest(mutate=mutate), self.assertRaisesRegex(ValueError, "each language"):
                build(fixture(lambda report, files: mutate(report["cases"])))

    def test_rejects_duplicate_or_oversized_members(self):
        with warnings.catch_warnings():
            warnings.simplefilter("ignore", UserWarning)
            for mutate in (lambda files: files.append(files[0]),
                           lambda files: files.__setitem__(0, (files[0][0], b"x" * (512 * 1024 + 1)))):
                with self.subTest(mutate=mutate), self.assertRaisesRegex(ValueError, "one file"):
                    build(fixture(lambda report, files: mutate(files)))

    def test_requires_wave_format_even_when_checksum_matches(self):
        def change_rate(report, files):
            audio = pcm(16000)
            files[0] = (files[0][0], audio)
            report["cases"][0]["drySHA256"] = hashlib.sha256(audio).hexdigest()

        with self.assertRaisesRegex(ValueError, "48 kHz"):
            build(fixture(change_rate))

    def test_rejects_invalid_revision_in_report(self):
        with self.assertRaisesRegex(ValueError, "revision"):
            build(fixture(lambda report, files: report.update(tihuluCommit="<unknown>")))


if __name__ == "__main__":
    unittest.main()
