"""Decode the generated file independently of its writer and check its phrases."""

import hashlib
import io
import struct
import unittest

from expression_midi import build_expression_midi, build_reference_melody_midi


def read_variable(stream):
    value = 0
    for _ in range(4):
        octet = stream.read(1)[0]
        value = (value << 7) + (octet & 0x7F)
        if octet < 128:
            return value
    raise ValueError("invalid MIDI variable length")


class MidiTestCase(unittest.TestCase):
    def decode(self, data):
        self.assertEqual(data[:14], b"MThd" + struct.pack(">IHHH", 6, 0, 1, 480))
        self.assertEqual(data[14:18], b"MTrk")
        self.assertEqual(int.from_bytes(data[18:22], "big"), len(data) - 22)
        stream = io.BytesIO(data[22:])
        events = []
        meta = []
        tick = 0
        while stream.tell() < len(data) - 22:
            tick += read_variable(stream)
            status = stream.read(1)[0]
            if status == 0xFF:
                kind = stream.read(1)[0]
                meta.append((tick, kind, stream.read(read_variable(stream))))
            else:
                self.assertIn(status >> 4, (8, 9, 11, 14))
                a, b = stream.read(2)
                self.assertLess(max(a, b), 128)
                events.append((tick, status, a, b))

        return events, meta


class ExpressionMidiTests(MidiTestCase):
    def setUp(self):
        events, meta = self.decode(build_expression_midi())
        self.events = [(tick / 480, *rest) for tick, *rest in events]
        self.meta = [(tick / 480, *rest) for tick, *rest in meta]

    def test_existing_region_bytes(self):
        self.assertEqual(hashlib.sha256(build_expression_midi()).hexdigest(),
                         "1b5f6b8faa3c88aa7aeaccc592db596a6d596f8893b83dd01a436ce8a26d13ce")

    def test_meter_tempo_and_four_bar_end(self):
        self.assertIn((0, 0x51, bytes.fromhex("0f4240")), self.meta)
        self.assertIn((0, 0x58, bytes((4, 2, 24, 8))), self.meta)
        self.assertEqual([beat for beat, kind, _ in self.meta if kind == 6], [0, 4, 8, 12])
        self.assertEqual(self.meta[-1], (16, 0x2F, b""))

    def test_member_ownership_attack_timing_and_bend_cleanup(self):
        notes = [event for event in self.events if event[1] >> 4 in (8, 9)]
        self.assertEqual(notes, [
            (0, 0x91, 60, 96), (3, 0x81, 60, 0),
            (4, 0x91, 60, 96), (7, 0x81, 60, 0),
            (8, 0x91, 60, 96), (11, 0x81, 60, 0),
            (12, 0x92, 60, 96), (14, 0x82, 60, 0),
        ])
        member_events = [e for e in self.events if e[1] & 15]
        self.assertEqual(member_events, [
            (0, 0xE1, 0, 72), *notes[:6], (12, 0xE2, 0, 56), *notes[6:],
            (15, 0xE1, 0, 64), (15, 0xE2, 0, 64),
        ])

    def test_master_controls_change_and_restore_in_separate_phrases(self):
        master = [e for e in self.events if (e[1] & 15) == 0]
        self.assertEqual(master, [
            (0, 0xE0, 0, 64), (0, 0xB0, 1, 0), (0, 0xB0, 7, 127), (0, 0xB0, 11, 127),
            (1, 0xE0, 0, 80), (2, 0xE0, 0, 64),
            (5, 0xB0, 1, 96), (6, 0xB0, 1, 0),
            (9, 0xB0, 11, 48), (10, 0xB0, 11, 127),
        ])
        self.assertEqual(self.events[:4], master[:4])

    def test_inherited_master_volume_is_reset_before_the_first_attack(self):
        for initial in (0, 32, 127):
            with self.subTest(initial=initial):
                volume = initial
                at_attacks = []
                for beat, status, key, value in self.events:
                    if status == 0xB0 and key == 7:
                        volume = value
                    if status >> 4 == 9 and value:
                        at_attacks.append((beat, volume))
                self.assertEqual(at_attacks, [(0, 127), (4, 127), (8, 127), (12, 127)])


class ReferenceMelodyMidiTests(MidiTestCase):
    def setUp(self):
        self.events, self.meta = self.decode(build_reference_melody_midi())

    def test_full_melody_preserves_the_original_region(self):
        self.assertEqual(hashlib.sha256(build_reference_melody_midi()).hexdigest(),
                         "de707dd96ee62150a455ac8133dcb6bbbc72436b9eb0e86677acc43ccdfca9f1")

    def test_opening_matches_first_two_notes_and_ends_on_the_cut_boundary(self):
        events, meta = self.decode(build_reference_melody_midi(opening_only=True))
        self.assertEqual(events, [event for event in self.events if event[0] < 2208])
        self.assertEqual(events[-2:], [(2196, 0x81, 57, 0), (2202, 0xE1, 0, 64)])
        self.assertEqual(meta, [
            (0, 0x03, b"CHIMERA - H5 first two syllables"),
            (0, 0x51, (500_000).to_bytes(3, "big")),
            (0, 0x58, bytes((4, 2, 24, 8))),
            (2208, 0x2F, b""),
        ])

    def test_score_tempo_attacks_releases_and_two_bar_end(self):
        self.assertIn((0, 0x51, (500_000).to_bytes(3, "big")), self.meta)
        self.assertIn((0, 0x58, bytes((4, 2, 24, 8))), self.meta)
        self.assertEqual(self.meta[-1], (3840, 0x2F, b""))
        self.assertEqual([e for e in self.events if e[1] >> 4 in (8, 9)], [
            (288, 0x91, 57, 96), (1236, 0x81, 57, 0),
            (1248, 0x91, 57, 96), (2196, 0x81, 57, 0),
            (2208, 0x91, 69, 96), (3168, 0x81, 69, 0),
        ])

    def test_neutral_master_and_separate_tuned_attacks(self):
        master = [e for e in self.events if e[1] & 15 == 0]
        self.assertEqual(master, [
            (0, 0xE0, 0, 64), (0, 0xB0, 1, 0), (0, 0xB0, 7, 127), (0, 0xB0, 11, 127),
        ])
        member_bend = None
        held_key = None
        pitches = []
        last_bend_tick = None
        for tick, status, a, b in self.events:
            if status & 15 == 0:
                continue
            self.assertEqual(status & 15, 1)
            if status == 0xE1:
                self.assertIsNone(held_key)
                member_bend = a + 128 * b
                last_bend_tick = tick
            elif status == 0x91:
                self.assertIsNone(held_key)
                self.assertLess(last_bend_tick, tick)
                held_key = a
                pitches.append(100 * a + 200 * (member_bend - 8192) / 8192)
            else:
                self.assertEqual(status, 0x81)
                self.assertEqual(a, held_key)
                held_key = None
        self.assertEqual(len(pitches), 3)
        for actual, expected in zip(pitches, [5700, 5700 + 1200 / 53, 6900]):
            self.assertAlmostEqual(actual, expected, delta=0.0123)  # Half a pitch-wheel step
        self.assertIsNone(held_key)
        self.assertEqual(member_bend, 8192)


if __name__ == "__main__":
    unittest.main()
