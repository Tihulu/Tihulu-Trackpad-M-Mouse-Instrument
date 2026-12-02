"""Regression cases for the two pinned CHIMERA singing fixtures."""
import unittest

from chimera_haptic_vocal_rehearsal import NOTES, pitch_report, singing_score_check


def assess(frequencies, voiced_hops=45):
    rows = [{"time": 0.65 + index + hop / 100, "fundamentalHz": hz}
            for index, hz in enumerate(frequencies) for hop in range(voiced_hops)]
    return singing_score_check(pitch_report(rows))


class SingingScoreTests(unittest.TestCase):
    target = [440 * 2 ** ((midi - 69) / 12) for midi in NOTES]

    def test_reference_score(self):
        self.assertTrue(assess(self.target)["passed"])

    def test_flattened_microtonal_step(self):
        middle = (self.target[0] * self.target[1]) ** 0.5
        result = assess([middle, middle, self.target[2]])
        self.assertTrue(result["sustainedNotesPass"])
        self.assertFalse(result["microtonalStepPass"])
        self.assertFalse(result["passed"])

    def test_octave_error(self):
        self.assertFalse(assess([*self.target[:2], self.target[2] / 2])["passed"])

    def test_minimum_voiced_coverage(self):
        self.assertTrue(assess(self.target, 23)["passed"])
        self.assertFalse(assess(self.target, 22)["passed"])
        missing = assess([self.target[0], None, self.target[2]])
        self.assertIsNone(missing["measuredStepCents"])
        self.assertFalse(missing["passed"])


if __name__ == "__main__":
    unittest.main()
