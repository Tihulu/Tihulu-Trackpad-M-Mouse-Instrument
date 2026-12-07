// SPDX-License-Identifier: AGPL-3.0-only
#include "ControllerRouting.h"
#include <cstdlib>
#include <iostream>
#include <vector>

namespace {
void require(bool success, const char* message) {
    if (!success) { std::cerr << message << '\n'; std::exit(1); }
}
struct Rig {
    tihulu::ControllerRouting routing;
    std::vector<tihulu::Wire> sent;
    auto wire() { return [this](tihulu::Wire w) { sent.push_back(w); }; }
    bool host(int status, int a, int b) {
        const uint8_t data[] { uint8_t(status), uint8_t(a), uint8_t(b) };
        return routing.host(data, 3);
    }
    void expect(int status, int a, int b) {
        require(sent.size() == 1, "Expected exactly one outgoing event");
        const auto w = sent.front(); sent.clear();
        require(w.status == status && w.data1 == a && w.data2 == b, "MIDI bytes differ");
    }
    void silence() { require(sent.empty(), "Unexpected MIDI event"); }
};
}
int main() {
    Rig r;
    r.routing.key(0, true, r.wire()); r.expect(0x90, 60, 96);
    r.routing.key(0, true, r.wire()); r.silence();
    r.routing.key(0, false, r.wire()); r.silence();
    require(!r.host(0x90, 60, 80), "Local note must cover coincident host note");
    r.routing.key(0, false, r.wire()); r.silence();
    require(r.host(0x80, 60, 0), "Final host note-off must reach synth");

    require(r.host(0x92, 90, 88), "Other channels pass through");
    require(r.host(0x90, 60, 82), "Host initiates note");
    r.routing.key(0, true, r.wire()); r.silence();
    require(!r.host(0x90, 60, 0), "Velocity-zero note-off retained for local owner");
    r.routing.configure(3, 0, 65, r.wire()); r.expect(0x80, 60, 0);
    r.routing.key(7, true, r.wire()); r.expect(0x93, 77, 96);
    r.routing.release(r.wire()); r.expect(0x83, 77, 0);
    require(r.host(0x82, 90, 0), "Releasing local notes must preserve other channels");

    r.routing.pedal(1, true, r.wire()); r.expect(0xb3, 64, 127);
    r.routing.pedal(2, true, r.wire()); r.silence();
    r.routing.pedal(1, false, r.wire()); r.silence();
    require(!r.host(0xb3, 64, 32), "External sustain must not cancel local sustain");
    r.routing.pedal(2, false, r.wire()); r.expect(0xb3, 64, 32);

    require(r.host(0xb3, 1, 22), "Upstream modulation passes while idle");
    r.routing.position(.75f, r.wire()); r.expect(0xb3, 1, 95);
    require(!r.host(0xb3, 1, 39), "Active local slider supersedes host modulation");
    require(r.host(0xb4, 1, 104), "Other channel remains independent");
    r.routing.configure(3, 5, 60, r.wire()); r.expect(0xb3, 1, 39);
    require(r.host(0xe3, 0, 65), "Host wheel initially free");
    r.routing.position(1, r.wire()); r.expect(0xe3, 127, 127);
    r.routing.release(r.wire()); r.expect(0xe3, 0, 65);

    r.routing.configure(1, 4, 115, r.wire()); r.silence();
    r.routing.position(.49f, r.wire()); r.expect(0xb1,64,0);
    r.routing.position(.5f, r.wire()); r.expect(0xb1,64,127);
    r.routing.key(7,true,r.wire()); r.expect(0x91,127,96);
    require(r.host(0xb1,123,0), "All notes off must pass through");
    r.routing.key(7,false,r.wire()); r.silence();
    require(r.host(0xb1,121,0), "Reset all controllers must pass through");
    r.routing.release(r.wire()); r.silence();

    // Leaving the contextual Touch Bar releases only the strip's contribution.
    r.routing.configure(0, 0, 60, r.wire()); r.silence();
    r.routing.key(0, true, r.wire(), true); r.expect(0x90, 60, 96);
    r.routing.key(0, true, r.wire()); r.silence();
    r.routing.release(r.wire(), tihulu::Release::strip); r.silence();
    r.routing.key(0, false, r.wire(), true); r.silence();
    r.routing.key(0, false, r.wire()); r.expect(0x80, 60, 0);
    r.routing.pedal(8, true, r.wire()); r.expect(0xb0, 64, 127);
    r.routing.pedal(1, true, r.wire()); r.silence();
    r.routing.release(r.wire(), tihulu::Release::strip); r.silence();
    r.routing.pedal(1, false, r.wire()); r.expect(0xb0, 64, 0);
    r.routing.position(.25f, r.wire()); r.expect(0xb0, 1, 32);
    r.routing.position(1.f, r.wire(), true); r.expect(0xb0, 1, 127);
    r.routing.position(.5f, r.wire()); r.silence();
    r.routing.release(r.wire(), tihulu::Release::strip); r.expect(0xb0, 1, 64);
    r.routing.release(r.wire()); r.expect(0xb0, 1, 0);

    require(r.host(0x90, 60, 88), "External note at end of stream");
    r.routing.resetUpstream();
    r.routing.key(0, true, r.wire()); r.expect(0x90, 60, 96);
    r.routing.release(r.wire()); r.expect(0x80, 60, 0);

    const uint8_t sysex[] = {0xf0, 0x7e, 0x7f, 0xf7};
    require(r.routing.host(sysex, sizeof(sysex)), "SysEx must pass transparently");
}
