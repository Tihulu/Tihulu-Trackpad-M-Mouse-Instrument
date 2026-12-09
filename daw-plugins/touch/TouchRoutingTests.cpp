// SPDX-License-Identifier: AGPL-3.0-only
#include "TouchRouting.h"
#include "SwipeGesture.h"
#include <cstdlib>
#include <iostream>
#include <limits>
#include <vector>

using namespace tihulu;
using namespace tihulu::touch;

struct Fixture {
    Routing routing;
    std::vector<Wire> output;
    void operator()(Wire event) { output.push_back(event); }
    auto sink() { return [this](Wire event) { (*this)(event); }; }
    void map(Mapping value) { routing.configure(value, sink()); }
    void send(Phase phase, int slot, float x = 0.f, float y = 0.f) { routing.apply({phase, slot, x, y}, sink()); }
    void release() { routing.release(sink()); }
    bool host(int type, int a, int b) {
        const uint8_t bytes[] = {static_cast<uint8_t>(type), static_cast<uint8_t>(a), static_cast<uint8_t>(b)};
        return routing.host(bytes, 3, sink());
    }
    void expect(std::initializer_list<Wire> events, int line) {
        const bool ok = output.size() == events.size() && std::equal(events.begin(), events.end(), output.begin(),
            [](Wire a, Wire b) { return a.status == b.status && a.data1 == b.data1 && a.data2 == b.data2; });
        if (!ok) {
            std::cerr << "Unexpected MIDI at line " << line << ':';
            for (auto event : output) std::cerr << " [" << event.status << ',' << event.data1 << ',' << event.data2 << ']';
            std::cerr << '\n';
            std::exit(1);
        }
        output.clear();
    }
};
#define EVENTS(...) f.expect({__VA_ARGS__}, __LINE__)
#define CHECK(x) do { if (!(x)) { std::cerr << "Check failed at " << __LINE__ << '\n'; std::exit(1); } } while (false)

int main() {
    Fixture f;
    f.send(Phase::begin, 0); f.send(Phase::begin, 0); f.send(Phase::begin, 1);
    EVENTS({0x90,60,96});
    f.send(Phase::move, 0, 1); EVENTS({0x90,72,96});
    f.send(Phase::end, 1); f.send(Phase::end, 0); EVENTS({0x80,60,0},{0x80,72,0});
    f.send(Phase::move, 0, .6f); f.send(Phase::begin, -1); f.send(Phase::end, 10); EVENTS();

    CHECK(f.host(0x90,60,87)); f.send(Phase::begin, 0); EVENTS();
    CHECK(!f.host(0x90,60,0)); f.send(Phase::end, 0); EVENTS({0x80,60,0});
    f.send(Phase::begin, 0); CHECK(!f.host(0x90,60,87)); f.send(Phase::end, 0);
    EVENTS({0x90,60,96}); CHECK(f.host(0x80,60,0));

    f.map({2, 60, 5, false, false});
    CHECK(f.host(0xe2,15,53));
    f.send(Phase::begin,0,1,.2f); EVENTS({0xe2,127,127});
    f.send(Phase::begin,1,0,.4f); EVENTS({0xe2,0,0});
    CHECK(!f.host(0xe2,11,45));
    f.send(Phase::end,1); EVENTS({0xe2,127,127});
    f.send(Phase::end,0); EVENTS({0xe2,11,45});
    f.send(Phase::begin,0,.5f); EVENTS({0xe2,0,64});
    f.release(); f.send(Phase::move,0,1); EVENTS({0xe2,11,45});

    f.map({2, 60, 1, false, true});
    f.send(Phase::begin,0,1,.25f); EVENTS({0xb2,11,32});
    CHECK(!f.host(0xb2,11,78)); CHECK(f.host(0xb3,11,79)); CHECK(f.host(0x92,63,82));
    f.send(Phase::move,0,0,.25f); EVENTS();
    f.send(Phase::end,0); EVENTS({0xb2,11,78});

    f.map({2, 60, 4, false, true});
    f.send(Phase::lock,1); f.send(Phase::hold,1); f.send(Phase::begin,0,0,.95f);
    EVENTS({0xb2,64,127},{0xb2,64,127}); // First movement explicitly transmits the overlay.
    f.send(Phase::lock,0); f.send(Phase::end,0); EVENTS();
    CHECK(f.host(0xb2,64,127)); f.send(Phase::hold,0); EVENTS();
    CHECK(f.host(0xb2,64,0));

    f.map({0, 60, 5, true, true});
    f.send(Phase::begin,0,0,1); EVENTS({0x90,60,96},{0xe0,127,127});
    f.map({1, 62, -1, true, true});
    f.send(Phase::move,0,1,.9f); EVENTS({0x80,60,0},{0xe0,0,64});
    f.send(Phase::begin,1,1); EVENTS({0x91,74,96});
    f.send(Phase::move,1,std::numeric_limits<float>::quiet_NaN(),0); EVENTS({0x81,74,0});
    f.send(Phase::begin,1,0); EVENTS({0x91,62,96});
    CHECK(f.host(0xb1,123,0)); EVENTS({0x81,62,0});
    f.send(Phase::move,1,1); EVENTS();
    f.release(); f.release(); EVENTS();
    // A precise swipe plays from the retained virtual position. Inertia, stale
    // moves, cancelled strokes and post-disarm phase-less events cannot rearm it.
    f.map({});
    SwipeGesture swipe;
    auto surface = [&](Event e) { f.routing.apply(e, f.sink()); };
    swipe.input(Stroke::begin, -120, 0, 1000, surface); EVENTS({0x90,60,96});
    swipe.input(Stroke::move, 240, 0, 1010, surface); EVENTS({0x80,60,0},{0x90,72,96});
    swipe.input(Stroke::end, 0, 0, 1011, surface); EVENTS({0x80,72,0});
    swipe.input(Stroke::momentum, -240, 0, 1012, surface); EVENTS();
    swipe.input(Stroke::move, -240, 0, 1030, surface); EVENTS();
    swipe.input(Stroke::unphased, -240, 0, 1200, surface); EVENTS({0x90,60,96});
    swipe.tick(1419, surface); EVENTS(); swipe.tick(1420, surface); EVENTS({0x80,60,0});
    swipe.input(Stroke::begin, 0, 0, 1430, surface); EVENTS({0x90,60,96});
    swipe.input(Stroke::cancel, 0, 0, 1435, surface); EVENTS({0x80,60,0});
    swipe.disarm(1500); swipe.input(Stroke::unphased, 12, 0, 1580, surface); EVENTS();
    swipe.input(Stroke::unphased, 12, 0, 1790, surface); EVENTS();
    swipe.input(Stroke::begin, 240, 0, 1810, surface); EVENTS({0x90,72,96});
    swipe.input(Stroke::momentum, -90, 0, 1811, surface); EVENTS({0x80,72,0});
    f.map({3,60,1,false,true});
    swipe.input(Stroke::begin, 0, 120, 1900, surface); EVENTS({0xb3,11,127});
    swipe.input(Stroke::move, 0, -240, 1901, surface); EVENTS({0xb3,11,0});
    swipe.input(Stroke::end, 0, 0, 1902, surface); EVENTS({0xb3,11,79});
    std::cout << "Touch routing passed: notes, ownership, axes, MIDI passthrough, sustain, remap, panic and cleanup.\n";
}
