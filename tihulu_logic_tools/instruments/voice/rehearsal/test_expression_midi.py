"""Decode the generated file independently of its writer and check its phrases."""

import io
import struct
import unittest

from expression_midi import build_expression_midi


def read_variable(stream):
    value = 0
    for _ in range(4):
        octet = stream.read(1)[0]
        value = (value << 7) + (octet & 0x7F)
        if octet < 128:
            return value
    raise ValueError("invalid MIDI variable length")


class ExpressionMidiTests(unittest.TestCase):
    def setUp(self):
        data = build_expression_midi()
        self.assertEqual(data[:14], b"MThd" + struct.pack(">IHHH", 6, 0, 1, 480))
        self.assertEqual(data[14:18], b"MTrk")
        self.assertEqual(int.from_bytes(data[18:22], "big"), len(data) - 22)
        stream = io.BytesIO(data[22:])
        self.events = []
        self.meta = []
        tick = 0
        while stream.tell() < len(data) - 22:
            tick += read_variable(stream)
            beat, remainder = divmod(tick, 480)
            self.assertEqual(remainder, 0)
            status = stream.read(1)[0]
            if status == 0xFF:
                kind = stream.read(1)[0]
                self.meta.append((beat, kind, stream.read(read_variable(stream))))
            else:
                self.assertIn(status >> 4, (8, 9, 11, 14))
                a, b = stream.read(2)
                self.assertLess(max(a, b), 128)
                self.events.append((beat, status, a, b))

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


if __name__ == "__main__":
    unittest.main()
