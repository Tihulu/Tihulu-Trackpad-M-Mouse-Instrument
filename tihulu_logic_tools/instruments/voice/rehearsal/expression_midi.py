"""Generate a four-bar direct-MPE rehearsal for CHIMERA Sing and Play."""

import struct


def _variable_length(value: int) -> bytes:
    encoded = [value & 0x7F]
    value >>= 7
    while value:
        encoded.append(0x80 | (value & 0x7F))
        value >>= 7
    return bytes(reversed(encoded))


def build_expression_midi() -> bytes:
    """Return a type-0 MIDI file at 60 BPM, with all controls restored."""
    ticks_per_beat = 480
    track = bytearray()
    last_beat = 0

    def event(beat, message):
        nonlocal last_beat
        if beat < last_beat:
            raise ValueError("MIDI events must be ordered by beat")
        track.extend(_variable_length((beat - last_beat) * ticks_per_beat))
        track.extend(message)
        last_beat = beat

    def meta(beat, kind, payload):
        event(beat, bytes([0xFF, kind]) + _variable_length(len(payload)) + payload)

    def bend(beat, channel, value):
        event(beat, (0xE0 + channel - 1, value & 0x7F, value >> 7))

    def control(beat, number, value):
        event(beat, (0xB0, number, value))  # Lower-zone master, channel 1

    def note(beat, channel, pressed):
        status, velocity = (0x90, 96) if pressed else (0x80, 0)
        event(beat, (status + channel - 1, 60, velocity))

    meta(0, 0x03, b"CHIMERA - master expression")
    meta(0, 0x51, (1_000_000).to_bytes(3, "big"))
    meta(0, 0x58, bytes((4, 2, 24, 8)))
    meta(0, 0x06, b"Master wheel above member tuning")
    bend(0, 1, 8192)
    control(0, 1, 0)
    control(0, 7, 127)  # Make the region playable after an earlier master-volume fade.
    control(0, 11, 127)
    bend(0, 2, 9216)  # +25 cents at the two-semitone member range
    note(0, 2, True)
    bend(1, 1, 10240)  # Add 50 cents while the +25-cent member is held
    bend(2, 1, 8192)
    note(3, 2, False)

    meta(4, 0x06, b"Master vibrato")
    note(4, 2, True)
    control(5, 1, 96)
    control(6, 1, 0)
    note(7, 2, False)

    meta(8, 0x06, b"Master expression")
    note(8, 2, True)
    control(9, 11, 48)
    control(10, 11, 127)
    note(11, 2, False)

    meta(12, 0x06, b"New member at neutral master")
    bend(12, 3, 7168)  # -25 cents
    note(12, 3, True)
    note(14, 3, False)
    bend(15, 2, 8192)
    bend(15, 3, 8192)
    meta(16, 0x2F, b"")

    header = b"MThd" + struct.pack(">IHHH", 6, 0, 1, ticks_per_beat)
    return header + b"MTrk" + struct.pack(">I", len(track)) + track
