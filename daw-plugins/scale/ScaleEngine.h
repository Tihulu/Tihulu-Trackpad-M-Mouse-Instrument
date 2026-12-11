// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include "ScaleCatalogue.h"
#include "ScalePanel.h"
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <iterator>
#include <optional>

namespace tihulu::scale {
struct Tuning {
    int preset = 0;
    int tonicClass = 0;
    bool locked = true;
    bool incoming = false;
};

// The keyboard mapping is the same as Scale Piano's tuning.js. Dense maps
// retain every degree, and finite references have no octave repetition.
inline std::optional<double> pitchForKey(Tuning tuning, int key) {
    if (key < 0 || key > 127) return {};
    if (tuning.incoming) return key;
    const auto& preset = presets[std::clamp(tuning.preset, 0, static_cast<int>(std::size(presets)) - 1)];
    const int root = 60 + std::clamp(tuning.tonicClass, 0, 11);
    const int interval = key - root;
    int degree = interval, octave = 0;
    if (preset.periodic) {
        const int period = preset.chromatic ? 12 : preset.count;
        const int slot = (interval % period + period) % period;
        degree = preset.chromatic ? preset.slots[static_cast<size_t>(slot)] : slot;
        octave = (interval - slot) / period;
    }
    if (degree >= 0 && degree < preset.count) {
        const double pitch = root + 12 * octave + preset.steps[degree];
        if (pitch >= 0 && pitch <= 127) return pitch;
    }
    return tuning.locked ? std::nullopt : std::optional<double>(key);
}

class Engine {
public:
    static constexpr int keyboardLane = 16; // The editor never releases a host MIDI voice.
    static constexpr int firstPadLane = 17;
    static constexpr int padCount = 5;
    static constexpr int laneCount = firstPadLane + padCount;
    static constexpr int maxVoices = 32;
    void prepare(double rate) {
        sampleRate = std::max(1000.0, rate);
        releaseFactor = std::exp(-1.0 / (sampleRate * 0.055));
        decayFactor = std::exp(-1.0 / (sampleRate * 3.6));
        attackStep = 1.0 / (sampleRate * 0.006);
        updatePanelCoefficients();
        reset();
    }
    void reset() {
        channels.fill(Channel{});
        voices.fill(Voice{});
        serial = 0;
        panelSustain = false;
    }
    void setPanel(PanelSettings value) {
        value.constrain();
        if (panel == value) return;
        panel = value;
        updatePanelCoefficients();
        for (auto& voice : voices) if (voice.active) {
            if (!panel.contains(voice.pitch)) { voice.down = false; voice.releasing = true; }
            tune(voice);
        }
    }
    void setPanelSustain(bool held) {
        if (panelSustain == held) return;
        panelSustain = held;
        if (!held) for (int lane = 0; lane < laneCount; ++lane) releaseTails(lane);
    }
    void noteOn(int lane, int key, int velocity, Tuning tuning) {
        if (velocity == 0) { noteOff(lane, key); return; }
        auto pitch = pitchForKey(tuning, key);
        if (!pitch) return;
        noteOnPitch(lane, key, velocity, *pitch, tuning.incoming);
    }
    // Pad keys identify voices within their own lane. The stored pitch already
    // contains each song note's cents and must bypass keyboard scale remapping.
    void noteOnPitch(int lane, int key, int velocity, double pitch, bool incoming = false) {
        if (!validLane(lane) || key < 0 || key > 127 || velocity < 0 || velocity > 127) return;
        if (velocity == 0) { noteOff(lane, key); return; }
        if (!std::isfinite(pitch) || pitch < 0 || pitch > 127 || !panel.contains(pitch)) return;
        auto it = std::find_if(voices.begin(), voices.end(), [](const Voice& v){ return !v.active; });
        if (it == voices.end()) {
            it = std::min_element(voices.begin(), voices.end(), [](const Voice& a, const Voice& b) {
                if (a.down != b.down) return !a.down;
                if (a.releasing != b.releasing) return a.releasing;
                return a.order < b.order;
            });
        }
        *it = Voice{};
        it->active = it->down = true;
        it->key = key;
        it->lane = lane;
        it->pitch = pitch;
        it->incoming = incoming;
        it->order = ++serial;
        it->level = velocity / 127.0;
        tune(*it);
    }
    void noteOff(int lane, int key) {
        if (!validLane(lane) || key < 0 || key > 127) return;
        Voice* held = nullptr;
        for (auto& voice : voices)
            if (voice.active && voice.down && voice.lane == lane && voice.key == key &&
                (!held || voice.order < held->order)) held = &voice;
        if (held) {
            held->down = false;
            held->releasing = !(channels[lane].sustain || panelSustain);
        }
    }
    void wheel(int lane, int value) {
        if (!validLane(lane)) return;
        channels[lane].wheel = value;
        retune(lane, true);
    }
    void controller(int lane, int cc, int value) {
        if (!validLane(lane)) return;
        auto& channel = channels[lane];
        switch (cc) {
        case 1:
            channel.modulation = value / 127.0;
            retune(lane);
            break;
        case 7: channel.volume = value / 127.0; break;
        case 11: channel.expression = value / 127.0; break;
        case 64:
            channel.sustain = value >= 64;
            if (!channel.sustain) releaseTails(lane);
            break;
        case 101: channel.rpnMSB = value; break;
        case 100: channel.rpnLSB = value; break;
        case 98: case 99: channel.rpnMSB = channel.rpnLSB = 127; break;
        case 6: case 38:
            if (channel.rpnMSB == 0 && channel.rpnLSB == 0) {
                if (cc == 6) channel.bendSemitones = std::min(value, 96);
                else channel.bendCents = std::min(value, 99);
                retune(lane, true);
            }
            break;
        case 120: silenceLane(lane); break;
        case 121:
            channel.sustain = false;
            channel.modulation = 0;
            channel.expression = 1;
            channel.wheel = 8192;
            channel.rpnMSB = channel.rpnLSB = 127;
            releaseTails(lane);
            retune(lane);
            break;
        case 123:
            for (auto& voice : voices) if (voice.active && voice.lane == lane) voice.down = false;
            if (!channel.sustain) releaseTails(lane);
            break;
        default: break;
        }
    }
    void silenceLane(int lane) {
        if (!validLane(lane)) return;
        for (auto& voice : voices) if (voice.lane == lane) voice.active = false;
    }
    std::array<std::uint32_t, 4> heldHostKeys() const {
        std::array<std::uint32_t, 4> bits{};
        for (const auto& voice : voices) if (voice.active && voice.down && voice.lane < keyboardLane)
            bits[static_cast<size_t>(voice.key / 32)] |= std::uint32_t{1} << (voice.key % 32);
        return bits;
    }
    int activeVoices() const {
        return static_cast<int>(std::count_if(voices.begin(), voices.end(), [](const Voice& v){ return v.active; }));
    }
    void render(float* left, float* right, int samples) {
        // Host provides an already cleared bus. One harmonic recurrence per
        // voice avoids transcendentals in the inner sample loop.
        for (auto& v : voices) {
            if (!v.active) continue;
            const auto& ch = channels[v.lane];
            const double gain = v.level * ch.expression * ch.volume *
                                (panel.cc[7] / 127.0) * (panel.cc[11] / 127.0) * 0.17;
            const double vibrato = 35.0 * std::clamp(ch.modulation + panel.cc[1] / 127.0, 0.0, 1.0)
                                 + 80.0 * panel.cc[77] / 127.0;
            const double pan = (panel.cc[10] - 64) / (panel.cc[10] < 64 ? 64.0 : 63.0);
            for (int i = 0; i < samples; ++i) {
                v.attack = std::min(1.0, v.attack + attackStep);
                v.envelope *= v.releasing ? releaseFactor : decayFactor;
                if (v.envelope < 0.00005) { v.active = false; break; }
                // Update a 5 Hz vibrato at control rate; oscillator phase stays continuous.
                if (vibrato > 0 && v.vibratoCountdown-- == 0) {
                    const double cents = vibrato * std::sin(v.vibratoPhase);
                    setStep(v, v.baseHz * std::exp2(cents / 1200.0));
                    constexpr int controlPeriod = 32;
                    v.vibratoPhase = std::fmod(v.vibratoPhase + twoPi * vibratoHz * controlPeriod / sampleRate, twoPi);
                    v.vibratoCountdown = controlPeriod - 1;
                }
                const double y = v.sinPhase;
                const double overtone = v.hasOvertone ? 0.36 * v.level * y * v.cosPhase : 0.0;
                double signal = y + overtone;
                if (filterActive) {
                    const double filtered = filterB0 * signal + v.filter1;
                    v.filter1 = filterB1 * signal - filterA1 * filtered + v.filter2;
                    v.filter2 = filterB0 * signal - filterA2 * filtered;
                    signal = filtered;
                } else { v.filter1 = v.filter2 = 0; }
                const float sample = static_cast<float>(signal * gain * v.attack * v.envelope);
                left[i] += sample * static_cast<float>(right && pan > 0 ? 1 - pan : 1);
                if (right) right[i] += sample * static_cast<float>(pan < 0 ? 1 + pan : 1);
                const double next = y * v.cosStep + v.cosPhase * v.sinStep;
                v.cosPhase = v.cosPhase * v.cosStep - y * v.sinStep;
                v.sinPhase = next;
            }
        }
    }

private:
    struct Channel {
        double volume = 1, expression = 1, modulation = 0;
        int wheel = 8192, bendSemitones = 2, bendCents = 0, rpnMSB = 127, rpnLSB = 127;
        bool sustain = false;
    };
    struct Voice {
        bool active = false, down = false, releasing = false, hasOvertone = false;
        bool incoming = false;
        int lane = 0, key = 0;
        std::uint64_t order = 0;
        double pitch = 0, hostBend = 0, level = 0, attack = 0, envelope = 1;
        double baseHz = 0, vibratoPhase = 0;
        int vibratoCountdown = 0;
        double sinPhase = 0, cosPhase = 1, sinStep = 0, cosStep = 1;
        double filter1 = 0, filter2 = 0;
    };
    std::array<Channel, laneCount> channels{};
    std::array<Voice, maxVoices> voices{};
    std::uint64_t serial = 0;
    double sampleRate = 44100, attackStep = 0, decayFactor = 1, releaseFactor = 1;
    static bool validLane(int lane) { return lane >= 0 && lane < laneCount; }
    PanelSettings panel;
    bool panelSustain = false, filterActive = false;
    double vibratoHz = 5, filterB0 = 1, filterB1 = 0, filterA1 = 0, filterA2 = 0;
    void updatePanelCoefficients() {
        attackStep = 1.0 / (sampleRate * std::max(0.0001, 0.006 * std::exp2((panel.cc[73] - 64) / 12.0)));
        decayFactor = std::exp(-1.0 / (sampleRate * 3.6 * std::exp2((panel.cc[75] - 64) / 24.0)));
        releaseFactor = std::exp(-1.0 / (sampleRate * 0.055 * std::exp2((panel.cc[72] - 64) / 12.0)));
        vibratoHz = 5.0 * std::exp2((panel.cc[76] - 64) / 32.0);
        filterActive = panel.cc[74] != 104 || panel.cc[71] != 0;
        const double cutoff = std::min(sampleRate * 0.45, 30 + 19970 * std::pow(panel.cc[74] / 127.0, 2.4));
        const double w = twoPi * cutoff / sampleRate, cosine = std::cos(w);
        const double alpha = std::sin(w) / (2 * (0.707 + 8.0 * panel.cc[71] / 127.0));
        filterB0 = (1 - cosine) / (2 * (1 + alpha));
        filterB1 = 2 * filterB0;
        filterA1 = -2 * cosine / (1 + alpha);
        filterA2 = (1 - alpha) / (1 + alpha);
    }
    void releaseTails(int lane) {
        if (channels[lane].sustain || panelSustain) return;
        for (auto& v : voices) if (!v.down && v.lane == lane) v.releasing = true;
    }
    void retune(int lane, bool bendOnly = false) {
        for (auto& v : voices) if (v.active && v.lane == lane) {
            // Pitch events for the next member must not reset a tail's vibrato clock.
            if (bendOnly && v.incoming && !v.down) continue;
            tune(v);
        }
    }
    void tune(Voice& v) {
        // Incoming MIDI can reuse a member channel immediately after Note Off.
        // Keep the old release or pedal tail at its final tuned pitch. The
        // panel bend remains global and catalogue voices still follow the wheel.
        if (v.down || !v.incoming) {
            const auto& ch = channels[v.lane];
            const double bend = (ch.wheel - 8192) / (ch.wheel >= 8192 ? 8191.0 : 8192.0);
            v.hostBend = bend * (ch.bendSemitones + ch.bendCents / 100.0);
        }
        const double note = v.pitch + v.hostBend + 2.0 * panel.bend();
        v.baseHz = 440.0 * std::exp2((note - 69.0) / 12.0);
        v.vibratoCountdown = 0;
        setStep(v, v.baseHz);
    }
    static constexpr double twoPi = 6.283185307179586;
    void setStep(Voice& v, double hz) {
        const double radians = twoPi * std::min(hz / sampleRate, 0.49);
        v.sinStep = std::sin(radians);
        v.cosStep = std::cos(radians);
        v.hasOvertone = hz < sampleRate * 0.24;
    }
};
}
