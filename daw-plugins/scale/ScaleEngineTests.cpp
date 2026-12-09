// SPDX-License-Identifier: AGPL-3.0-only
#include "ScaleEngine.h"
#include <cstdlib>
#include <iostream>
#include <limits>
#include <string_view>
#include <vector>

using namespace tihulu::scale;

static void check(bool result, const char* reason) {
    if (!result) { std::cerr << reason << '\n'; std::exit(1); }
}

static int presetIndex(std::string_view id) {
    for (int i = 0; i < static_cast<int>(std::size(presets)); ++i) if (id == presets[i].id) return i;
    std::exit(2);
}

static std::vector<float> render(Engine& engine, int count) {
    std::vector<float> out(static_cast<size_t>(count));
    engine.render(out.data(), nullptr, count);
    return out;
}

static double frequency(Engine& engine) {
    auto y = render(engine, 24000);
    // Interpolate zero crossings to check actual rendered pitch.
    double first = 0, last = 0;
    int count = 0;
    for (size_t i = 1500; i < y.size(); ++i) if (y[i - 1] < 0 && y[i] >= 0) {
        last = static_cast<double>(i) - y[i] / (y[i] - y[i - 1]);
        if (count++ == 0) first = last;
    }
    check(count > 2, "missing periodic output");
    return 48000.0 * (count - 1) / (last - first);
}

int main() {
    Tuning major;
    check(!pitchForKey(major, 61) && pitchForKey(major, 48) == 48.0, "C major keyboard lock");
    major.locked = false;
    check(pitchForKey(major, 61) == 61.0, "out-of-scale pass-through");
    Tuning hicaz {presetIndex("tr.hicaz-a"), 0, true, false};
    const auto tuned = pitchForKey(hicaz, 61);
    check(tuned && std::abs(*tuned - (60.0 + 5.0 * 12.0 / 53.0)) < 1e-10, "53-EDO fine pitch");
    check(std::abs(*pitchForKey(hicaz, 49) - (*tuned - 12)) < 1e-10, "negative octave wrapping");
    Tuning finite {presetIndex("tr.saba"), 0, true, false};
    check(!pitchForKey(finite, 59) && !pitchForKey(finite, 68) && pitchForKey(finite, 67),
          "documented finite span must never repeat");
    auto dense = std::find_if(std::begin(presets), std::end(presets), [](const Preset& p) {
        return p.periodic && p.count > 12;
    });
    check(dense != std::end(presets), "dense tuning fixture missing");
    Tuning denseTuning {static_cast<int>(dense - presets), 0, true, false};
    check(pitchForKey(denseTuning, 60 + dense->count) == 72 && pitchForKey(denseTuning, 61) == 60 + dense->steps[1],
          "dense tuning maps by consecutive scale degrees");
    Tuning incoming {0, 0, true, true};
    check(pitchForKey(incoming, 61) == 61, "already tuned MIDI must bypass catalogue and its lock");

    Engine engine;
    engine.prepare(48000);
    engine.noteOn(3, 61, 96, hicaz);
    check(std::abs(frequency(engine) - 440 * std::exp2((*tuned - 69.0) / 12.0)) < 0.01, "audible microtonal frequency");
    engine.reset();
    engine.noteOn(2, 69, 100, incoming);
    engine.wheel(1, 16383);
    check(std::abs(frequency(engine) - 440) < 0.01, "pitch bend leaked between channels");
    engine.wheel(2, 16383);
    check(std::abs(frequency(engine) - 440 * std::exp2(2.0/12)) < 0.01, "audible per-channel bend");
    engine.controller(2, 101, 0); engine.controller(2, 100, 0);
    engine.controller(2, 6, 12); engine.controller(2, 38, 50);
    check(std::abs(frequency(engine) - 440 * std::exp2(12.5/12)) < 0.01, "RPN pitch range ignored");
    auto straight = engine;
    engine.controller(2, 1, 127);
    auto modulated = render(engine, 12000);
    auto baseline = render(straight, 12000);
    double change = 0;
    for (size_t i = 0; i < baseline.size(); ++i) change += std::abs(modulated[i] - baseline[i]);
    check(change > 1.0, "Touch Bar CC1 modulation did not change the audible waveform");
    engine.controller(2, 1, 0);
    engine.controller(2, 11, 0);
    const auto muted = render(engine, 1024);
    check(std::all_of(muted.begin(), muted.end(), [](float x){return x == 0;}), "expression mute");
    engine.controller(2, 11, 127);
    engine.controller(2, 64, 127);
    engine.noteOff(2, 69);
    render(engine, 48000);
    check(engine.activeVoices() == 1, "sustained voice lost");
    engine.controller(2, 64, 0);
    render(engine, 48000);
    check(engine.activeVoices() == 0, "note release did not settle");
    engine.noteOn(0, 60, 100, incoming);
    engine.noteOn(Engine::keyboardLane, 62, 100, incoming);
    auto held = engine.heldHostKeys();
    check(held[1] == (std::uint32_t{1} << 28), "host key display must exclude editor notes");
    engine.silenceLane(Engine::keyboardLane);
    check(engine.activeVoices() == 1, "editor closed a DAW-owned note");
    for (int key = 0; key < 128; ++key) engine.noteOn(1, key, 127, incoming);
    check(engine.activeVoices() == Engine::maxVoices, "unbounded polyphony");
    engine.controller(1, 120, 0);
    check(engine.activeVoices() == 0, "all sound off silences its channel");
    engine.reset();
    check(engine.activeVoices() == 0, "Panic");

    const double songPitch = 58.0 - 5.66037735849056 / 100.0;
    engine.noteOnPitch(Engine::firstPadLane, 0, 96, songPitch);
    check(std::abs(frequency(engine) - 440 * std::exp2((songPitch - 69) / 12)) < 0.01,
          "song pad rounded its independent cents or remapped through the keyboard scale");
    engine.reset();
    engine.noteOn(0, 60, 100, incoming);
    engine.noteOn(Engine::keyboardLane, 62, 100, incoming);
    auto hostAndEditor = engine;
    Engine padA, padB;
    padA.prepare(48000); padB.prepare(48000);
    const double pitchA = 60.23125, pitchB = 59.84624877;
    engine.noteOnPitch(Engine::firstPadLane, 0, 96, pitchA);
    engine.noteOnPitch(Engine::firstPadLane + 1, 0, 96, pitchB);
    padA.noteOnPitch(Engine::firstPadLane, 0, 96, pitchA);
    padB.noteOnPitch(Engine::firstPadLane + 1, 0, 96, pitchB);
    auto together = render(engine, 4096), hostPart = render(hostAndEditor, 4096);
    auto partA = render(padA, 4096), partB = render(padB, 4096);
    for (size_t i = 0; i < together.size(); ++i)
        check(std::abs(together[i] - (hostPart[i] + partA[i] + partB[i])) < 1e-6,
              "overlapping chord owners did not retain both independently tuned pitches");
    check(engine.activeVoices() == 4, "pads collided with a host or editor key");
    const auto hostKeys = engine.heldHostKeys();
    check(hostKeys[0] == 0 && hostKeys[1] == (std::uint32_t{1} << 28) && hostKeys[2] == 0 && hostKeys[3] == 0,
          "pad voice IDs leaked into the host keyboard display");
    engine.silenceLane(Engine::firstPadLane);
    check(engine.activeVoices() == 3 && engine.heldHostKeys() == hostKeys,
          "retriggering one pad cut another pad or DAW key");
    engine.controller(Engine::firstPadLane + 1, 123, 0);
    render(engine, 48000);
    check(engine.activeVoices() == 2 && engine.heldHostKeys() == hostKeys,
          "releasing song pads cut a host or editor note");
    engine.silenceLane(Engine::keyboardLane);
    check(engine.activeVoices() == 1, "closing the editor cut a DAW-owned note after a song");
    engine.reset();
    for (const double invalid : {-0.01, 127.01, std::numeric_limits<double>::quiet_NaN(),
                                 std::numeric_limits<double>::infinity()})
        engine.noteOnPitch(Engine::firstPadLane, 0, 96, invalid);
    engine.noteOnPitch(-1, 0, 96, 60);
    engine.noteOnPitch(Engine::laneCount, 0, 96, 60);
    engine.noteOnPitch(Engine::firstPadLane, 128, 96, 60);
    engine.noteOnPitch(Engine::firstPadLane, 0, 128, 60);
    check(engine.activeVoices() == 0, "invalid song pitch, voice or lane was admitted");
    engine.noteOnPitch(Engine::firstPadLane + Engine::padCount - 1, 0, 96, 0);
    engine.noteOnPitch(Engine::firstPadLane + Engine::padCount - 1, 1, 96, 127);
    check(engine.activeVoices() == 2, "valid boundary pitches or the fifth pad lane were rejected");
    engine.noteOnPitch(Engine::firstPadLane + Engine::padCount - 1, 0, 0, 0);
    engine.noteOff(Engine::firstPadLane + Engine::padCount - 1, 1);
    render(engine, 48000);
    check(engine.activeVoices() == 0, "zero velocity or explicit pad note-off retained a sounding voice");
    std::cout << "Scale Piano tuning, polyphony, pedal, channel ownership, exact song-pad pitches and rendered frequencies pass\n";
}
