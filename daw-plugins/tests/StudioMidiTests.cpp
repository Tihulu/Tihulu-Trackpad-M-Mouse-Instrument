// SPDX-License-Identifier: AGPL-3.0-only
#include "../studios/StudioMidi.h"
#include <iostream>
#include <stdexcept>
#include <vector>

void checkStudioMidi()
{
    using Bytes = std::vector<juce::uint8>;
    using Events = std::vector<Bytes>;
    StudioMidi midi;
    midi.reset();
    const auto send = [&](const Bytes& msg) { return midi.submit(msg.data(), static_cast<int>(msg.size())); };
    const auto process = [&](bool test = false, bool bypass = false, const Bytes& host = {}) {
        juce::MidiBuffer io;
        if (!host.empty()) io.addEvent(host.data(), static_cast<int>(host.size()), 37);
        midi.process(io, 64, test, bypass);
        Events output;
        for (const auto event : io) output.emplace_back(event.data, event.data + event.numBytes);
        return output;
    };
    const auto check = [](bool condition, const char* reason) { if (!condition) throw std::runtime_error(reason); };
    check(process(true) == Events{{0x90, 60, 96}}, "First test press before the first render block was dropped");
    check(process(false) == Events{{0x80, 60, 0}}, "Initial test press did not release");
    check(process().empty(), "Idle processor sent unsolicited MIDI");
    check(!midi.submit(nullptr, 0) && !send({0xf0, 2, 3}) && !send({0x91, 4})
          && !send({0xb0, 128, 3}) && !send({0xc0, 2, 3}), "Invalid MIDI message accepted");
    const Events chord {{0xc3, 12}, {0xb3, 101, 0}, {0xb3, 100, 0}, {0xb3, 6, 2},
                        {0xe3, 21, 72}, {0x93, 60, 93}, {0xe4, 90, 68}, {0x94, 65, 90}};
    for (const auto& event : chord) check(send(event), "Tuned chord enqueue failed");
    check(process() == chord, "Microtonal chord lost RPN, bend, member channel or order");
    send({0xb3, 64, 127});
    process();
    send({0x92, 71, 100});
    midi.invalidate();
    check(process() == Events{{0x83, 60, 0}, {0xb3, 64, 0}, {0xe3, 0, 64}, {0x84, 65, 0}, {0xe4, 0, 64}},
          "Panic lost a held note, pedal or bend, or replayed a queued note");
    check(process().empty(), "Panic repeated previous cleanup");
    check(process(true) == Events{{0x90, 60, 96}}, "Test note did not start");
    send({0x90, 60, 117});
    check(process(true).empty(), "Simultaneous editor and test note retriggered");
    check(process(false).empty(), "Test note cut off editor's held middle C");
    send({0x80, 60, 0});
    check(process() == Events{{0x80, 60, 0}}, "Shared note owner did not release");

    check(process(false, false, {0xe3, 12, 70}) == Events{{0xe3, 12, 70}}, "Upstream bend changed");
    send({0xe3, 40, 78});
    send({0x93, 70, 81});
    process();
    check(process(false, true) == Events{{0x83, 70, 0}, {0xe3, 12, 70}}, "Bypass did not restore upstream bend");
    send({0x93, 50, 88});
    check(process(false, false).empty(), "A bypassed attack replayed on enabling");

    process(false, false, {0x90, 64, 111});
    send({0x90, 64, 83});
    send({0x80, 64, 0});
    check(process().empty(), "Editor cut off the host's note at the same pitch");
    send({0x92, 42, 100});
    process();
    for (int i = 0; i < 4096; ++i) check(send({0xb7, 74, 85}), "Ring filled early");
    check(!send({0x82, 42, 0}), "Ring overrun not reported");
    check(process() == Events{{0x82, 42, 0}}, "Overrun left a note held or replayed stale controls");
    send({0xd4, 91});
    check(process() == Events{{0xd4, 91}}, "Two-byte channel pressure lost after recovery");
    std::cout << "PASS studio MIDI queue: input validation, MPE, ordering, owner cleanup, bypass and overflow recovery\n";
}
