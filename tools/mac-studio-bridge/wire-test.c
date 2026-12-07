// SPDX-License-Identifier: AGPL-3.0-or-later
#include "MIDIWire.h"
#include <assert.h>
#include <stdio.h>
#include <string.h>
int main(void) {
    StudioWire p={0}; uint8_t out[3]={0};
    uint8_t stream[]={0x90,60,100,67,0xf8,90,0xb3,1,72,0xe3,0,64,0xc0,19,20,0xf0,1,2,0xf7,42,64,0x80,60,0};
    uint8_t want[][3]={{0x90,60,100},{0x90,67,90},{0xb3,1,72},{0xe3,0,64},{0xc0,19,0},{0xc0,20,0},{0x80,60,0}};
    unsigned used=0;
    for(unsigned i=0;i<sizeof(stream);i++) {
        unsigned n=studioRead(&p,stream[i],out);
        if (n) { assert(used<7); assert(n==studioLength(want[used][0])); assert(!memcmp(out,want[used],n)); used++; }
    }
    assert(used==7); puts("CoreMIDI channel voice, running status, interleaved clock and SysEx rejection passed.");
}
