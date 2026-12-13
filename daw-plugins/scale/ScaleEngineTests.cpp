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
    const Tuning ney {presetIndex("tr.furkans-ney"), 9, true, false};
    constexpr int neyKeys[] {69,71,72,73,74,75,76,79,81};
    constexpr int neySteps[] {0,9,13,17,22,26,31,44,53};
    for (size_t i = 0; i < std::size(neyKeys); ++i) {
        const auto pitch = pitchForKey(ney, neyKeys[i]);
        check(pitch && std::abs(*pitch - (69.0 + neySteps[i] * 12.0 / 53)) < 1e-10,
              "Furkan's Ney 53-EDO pitches from A4 through A5");
    }
    for (int key : {70,77,78,80}) check(!pitchForKey(ney, key), "Furkan's Ney keyboard lock");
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
    // G Nihavend in 53-EDO. Slide A to Bb, then reuse the channel at C
    // because the new pitch exceeds the original key's +/-2 semitone range.
    const auto wheelFor = [](double semitones) {
        return static_cast<int>(std::lround(8192 + semitones * 0.5 * (semitones < 0 ? 8192 : 8191)));
    };
    const double aPitch = 67 + 9 * 12.0 / 53, bbPitch = 67 + 13 * 12.0 / 53, cPitch = 67 + 22 * 12.0 / 53;
    for (bool pedal : {false, true}) {
        engine.reset();
        if (pedal) engine.controller(4, 64, 127);
        engine.wheel(4, wheelFor(aPitch - 69));
        engine.noteOn(4, 69, 96, incoming);
        render(engine, 2400);
        engine.wheel(4, wheelFor(bbPitch - 69));
        render(engine, 2400);
        engine.noteOff(4, 69);
        auto tail = engine;
        auto vibrato = tail;
        vibrato.controller(4, 1, 44);
        render(vibrato, 287);
        auto uninterrupted = vibrato;
        vibrato.controller(4, 101, 0); vibrato.controller(4, 100, 0); vibrato.controller(4, 6, 12);
        vibrato.wheel(4, 8192);
        check(render(vibrato, 1024) == render(uninterrupted, 1024), "incoming bend reset a tail's vibrato clock");
        engine.wheel(4, wheelFor(cPitch - 72));
        auto probe = engine;
        check(std::abs(frequency(probe) - 440 * std::exp2((bbPitch - 69) / 12)) < 0.01,
              "incoming channel reuse bent the old Bb tail back toward A");
        Engine next;
        next.prepare(48000);
        next.wheel(4, wheelFor(cPitch - 72));
        for (auto* voice : {&engine, &next}) voice->noteOn(4, 72, 96, incoming);
        const auto mix = render(engine, 4096), oldPart = render(tail, 4096), newPart = render(next, 4096);
        for (size_t i = 0; i < mix.size(); ++i)
            check(std::abs(mix[i] - oldPart[i] - newPart[i]) < 1e-6, "independent incoming bends lost at handoff");
        if (pedal) {
            engine.noteOff(4, 72);
            engine.controller(4, 101, 0); engine.controller(4, 100, 0); engine.controller(4, 6, 12);
            engine.wheel(4, 8192);
            PanelSettings shifted;
            shifted.pitch = -4096;
            engine.setPanel(shifted);
            tail.setPanel(shifted);
            next.controller(4, 64, 127); next.noteOff(4, 72); next.setPanel(shifted);
            const auto heldMix = render(engine, 4096), heldBb = render(tail, 4096), heldC = render(next, 4096);
            for (size_t i = 0; i < heldMix.size(); ++i)
                check(std::abs(heldMix[i] - heldBb[i] - heldC[i]) < 1e-6, "pedal tails lost their separate host tunings");
            engine.controller(4, 64, 0);
            render(engine, 48000);
            check(engine.activeVoices() == 0, "incoming channel reuse left a sustained voice");
            engine.setPanel(PanelSettings{});
        }
    }
    engine.reset();
    engine.noteOn(4, 69, 96, major);
    render(engine, 2400);
    engine.noteOff(4, 69);
    engine.wheel(4, 16383);
    check(std::abs(frequency(engine) - 440 * std::exp2(2.0 / 12)) < 0.01,
          "catalogue mode lost channel-wide bend after Note Off");
    engine.reset();
    // Both contextual thirds and both sevenths occur in the linked Ayriliq
    // score. They must be distinct sounding pitches, not generic Buselik or 12-TET.
    const Tuning ayriliq {presetIndex("az.ayriliq-symbtr53"), 9, true, false};
    const Tuning buselik {presetIndex("tr.buselik"), 9, true, false};
    const std::array<int, 9> ayriliqKeys {57,59,60,61,62,64,65,67,68};
    const std::array<int, 9> ayriliqCommas {0,9,13,17,22,31,35,44,48};
    for (size_t i = 0; i < ayriliqKeys.size(); ++i) {
        const double expected = 57 + 12.0 * ayriliqCommas[i] / 53;
        const auto pitch = pitchForKey(ayriliq, ayriliqKeys[i]);
        check(pitch && std::abs(*pitch - expected) < 1e-10, "Ayriliq score collection lost a contextual pitch");
        engine.reset(); engine.noteOn(0, ayriliqKeys[i], 96, ayriliq);
        check(std::abs(frequency(engine) - 440 * std::exp2((expected - 69) / 12)) < .01,
              "Ayriliq rendered keyboard lost the source's per-note cents");
    }
    check(!pitchForKey(buselik, 61) && !pitchForKey(buselik, 68),
          "Song-specific accidentals changed the generic Buselik reference");
    engine.reset();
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
    PanelSettings songPanel;
    songPanel.pitch = 4096;
    engine.setPanel(songPanel);
    engine.noteOnPitch(Engine::firstPadLane, 0, 96, pitchA);
    check(std::abs(frequency(engine) - 440 * std::exp2((pitchA + 2.0 * 4096 / 8191.0 - 69) / 12)) < 0.02,
          "song pad lost its exact cents when the MIDI panel bent it");
    engine.setPanelSustain(true);
    engine.noteOff(Engine::firstPadLane, 0);
    render(engine, 48000);
    check(engine.activeVoices() == 1, "panel sustain did not hold an exact-pitch song pad");
    engine.setPanelSustain(false);
    render(engine, 48000);
    check(engine.activeVoices() == 0, "panel sustain release did not retire a song-pad lane");
    songPanel.low = 70; songPanel.high = 80; engine.setPanel(songPanel);
    engine.noteOnPitch(Engine::firstPadLane, 0, 96, pitchA);
    check(engine.activeVoices() == 0, "song pad bypassed the panel's sounding-note bounds");
    engine.setPanel(PanelSettings{});
    std::cout << "Scale Piano tuning, polyphony, pedal, channel ownership, exact song-pad pitches and rendered frequencies pass\n";
    // A global panel bend is a separate layer over every host channel's tuning.
    PanelSettings panel;
    panel.pitch = 4096;
    engine.prepare(48000); engine.setPanel(panel);
    engine.noteOn(3,61,100,hicaz);
    engine.wheel(3,10240);
    const auto hostOffset = (10240 - 8192) / 8191.0 * 2.0;
    check(std::abs(frequency(engine) - 440 * std::exp2((*tuned + hostOffset + 2.0 * 4096 / 8191.0 - 69) / 12.0)) < 0.02,
          "panel bend must layer over microtonal pitch and host bend");
    panel.pitch = 0; engine.setPanel(panel);
    check(std::abs(frequency(engine) - 440 * std::exp2((*tuned + hostOffset - 69) / 12.0)) < 0.02,
          "spring return must preserve host microtonal bend");
    panel.pitch = -8192; engine.setPanel(panel);
    check(std::abs(frequency(engine) - 440 * std::exp2((*tuned + hostOffset - 2 - 69) / 12.0)) < 0.02,
          "full negative panel bend must retain all host tuning");
    engine.reset(); panel = PanelSettings{}; engine.setPanel(panel);

    // Independent pedal owners combine with OR. Releasing either cannot cut
    // the other owner's tail, and both released must retire the note.
    engine.noteOn(0,69,100,incoming); engine.controller(0,64,127); engine.setPanelSustain(true);
    engine.noteOff(0,69); engine.setPanelSustain(false); render(engine,48000);
    check(engine.activeVoices()==1,"panel pedal release stole host pedal");
    engine.controller(0,64,0); render(engine,48000);
    check(engine.activeVoices()==0,"combined pedal ownership did not release");
    engine.noteOn(0,69,100,incoming); engine.setPanelSustain(true); engine.controller(0,64,127);
    engine.noteOff(0,69); engine.controller(0,64,0); render(engine,48000);
    check(engine.activeVoices()==1,"host pedal release stole panel pedal");
    engine.controller(0,121,0); render(engine,4800);
    check(engine.activeVoices()==1,"host reset controllers stole panel sustain");
    engine.setPanelSustain(false); render(engine,48000);
    check(engine.activeVoices()==0,"panel pedal left a stuck tail");

    // Bounds apply to the sounding fractional pitch. Changing them releases
    // existing out-of-range voices even when either pedal is held.
    panel.low=61;panel.high=61;engine.setPanel(panel);
    engine.noteOn(0,61,100,hicaz);check(engine.activeVoices()==0,"fractional pitch was rounded into range");
    panel.high=62;engine.setPanel(panel);
    engine.noteOn(0,61,100,hicaz);check(engine.activeVoices()==1,"bounded microtonal note was lost");
    engine.controller(0,64,127);engine.setPanelSustain(true);
    panel.low=70;panel.high=80;engine.setPanel(panel);render(engine,48000);
    check(engine.activeVoices()==0,"range edit left an out-of-range sustained voice");
    engine.noteOff(0,61);engine.noteOn(0,60,100,incoming);
    check(engine.activeVoices()==0,"new out-of-range note was admitted");
    panel.low=80;panel.high=70;engine.setPanel(panel);engine.noteOn(0,75,100,incoming);
    check(engine.activeVoices()==0,"crossed host-automated bounds widened the range");

    // Every native knob has an audible implementation. Vibrato rate needs a
    // nonzero depth; release is measured after note-off and pan in stereo.
    const std::array<int,11> audible {1,7,11,10,74,71,73,75,72,76,77};
    for (const int cc : audible) {
        Engine dry,wet,restored;dry.prepare(48000);wet.prepare(48000);restored.prepare(48000);
        PanelSettings neutral,changed;
        if(cc==76) neutral.cc[77]=changed.cc[77]=75;
        changed=neutral;changed.cc[static_cast<size_t>(cc)]=cc==7||cc==11?35:cc==74?25:127;
        dry.setPanel(neutral);wet.setPanel(changed);
        restored.setPanel(changed);restored.setPanel(neutral);
        for(auto* voice : {&dry,&wet,&restored}) voice->noteOn(0,69,100,incoming);
        if(cc==72) {
            for(auto* voice : {&dry,&wet,&restored}) {render(*voice,2000);voice->noteOff(0,69);}
        }
        std::vector<float> a(12000),ar(12000),b(12000),br(12000),c(12000),cr(12000);
        dry.render(a.data(),ar.data(),12000);wet.render(b.data(),br.data(),12000);restored.render(c.data(),cr.data(),12000);
        double difference=0;
        for(size_t i=0;i<a.size();++i) difference+=std::abs(a[i]-b[i])+std::abs(ar[i]-br[i]);
        check(difference>0.001,"native panel knob did not change audible output");
        check(a==c && ar==cr,"individual native panel default did not restore dry waveform");
    }
    Engine monoCenter,monoRight;
    monoCenter.prepare(48000);monoRight.prepare(48000);
    panel=PanelSettings{};panel.cc[10]=127;monoRight.setPanel(panel);
    monoCenter.noteOn(0,69,100,incoming);monoRight.noteOn(0,69,100,incoming);
    check(render(monoCenter,4800)==render(monoRight,4800),"pan must not mute a mono host bus");

    for(const double rate : {1000.0,8000.0,48000.0,192000.0}) {
        Engine extreme;extreme.prepare(rate);
        panel=PanelSettings{};panel.cc[74]=1;panel.cc[71]=127;extreme.setPanel(panel);
        for(int note=95;note<127;++note)extreme.noteOn(0,note,127,incoming);
        const auto result=render(extreme,4800);
        check(std::all_of(result.begin(),result.end(),[](float sample){return std::isfinite(sample)&&std::abs(sample)<1000;}),
              "filter coefficients produced an unstable voice");
    }
    Engine longRelease;longRelease.prepare(48000);panel=PanelSettings{};panel.cc[72]=127;longRelease.setPanel(panel);
    longRelease.noteOn(0,69,100,incoming);render(longRelease,1000);longRelease.noteOff(0,69);render(longRelease,48000);
    check(longRelease.activeVoices()==1,"long release was truncated at the legacy tail");
    render(longRelease,21*48000);check(longRelease.activeVoices()==0,"maximum release did not retire within advertised tail");
    std::cout << "Scale Piano tuning, all 12 panel controls, layered microtones, pedal ownership, note bounds, mono/stereo and release tails pass\n";
}
