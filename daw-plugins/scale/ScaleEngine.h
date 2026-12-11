// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include "ScaleCatalogue.h"
#include "ScaleSoundCatalogue.h"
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

// These views reference immutable PCM decoded by the host before rendering.
// A missing recorded bank is silent; it never substitutes a modeled sound.
struct SampleView {
    const float* data = nullptr;
    int length = 0;
    double sampleRate = 0, midi = 0;
    int bank = -1;
};
using SampleSet = std::array<SampleView, soundSampleCount>;

class Engine {
public:
    static constexpr int keyboardLane = 16; // Editor notes never release host MIDI voices.
    static constexpr int maxVoices = 32;
    void prepare(double rate);
    void setSamples(const SampleSet* value);
    void setSound(int index);
    int currentSound() const;
    static double maximumReleaseSeconds();
    void reset();
    void setPanel(PanelSettings value);
    void setPanelSustain(bool held);
    void noteOn(int lane, int key, int velocity, Tuning tuning);
    void noteOff(int lane, int key);
    void wheel(int lane, int value);
    void controller(int lane, int cc, int value);
    void silenceLane(int lane);
    std::array<std::uint32_t, 4> heldHostKeys() const;
    int activeVoices() const;
    void render(float* left, float* right, int count);

private:
    static constexpr double twoPi = 6.283185307179586;
    static constexpr int controlPeriod = 64;
    struct Channel {
        double volume = 1, expression = 1, modulation = 0;
        int wheel = 8192, bendSemitones = 2, bendCents = 0, rpnMSB = 127, rpnLSB = 127;
        bool sustain = false;
    };
    struct Oscillator {
        double sine = 0, cosine = 1, sinStep = 0, cosStep = 1;
        bool audible = false;
        double next() {
            if (!audible) return 0;
            const double result = sine;
            sine = sine * cosStep + cosine * sinStep;
            cosine = cosine * cosStep - result * sinStep;
            return result;
        }
    };
    struct Voice {
        bool active = false, down = false, releasing = false, filterActive = true;
        bool incoming = false;
        int lane = 0, key = 0, sound = 0;
        std::uint64_t order = 0;
        double pitch = 0, hostBend = 0, strength = 0, gain = 0, normalisation = 1;
        double envelope = 0, natural = 1, naturalStep = 1, sustain = 1;
        double attackStep = 1, decayStep = 1, releaseStep = 1;
        int attackLeft = 0, decayLeft = 0, releaseLeft = 0;
        double brightness = 0, brightnessStep = 1, transient = 1, transientStep = 1;
        double baseHz = 0, vibratoPhase = 0;
        int controlCountdown = 0;
        std::array<Oscillator, maxSoundPartials> oscillators{}, paired{};
        const SampleView* sample = nullptr;
        double samplePosition = 0, sampleStep = 1;
        std::uint32_t noiseState = 1;
        double noiseLow = 0, noiseHigh = 0, noiseLowCoefficient = 0, noiseHighCoefficient = 0;
        double filter1 = 0, filter2 = 0, filterB0 = 1, filterB1 = 0, filterA1 = 0, filterA2 = 0;
    };
    std::array<Channel, 17> channels{};
    std::array<Voice, maxVoices> voices{};
    const SampleSet* samples = nullptr;
    std::uint64_t serial = 0;
    double sampleRate = 44100, vibratoHz = 5, brightnessScale = 1, resonance = 0.6;
    int sound = 0;
    PanelSettings panel;
    bool panelSustain = false;
    static bool validLane(int lane);
    double envelopeFactor(int cc) const;
    void initialiseEnvelope(Voice& voice);
    void beginRelease(Voice& voice);
    void updatePanelCoefficients();
    void updateFilter(Voice& voice);
    void releaseTails(int lane);
    void retune(int lane, bool bendOnly = false);
    void tune(Voice& voice);
    void setStep(Voice& voice, double hz);
};
}
