"""Generate direct-MPE rehearsals for CHIMERA Sing and Play."""

import struct


def _variable_length(value: int) -> bytes:
    encoded = [value & 0x7F]
    value >>= 7
    while value:
        encoded.append(0x80 | (value & 0x7F))
        value >>= 7
    return bytes(reversed(encoded))


class _MidiTrack:
    ticks_per_beat = 480

    def __init__(self, name, microseconds_per_beat):
        self.data = bytearray()
        self.last_tick = 0
        self.meta(0, 0x03, name)
        self.meta(0, 0x51, microseconds_per_beat.to_bytes(3, "big"))
        self.meta(0, 0x58, bytes((4, 2, 24, 8)))

    def event(self, beat, message):
        tick = round(beat * self.ticks_per_beat)
        if tick < self.last_tick:
            raise ValueError("MIDI events must be ordered by beat")
        self.data.extend(_variable_length(tick - self.last_tick))
        self.data.extend(message)
        self.last_tick = tick

    def meta(self, beat, kind, payload):
        self.event(beat, bytes([0xFF, kind]) + _variable_length(len(payload)) + payload)

    def bend(self, beat, channel, value):
        self.event(beat, (0xE0 + channel - 1, value & 0x7F, value >> 7))

    def control(self, beat, number, value):
        self.event(beat, (0xB0, number, value))  # Lower-zone master, channel 1

    def note(self, beat, channel, key, pressed):
        status, velocity = (0x90, 96) if pressed else (0x80, 0)
        self.event(beat, (status + channel - 1, key, velocity))

    def finish(self, beat):
        self.meta(beat, 0x2F, b"")
        header = b"MThd" + struct.pack(">IHHH", 6, 0, 1, self.ticks_per_beat)
        return header + b"MTrk" + struct.pack(">I", len(self.data)) + self.data


def build_expression_midi() -> bytes:
    """Return a type-0 MIDI file at 60 BPM, with all controls restored."""
    track = _MidiTrack(b"CHIMERA - master expression", 1_000_000)
    track.meta(0, 0x06, b"Master wheel above member tuning")
    track.bend(0, 1, 8192)
    track.control(0, 1, 0)
    track.control(0, 7, 127)  # Make the region playable after an earlier master-volume fade.
    track.control(0, 11, 127)
    track.bend(0, 2, 9216)  # +25 cents at the two-semitone member range
    track.note(0, 2, 60, True)
    track.bend(1, 1, 10240)  # Add 50 cents while the +25-cent member is held
    track.bend(2, 1, 8192)
    track.note(3, 2, 60, False)

    track.meta(4, 0x06, b"Master vibrato")
    track.note(4, 2, 60, True)
    track.control(5, 1, 96)
    track.control(6, 1, 0)
    track.note(7, 2, 60, False)

    track.meta(8, 0x06, b"Master expression")
    track.note(8, 2, 60, True)
    track.control(9, 11, 48)
    track.control(10, 11, 127)
    track.note(11, 2, 60, False)

    track.meta(12, 0x06, b"New member at neutral master")
    track.bend(12, 3, 7168)  # -25 cents
    track.note(12, 3, 60, True)
    track.note(14, 3, 60, False)
    track.bend(15, 2, 8192)
    track.bend(15, 3, 8192)
    return track.finish(16)


def build_reference_melody_midi(*, opening_only: bool = False) -> bytes:
    """Play the H5 targets on member 2, with a two-semitone host bend range."""
    name = b"CHIMERA - H5 first two syllables" if opening_only else b"CHIMERA - H5 reference melody"
    track = _MidiTrack(name, 500_000)
    track.bend(0, 1, 8192)
    track.control(0, 1, 0)
    track.control(0, 7, 127)
    track.control(0, 11, 127)
    track.bend(0, 2, 8192)

    # H5 score: a 300 ms lead-in, then one attack every two beats at 120 BPM.
    # Lift 12 ticks early between notes and stage the bend halfway through the gap.
    step_bend = 8192 + round(8192 * (12 / 53) / 2)
    track.note(0.6, 2, 57, True)
    track.note(2.6 - 12 / 480, 2, 57, False)
    track.bend(2.6 - 6 / 480, 2, step_bend)
    track.note(2.6, 2, 57, True)
    track.note(4.6 - 12 / 480, 2, 57, False)
    track.bend(4.6 - 6 / 480, 2, 8192)
    if opening_only:
        return track.finish(4.6)  # Match the end of the 2.30-second opening WAV.

    track.note(4.6, 2, 69, True)
    track.note(6.6, 2, 69, False)
    return track.finish(8)
