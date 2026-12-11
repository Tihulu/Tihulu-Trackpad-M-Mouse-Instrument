// SPDX-License-Identifier: AGPL-3.0-only
#include "ScaleEngine.h"

namespace tihulu::scale {
void Engine::prepare(double rate) {
    sampleRate = std::clamp(std::isfinite(rate) ? rate : 44100.0, 1000.0, 384000.0);
    updatePanelCoefficients();
    reset();
}

void Engine::setSamples(const SampleSet* value) { samples = value; }

void Engine::setSound(int index) { sound = std::clamp(index, 0, soundCount - 1); }

int Engine::currentSound() const { return sound; }

double Engine::maximumReleaseSeconds() {
    double longest = 0.19;
    for (const auto& preset : sounds) longest = std::max(longest, preset.adsr[3]);
    return longest * std::exp2(6.0 * 63.0 / 127.0) + 0.01;
}

void Engine::reset() {
    channels.fill(Channel{});
    voices.fill(Voice{});
    serial = 0;
    panelSustain = false;
}

void Engine::setPanel(PanelSettings value) {
    value.constrain();
    if (panel == value) return;
    panel = value;
    updatePanelCoefficients();
    for (auto& voice : voices) if (voice.active) {
        if (!panel.contains(voice.pitch)) { voice.down = false; beginRelease(voice); }
        tune(voice);
    }
}

void Engine::setPanelSustain(bool held) {
    if (panelSustain == held) return;
    panelSustain = held;
    if (!held) for (int lane = 0; lane <= keyboardLane; ++lane) releaseTails(lane);
}

void Engine::noteOn(int lane, int key, int velocity, Tuning tuning) {
    if (!validLane(lane) || key < 0 || key > 127) return;
    velocity = std::clamp(velocity, 0, 127);
    if (velocity == 0) { noteOff(lane, key); return; }
    const auto pitch = pitchForKey(tuning, key);
    if (!pitch || !panel.contains(*pitch)) return;
    const auto& preset = sounds[sound];
    const SampleView* sample = nullptr;
    if (preset.kind == SoundKind::sample) {
        if (!samples) return;
        for (std::size_t i = 0; i < soundSampleCount; ++i)
            if (soundSampleReferences[i].bank == preset.sampleBank && !(*samples)[i].data) return;
        for (const auto& item : *samples) {
            if (item.bank != preset.sampleBank || !item.data || item.length < 2) continue;
            if (!sample || std::abs(*pitch - item.midi) < std::abs(*pitch - sample->midi)) sample = &item;
        }
        if (!sample) return;
    }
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
    it->pitch = *pitch;
    it->incoming = tuning.incoming;
    it->order = ++serial;
    it->sound = sound; // Held voices retain their recipe across host program changes.
    it->sample = sample;
    it->strength = velocity / 127.0;
    it->gain = (sample ? 0.82 : 0.29) * std::pow(it->strength, 0.72) * preset.gain;
    it->noiseState = static_cast<std::uint32_t>((key + 1) * 48271 + (lane + 1) * 12345);
    initialiseEnvelope(*it);
    tune(*it);
}

void Engine::noteOff(int lane, int key) {
    if (!validLane(lane)) return;
    Voice* held = nullptr;
    for (auto& voice : voices)
        if (voice.active && voice.down && voice.lane == lane && voice.key == key &&
            (!held || voice.order < held->order)) held = &voice;
    if (held) {
        held->down = false;
        if (!(channels[lane].sustain || panelSustain)) beginRelease(*held);
    }
}

void Engine::wheel(int lane, int value) {
    if (!validLane(lane)) return;
    channels[lane].wheel = std::clamp(value, 0, 16383);
    retune(lane, true);
}

void Engine::controller(int lane, int cc, int value) {
    if (!validLane(lane)) return;
    value = std::clamp(value, 0, 127);
    auto& channel = channels[lane];
    switch (cc) {
    case 1: channel.modulation = value / 127.0; retune(lane); break;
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

void Engine::silenceLane(int lane) {
    for (auto& voice : voices) if (voice.lane == lane) voice.active = false;
}

std::array<std::uint32_t, 4> Engine::heldHostKeys() const {
    std::array<std::uint32_t, 4> bits{};
    for (const auto& voice : voices) if (voice.active && voice.down && voice.lane != keyboardLane)
        bits[static_cast<std::size_t>(voice.key / 32)] |= std::uint32_t{1} << (voice.key % 32);
    return bits;
}

int Engine::activeVoices() const {
    return static_cast<int>(std::count_if(voices.begin(), voices.end(), [](const Voice& v){ return v.active; }));
}

void Engine::render(float* left, float* right, int count) {
    // Fixed voice/partial bounds; no buffers, catalog parsing, sample decoding,
    // locks or allocations occur here. Oscillators rotate by recurrence.
    if (!left || count <= 0) return;
    for (auto& v : voices) {
        if (!v.active) continue;
        const auto& preset = sounds[v.sound];
        const auto& channel = channels[v.lane];
        const double level = v.gain * channel.expression * channel.volume *
                             (panel.cc[7] / 127.0) * (panel.cc[11] / 127.0);
        const double vibrato = 35.0 * std::clamp(channel.modulation + panel.cc[1] / 127.0, 0.0, 1.0)
                             + 80.0 * panel.cc[77] / 127.0;
        const double pan = (panel.cc[10] - 64) / (panel.cc[10] < 64 ? 64.0 : 63.0);
        for (int frame = 0; frame < count; ++frame) {
            if (v.releasing) {
                v.envelope *= v.releaseStep;
                if (--v.releaseLeft <= 0) { v.active = false; break; }
            } else if (v.attackLeft > 0) {
                v.envelope = std::min(1.0, v.envelope + v.attackStep);
                --v.attackLeft;
            } else {
                if (v.decayLeft > 0) {
                    v.envelope *= v.decayStep;
                    if (--v.decayLeft == 0) v.envelope = v.sustain;
                }
                v.natural *= v.naturalStep;
                if (v.envelope * v.natural < 0.000001) { v.active = false; break; }
            }
            if (v.controlCountdown-- <= 0) {
                if (vibrato > 0) {
                    setStep(v, v.baseHz * std::exp2(vibrato * std::sin(v.vibratoPhase) / 1200.0));
                    v.vibratoPhase = std::fmod(v.vibratoPhase + twoPi * vibratoHz * controlPeriod / sampleRate, twoPi);
                }
                updateFilter(v);
                v.controlCountdown = controlPeriod - 1;
            }
            double signal = 0;
            if (v.sample) {
                const int index = static_cast<int>(v.samplePosition);
                if (index >= v.sample->length - 1) { v.active = false; break; }
                const double fraction = v.samplePosition - index;
                signal = v.sample->data[index] + fraction * (v.sample->data[index + 1] - v.sample->data[index]);
                v.samplePosition += v.sampleStep;
            } else {
                for (int partial = 0; partial < preset.partialCount; ++partial) {
                    auto& first = v.oscillators[static_cast<std::size_t>(partial)];
                    double component = first.next();
                    if (preset.pair > 0)
                        component = component * 0.68 + v.paired[static_cast<std::size_t>(partial)].next() * 0.32;
                    signal += component * preset.partials[static_cast<std::size_t>(partial)];
                }
                signal *= v.normalisation;
                if (preset.noise > 0 || preset.air > 0) {
                    v.noiseState ^= v.noiseState << 13;
                    v.noiseState ^= v.noiseState >> 17;
                    v.noiseState ^= v.noiseState << 5;
                    const double white = static_cast<double>(v.noiseState) / 2147483648.0 - 1.0;
                    v.noiseHigh = white + v.noiseHighCoefficient * (v.noiseHigh - white);
                    v.noiseLow = white + v.noiseLowCoefficient * (v.noiseLow - white);
                    signal += (v.noiseHigh - v.noiseLow) * (preset.air + preset.noise * v.transient);
                    v.transient *= v.transientStep;
                }
            }
            if (v.filterActive) {
                const double filtered = v.filterB0 * signal + v.filter1;
                v.filter1 = v.filterB1 * signal - v.filterA1 * filtered + v.filter2;
                v.filter2 = v.filterB0 * signal - v.filterA2 * filtered;
                signal = filtered;
            } else { v.filter1 = v.filter2 = 0; }
            const float value = static_cast<float>(signal * level * v.envelope * v.natural);
            left[frame] += value * static_cast<float>(right && pan > 0 ? 1 - pan : 1);
            if (right) right[frame] += value * static_cast<float>(pan < 0 ? 1 + pan : 1);
            v.brightness *= v.brightnessStep;
        }
    }
}

bool Engine::validLane(int lane) { return lane >= 0 && lane <= keyboardLane; }

double Engine::envelopeFactor(int cc) const { return std::exp2(6.0 * (panel.cc[static_cast<std::size_t>(cc)] - 64) / 127.0); }

void Engine::initialiseEnvelope(Voice& voice) {
    const auto& preset = sounds[voice.sound];
    const double attack = voice.sample ? 0.004 : preset.adsr[0] * envelopeFactor(73);
    voice.attackLeft = std::max(1, static_cast<int>(std::ceil(attack * sampleRate)));
    voice.attackStep = 1.0 / voice.attackLeft;
    voice.sustain = voice.sample ? 1.0 : std::max(0.00001, preset.adsr[2]);
    voice.decayLeft = voice.sample ? 0 : std::max(1, static_cast<int>(std::ceil(preset.adsr[1] * envelopeFactor(75) * sampleRate)));
    voice.decayStep = voice.decayLeft > 0 ? std::pow(voice.sustain, 1.0 / voice.decayLeft) : 1.0;
    voice.naturalStep = preset.naturalDecay > 0 ? std::exp(-1.0 / (sampleRate * preset.naturalDecay)) : 1.0;
    voice.brightness = preset.brightnessDecay > 0 ? 1.0 : 0.0;
    voice.brightnessStep = preset.brightnessDecay > 0 ? std::exp(-1.0 / (sampleRate * preset.brightnessDecay)) : 1.0;
    voice.transientStep = std::exp(std::log(0.00001) / (0.045 * sampleRate));
    double total = 0;
    for (int i = 0; i < preset.partialCount; ++i) total += std::abs(preset.partials[static_cast<std::size_t>(i)]);
    voice.normalisation = total > 0 ? 1.0 / total : 1.0;
}

void Engine::beginRelease(Voice& voice) {
    if (voice.releasing) return;
    voice.releasing = true;
    const double seconds = voice.sample ? 0.19 : sounds[voice.sound].adsr[3] * envelopeFactor(72);
    voice.releaseLeft = std::max(1, static_cast<int>(std::ceil(seconds * sampleRate)));
    voice.releaseStep = std::exp(std::log(0.00001) / voice.releaseLeft);
}

void Engine::updatePanelCoefficients() {
    vibratoHz = 5.0 * std::exp2((panel.cc[76] - 64) / 32.0);
    brightnessScale = std::exp2(5.0 * (panel.cc[74] - 104) / 127.0);
    resonance = 0.6 + 12.0 * panel.cc[71] / 127.0;
}

void Engine::updateFilter(Voice& voice) {
    const auto& preset = sounds[voice.sound];
    voice.filterActive = !voice.sample || panel.cc[74] != 104 || panel.cc[71] != 0;
    if (!voice.filterActive) return;
    const double base = voice.sample ? 20000.0 : std::max(2 * voice.baseHz, preset.cutoff * (0.55 + 0.45 * voice.strength));
    const double cutoff = std::clamp(base * brightnessScale * (1 + 1.5 * voice.brightness), 10.0, sampleRate * 0.45);
    const double angle = twoPi * cutoff / sampleRate, cosine = std::cos(angle);
    const double alpha = std::sin(angle) / (2 * resonance);
    voice.filterB0 = (1 - cosine) / (2 * (1 + alpha));
    voice.filterB1 = 2 * voice.filterB0;
    voice.filterA1 = -2 * cosine / (1 + alpha);
    voice.filterA2 = (1 - alpha) / (1 + alpha);
}

void Engine::releaseTails(int lane) {
    if (channels[lane].sustain || panelSustain) return;
    for (auto& voice : voices) if (voice.active && !voice.down && voice.lane == lane) beginRelease(voice);
}

void Engine::retune(int lane, bool bendOnly) {
    for (auto& voice : voices) if (voice.active && voice.lane == lane) {
        // Pitch events for the next member must not reset a tail's vibrato or filter clock.
        if (bendOnly && voice.incoming && !voice.down) continue;
        tune(voice);
    }
}

void Engine::tune(Voice& voice) {
    // Incoming MIDI can reuse a member channel immediately after Note Off.
    // Keep the old release or pedal tail at its final tuned pitch. The
    // panel bend remains global and catalogue voices still follow the wheel.
    if (voice.down || !voice.incoming) {
        const auto& channel = channels[voice.lane];
        const double bend = (channel.wheel - 8192) / (channel.wheel >= 8192 ? 8191.0 : 8192.0);
        voice.hostBend = bend * (channel.bendSemitones + channel.bendCents / 100.0);
    }
    const double note = voice.pitch + voice.hostBend + 2.0 * panel.bend();
    voice.baseHz = 440.0 * std::exp2((note - 69.0) / 12.0);
    voice.controlCountdown = 0;
    const double center = std::min(sampleRate * 0.4, std::max(1000.0, voice.baseHz * 4));
    voice.noiseHighCoefficient = std::exp(-twoPi * center / sampleRate);
    voice.noiseLowCoefficient = std::exp(-twoPi * center * 0.25 / sampleRate);
    setStep(voice, voice.baseHz);
}

void Engine::setStep(Voice& voice, double hz) {
    if (voice.sample) {
        const double sourceHz = 440.0 * std::exp2((voice.sample->midi - 69.0) / 12.0);
        voice.sampleStep = voice.sample->sampleRate / sampleRate * hz / sourceHz;
        return;
    }
    const auto& preset = sounds[voice.sound];
    const double firstHz = hz * std::exp2(-0.32 * preset.pair / 1200.0);
    const double secondHz = hz * std::exp2(0.68 * preset.pair / 1200.0);
    const auto step = [this](Oscillator& oscillator, double frequency) {
        oscillator.audible = frequency < sampleRate * 0.46;
        const double angle = twoPi * std::min(frequency / sampleRate, 0.46);
        oscillator.sinStep = std::sin(angle);
        oscillator.cosStep = std::cos(angle);
    };
    for (int i = 0; i < preset.partialCount; ++i) {
        const auto index = static_cast<std::size_t>(i);
        step(voice.oscillators[index], firstHz * preset.ratios[index]);
        if (preset.pair > 0) step(voice.paired[index], secondHz * preset.ratios[index]);
    }
}
}
