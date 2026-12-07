// SPDX-License-Identifier: AGPL-3.0-or-later
#ifndef STUDIO_MIDI_WIRE_H
#define STUDIO_MIDI_WIRE_H
#include <stdint.h>
#include <stdbool.h>
typedef struct { uint8_t status, count, data[2]; } StudioWire;
static inline unsigned studioLength(uint8_t status) {
    if (status < 0x80 || status >= 0xf0) return 0;
    return (status >> 4 == 12 || status >> 4 == 13) ? 2 : 3;
}
// Channel voice only. Real-time bytes can occur anywhere, including between data bytes.
static inline unsigned studioRead(StudioWire *wire, uint8_t b, uint8_t out[3]) {
    if (b >= 0xf8) return 0;
    if (b & 0x80) {
        wire->status = studioLength(b) ? b : 0;
        wire->count = 0;
        return 0;
    }
    if (!wire->status) return 0;
    wire->data[wire->count++] = b;
    unsigned n = studioLength(wire->status);
    if (wire->count != n-1) return 0;
    out[0] = wire->status; out[1] = wire->data[0];
    if (n==3) out[2] = wire->data[1];
    wire->count=0;
    return n;
}
#endif
