// SPDX-License-Identifier: AGPL-3.0-only
#include "Performance.h"
#include <cstdlib>
#include <iostream>

using namespace tihulu::vocal;
static void check(bool result, const char* message) {
    if (!result) { std::cerr << message << '\n'; std::exit(1); }
}
static void midi(Performance& p, int a, int b, int c) {
    const std::uint8_t d[] = {std::uint8_t(a),std::uint8_t(b),std::uint8_t(c)};
    p.midi(d, 3);
}
static void expressionControlsHeldVoice() {
    Performance controlled, reference;
    for (auto* p : {&controlled, &reference}) {
        p->prepare(48000);
        p->setPhrase(tihulu::voice::makePhrase(u8"merhaba"));
        p->configure(Mode::together, 0, 100);
        midi(*p, 0x91, 62, 127);
    }
    const auto firstAttack = controlled.attacks();
    const auto compare = [&](unsigned expression) {
        double baseEnergy = 0;
        for (int i = 0; i < 128; ++i) {
            const auto v = reference.sample();
            const auto scaled = controlled.sample();
            check(std::abs(scaled - v * (expression / 127.0f)) < 1e-6f,
                  "CC11 must scale each audio sample without restarting the vowel");
            baseEnergy += v*v;
        }
        check(baseEnergy > 1e-6, "expression reference voice was silent");
        check(controlled.cue().velocity == expression, "CC11 tactile level");
        const auto expected = Frame::from(reference.cue()).level * expression / 127.0;
        check(std::abs(Frame::from(controlled.cue()).level - expected) < 1e-8, "physical frame level");
    };
    compare(127);
    midi(controlled, 0xb0, 11, 0); compare(127);
    midi(controlled, 0xb1, 11, 64); compare(64);
    midi(controlled, 0xb1, 11, 0); compare(0);
    midi(controlled, 0xb0, 121, 0); compare(0);
    midi(controlled, 0xb1, 121, 0); compare(127);
    midi(controlled, 0xb1, 11, 23); compare(23);
    midi(controlled, 0xb1, 11, 127); compare(127);
    check(controlled.attacks() == firstAttack, "expression changes retriggered the syllable");

    midi(controlled, 0xb1, 11, 24);
    midi(controlled, 0x90, 64, 127);
    check(controlled.cue().velocity == 127, "channel switch inherited another channel's CC11");
    midi(controlled, 0x80, 64, 0);
    check(controlled.cue().velocity == 24, "fallback to held note lost expression ownership");
    midi(controlled, 0xb1, 64, 127);
    midi(controlled, 0x81, 62, 0);
    midi(controlled, 0xb1, 11, 0);
    check(controlled.cue().pack() == 0, "expression did not silence a pedal-held voice");
    midi(controlled, 0xb1, 64, 0);
    for (int i=0; i<128; ++i) check(controlled.sample() == 0, "note release unmuted an expression-zero tail");

    midi(controlled, 0x91, 62, 127);
    controlled.playText();
    check(controlled.expressionChannel() == -1 && controlled.cue().velocity == 96,
          "manual text preview inherited a MIDI channel mute");
    controlled.stop();
    midi(controlled, 0x91, 62, 127);
    check(controlled.cue().velocity == 127, "stop retained a channel controller from the prior session");
}
int main() {
    expressionControlsHeldVoice();
    Performance p;
    p.prepare(48000);
    p.setPhrase(tihulu::voice::makePhrase(u8"su ela"));
    p.configure(Mode::together, 2, 100);
    midi(p, 0x90, 69, 100);
    check(p.cue().pack() == 0, "another MIDI channel excited the actuator");
    midi(p, 0x91, 69, 100);
    auto first = Frame::from(p.cue());
    check(first.carrier == 440 && p.syllable() == 0, "combined note onset");
    for (int i=0; i<4800; ++i) p.sample();
    auto second = Frame::from(p.cue());
    check(second.carrier == 440 && p.syllable() == 1 && second.overtone != first.overtone,
          "changing lyrics must articulate a held MIDI pitch");
    midi(p, 0xe1, 0, 96);
    check(p.cue().note == 70, "channel bend on held note");
    midi(p, 0xb1, 64, 127);
    midi(p, 0x81, 69, 0);
    check(p.cue().velocity == 100, "sustain prematurely released the held note");
    midi(p, 0xb1, 64, 0);
    check(p.cue().velocity == 0, "sustain release left a tactile voice");
    p.configure(Mode::notes, 0, 100);
    midi(p, 0x90, 48, 90); midi(p, 0x92, 48, 120);
    midi(p, 0x92, 48, 0);
    check(p.cue().velocity == 90 && Frame::from(p.cue()).mix == 0, "separate channel ownership / note mode");
    midi(p, 0x90, 48, 80); midi(p, 0x80, 48, 0);
    check(p.cue().velocity == 80, "repeated note ownership");
    midi(p, 0xb0, 120, 0);
    check(p.cue().pack() == 0, "all sound off");
    p.configure(Mode::words, 0, 100);
    midi(p, 0x90, 67, 100);
    check(p.cue().velocity == 0, "MIDI note triggered Words without text playback");
    p.playText();
    double energy = 0;
    for (int i = 0; i < 14400; ++i) { const auto v = p.sample(); energy += v*v; }
    check(energy > 0.01 && p.cue().pack() == 0, "finite, audible text-only reading");
    for (int note=0; note<=127; ++note) for (unsigned vowel=0; vowel<=9; ++vowel)
        for (unsigned attack=0; attack<4; ++attack) {
            Cue original {note+0.25, 127, vowel, 127, attack, true};
            auto c = Cue::unpack(original.pack());
            check(c.note == original.note && c.vowel == vowel && c.attack == attack && c.onset && c.velocity==127 && c.accent==127,
                  "atomic frame encoding");
            auto f = Frame::from(c);
            check(f.carrier >= 98 && f.overtone >= 98 && f.carrier <= 3951 && f.overtone <= 3951 &&
                  f.level <= 0.7 && f.durationMs <= 35 && f.mix <= 0.45, "physical frame admission limits");
        }
    std::cout << "Voice/tactile routing and 5120 native frame combinations passed\n";
}
