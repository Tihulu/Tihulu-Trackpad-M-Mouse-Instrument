// SPDX-License-Identifier: AGPL-3.0-only
#include "ScaleSoundSamples.h"
#include <juce_audio_processors/juce_audio_processors.h>
#include <chrono>
#include <cstdlib>
#include <iostream>
#include <set>
#include <stdexcept>

juce::AudioProcessor* JUCE_CALLTYPE createPluginFilter();
using namespace tihulu::scale;
namespace {
int checks = 0;
constexpr double rate = 48000;
const Tuning incoming {0, 0, true, true};
void check(bool value, const std::string& reason) {
    ++checks;
    if (!value) throw std::runtime_error(reason);
}
std::vector<float> render(Engine& engine, int count) {
    std::vector<float> result(static_cast<std::size_t>(count));
    engine.render(result.data(), nullptr, count);
    return result;
}
double rms(const std::vector<float>& audio, std::size_t first = 0, std::size_t count = 0) {
    if (!count) count = audio.size() - first;
    double sum = 0;
    for (std::size_t i = first; i < first + count; ++i) sum += audio[i] * audio[i];
    return std::sqrt(sum / count);
}
double magnitude(const std::vector<float>& audio, double hz) {
    double real = 0, imag = 0;
    constexpr double pi = 3.141592653589793;
    const std::size_t first = std::min<std::size_t>(2048, audio.size() / 4);
    for (std::size_t i = first; i < audio.size(); ++i) {
        const double window = 0.5 - 0.5 * std::cos(2 * pi * (i - first) / (audio.size() - first - 1));
        const double angle = 2 * pi * hz * i / rate;
        real += audio[i] * window * std::cos(angle);
        imag += audio[i] * window * std::sin(angle);
    }
    return std::hypot(real, imag);
}
double frequency(const std::vector<float>& audio, double expected, double sourceRateRatio) {
    // Recorded kanun has inharmonic overtones and beating string courses.
    // Whole-wave autocorrelation biases its low notes by > 15 cents. Measure
    // the fundamental in the same 0.12–0.32 s source body used for calibration,
    // allowing for playback-rate changes, with Hann-windowed Goertzel energy.
    constexpr double pi = 3.141592653589793;
    const int first = static_cast<int>(0.12 / sourceRateRatio * rate);
    const int last = std::min(static_cast<int>(audio.size()), static_cast<int>(0.32 / sourceRateRatio * rate));
    std::vector<double> window(static_cast<std::size_t>(last - first));
    for (int i = first; i < last; ++i)
        window[static_cast<std::size_t>(i - first)] = audio[static_cast<std::size_t>(i)] *
            (0.5 - 0.5 * std::cos(2 * pi * (i - first) / (last - first - 1)));
    std::array<double, 83> powers{};
    for (int point = 0; point < 83; ++point) {
        const double hz = expected * std::exp2((point - 41) / 1200.0);
        const double coefficient = 2 * std::cos(2 * pi * hz / rate);
        double previous = 0, before = 0;
        for (const double value : window) {
            const double current = value + coefficient * previous - before;
            before = previous; previous = current;
        }
        powers[static_cast<std::size_t>(point)] = std::log(std::max(1e-30,
            previous * previous + before * before - coefficient * previous * before));
    }
    int peak = 1;
    for (int point = 2; point < 82; ++point) if (powers[point] > powers[peak]) peak = point;
    const double a = powers[peak - 1], b = powers[peak], c = powers[peak + 1];
    const double cents = peak - 41 + 0.5 * (a - c) / (a - 2 * b + c);
    return expected * std::exp2(cents / 1200.0);
}
Engine prepared(const char* id) {
    Engine engine;
    engine.setSamples(&DecodedSoundSamples::shared().samples());
    engine.setSound(soundIndexForID(id));
    engine.prepare(rate);
    return engine;
}
juce::RangedAudioParameter& parameter(juce::AudioProcessor& processor, const char* id) {
    for (auto* item : processor.getParameters())
        if (auto* ranged = dynamic_cast<juce::RangedAudioParameter*>(item); ranged && ranged->paramID == id) return *ranged;
    throw std::runtime_error(std::string("Missing parameter ") + id);
}
void set(juce::AudioProcessor& processor, const char* id, float value) {
    auto& p = parameter(processor, id);
    p.setValueNotifyingHost(p.convertTo0to1(value));
}
int raw(juce::AudioProcessor& processor, const char* id) {
    auto& p = parameter(processor, id);
    return juce::roundToInt(p.convertFrom0to1(p.getValue()));
}
juce::ValueTree saved(juce::AudioProcessor& processor) {
    juce::MemoryBlock bytes;
    processor.getStateInformation(bytes);
    const auto xml = juce::AudioProcessor::getXmlFromBinary(bytes.getData(), static_cast<int>(bytes.getSize()));
    check(xml != nullptr, "Missing sound state XML");
    return juce::ValueTree::fromXml(*xml);
}
void recall(juce::AudioProcessor& processor, juce::ValueTree tree) {
    juce::MemoryBlock bytes;
    juce::AudioProcessor::copyXmlToBinary(*tree.createXml(), bytes);
    processor.setStateInformation(bytes.getData(), static_cast<int>(bytes.getSize()));
}
}

int main() {
    try {
        check(soundCount >= 40, "Expanded sound bank is missing");
        std::set<std::string> ids, groups;
        const auto& samples = DecodedSoundSamples::shared();
        check(samples.available(0), "Bundled recorded kanun failed to decode");
        check(soundSampleCount == 18, "Calibrated recorded-kanun anchors are missing");
        for (std::size_t i = 0; i < soundSampleCount; ++i) {
            const auto& sample = samples.samples()[i];
            check(sample.data && sample.length > 100 && sample.midi == soundSampleReferences[i].midi,
                  "Sample audio or its measured tuning anchor was lost");
        }
        Engine unavailable;
        unavailable.prepare(rate); unavailable.setSound(soundIndexForID("kanun-sampled"));
        unavailable.noteOn(0, 60, 100, incoming);
        check(unavailable.activeVoices() == 0 && rms(render(unavailable, 512)) == 0,
              "Unavailable recording was silently replaced by a synthetic instrument");

        std::vector<std::vector<float>> attacks;
        for (const auto& sound : sounds) {
            check(ids.insert(sound.id).second, "Duplicate sound ID");
            groups.insert(sound.group);
            auto engine = prepared(sound.id);
            engine.noteOn(0, 60, 100, incoming);
            auto audio = render(engine, 24000);
            check(std::all_of(audio.begin(), audio.end(), [](float value) { return std::isfinite(value) && std::abs(value) < 1; }),
                  std::string(sound.id) + " rendered invalid or clipped single-note audio");
            check(rms(audio, 4800, 12000) > 0.0001, std::string(sound.id) + " produced no audible sound");
            for (std::size_t previous = 0; previous < attacks.size(); ++previous) {
                double difference = 0;
                for (std::size_t i = 0; i < audio.size(); ++i) difference += std::abs(audio[i] - attacks[previous][i]);
                check(difference > 0.1, std::string(sound.id) + " is the same rendered instrument as " + sounds[previous].id);
            }
            attacks.push_back(std::move(audio));
            engine.noteOff(0, 60);
            render(engine, static_cast<int>((Engine::maximumReleaseSeconds() + 0.01) * rate));
            check(engine.activeVoices() == 0, std::string(sound.id) + " did not release within the advertised tail");
        }
        check(groups.size() == 10, "A sound bank is missing from the generated catalog");
        // All eight Turkish entries retain their own signal path. A plucked
        // name must not hold an organ-like plateau, and the wind/bowed names
        // must not inherit a pluck's automatic retirement.
        const std::set<std::string> plucked {"baglama", "oud", "kanun", "tanbur"};
        const std::set<std::string> sustained {"ney", "kemence", "mey"};
        int turkishCount = 0;
        for (const auto& sound : sounds) if (std::string_view(sound.group) == "turkish") {
            ++turkishCount;
            if (sound.kind == SoundKind::sample) {
                check(std::string_view(sound.id) == "kanun-sampled", "Recorded Turkish instrument ID was exchanged");
                continue;
            }
            auto voice = prepared(sound.id); voice.noteOn(0, 60, 100, incoming);
            const auto body = render(voice, 24000);
            const double expected = 440 * std::exp2(-9.0 / 12);
            const double cents = 1200 * std::log2(frequency(body, expected, 1) / expected);
            check(std::abs(cents) < 4, std::string(sound.id) + " modeled fundamental differs by " +
                  std::to_string(cents) + " cents under its instrument name");
            render(voice, 3 * 48000);
            const double late = rms(render(voice, 12000));
            if (plucked.count(sound.id))
                check(sound.naturalDecay > 0 && late < rms(body, 9600) * 0.3,
                      std::string(sound.id) + " has a sustained/bowed envelope under its plucked-string name");
            else
                check(sustained.count(sound.id) && sound.naturalDecay == 0 && late > rms(body, 14400) * 0.8,
                      std::string(sound.id) + " has a plucked envelope under its wind/bowed name");
        }
        check(turkishCount == 8, "The complete Turkish instrument bank is not present");

        auto piano = prepared("grand-piano"), organ = prepared("drawbar-organ");
        piano.noteOn(0, 69, 100, incoming); organ.noteOn(0, 69, 100, incoming);
        const auto pianoEarly = render(piano, 24000), organEarly = render(organ, 24000);
        render(piano, 4 * 48000); render(organ, 4 * 48000);
        check(rms(render(piano, 12000)) < rms(pianoEarly, 4800) * 0.2,
              "Held piano did not naturally decay like a struck instrument");
        check(rms(render(organ, 12000)) > rms(organEarly, 4800) * 0.85,
              "Organ incorrectly acquired piano's natural decay");
        organ.controller(0, 64, 127); organ.noteOff(0, 69); render(organ, 48000);
        check(organ.activeVoices() == 1, "Sustaining the organ dropped its voice");
        organ.controller(0, 64, 0); render(organ, 48000);
        check(organ.activeVoices() == 0, "Organ sustain release stuck");

        auto bell = prepared("glockenspiel");
        bell.noteOn(0, 69, 100, incoming);
        const auto bellAudio = render(bell, 24000);
        check(magnitude(bellAudio, 440 * 2.76) > 8 * magnitude(bellAudio, 440 * 3),
              "Bell's inharmonic partial was replaced by a harmonic-series alias");

        for (const auto& reference : soundSampleReferences) {
            const int key = static_cast<int>(std::round(reference.midi));
            auto kanun = prepared("kanun-sampled");
            kanun.noteOn(0, key, 100, incoming);
            const double expected = 440 * std::exp2((key - 69) / 12.0);
            const double heard = frequency(render(kanun, 24000), expected, std::exp2((key - reference.midi) / 12));
            const double cents = 1200 * std::log2(heard / expected);
            check(std::abs(cents) < 8, "Recorded kanun fractional pitch at key " + std::to_string(key) +
                  " differs by " + std::to_string(cents) + " cents in the calibrated source body");
        }
        auto bentKanun = prepared("kanun-sampled");
        bentKanun.wheel(4, 16383); bentKanun.noteOn(4, 69, 100, incoming);
        const double bentHz = 440 * std::exp2(2.0 / 12);
        const auto anchor = std::min_element(std::begin(soundSampleReferences), std::end(soundSampleReferences),
            [](const auto& a, const auto& b) { return std::abs(a.midi - 69) < std::abs(b.midi - 69); });
        check(std::abs(1200 * std::log2(frequency(render(bentKanun, 24000), bentHz,
              std::exp2((71 - anchor->midi) / 12)) / bentHz)) < 8,
              "Recorded kanun failed channel pitch bend");
        bentKanun.controller(4, 11, 0);
        check(rms(render(bentKanun, 512)) == 0, "Recorded kanun ignored channel expression mute");
        bentKanun.controller(4, 120, 0);
        check(bentKanun.activeVoices() == 0, "Recorded kanun ignored its channel panic");

        auto unchanged = prepared("drawbar-organ");
        unchanged.noteOn(1, 69, 100, incoming); render(unchanged, 1000);
        auto switched = unchanged;
        switched.setSound(soundIndexForID("kanun-sampled"));
        check(render(unchanged, 4000) == render(switched, 4000), "Changing instrument reinterpreted an already held voice");
        switched.noteOn(Engine::keyboardLane, 60, 100, incoming);
        check(switched.activeVoices() == 2, "New sound selection lost an existing owner");
        switched.silenceLane(Engine::keyboardLane);
        check(switched.activeVoices() == 1, "Sampled editor voice cleanup stole a host note");

        auto bounded = prepared("saw-pad");
        for (int key = 0; key < 1000; ++key) bounded.noteOn(key % 16, key % 128, 127, incoming);
        check(bounded.activeVoices() == Engine::maxVoices, "Sound-bank polyphony became unbounded");
        const auto start = std::chrono::steady_clock::now();
        const auto saturated = render(bounded, 48000);
        const double elapsed = std::chrono::duration<double>(std::chrono::steady_clock::now() - start).count();
        check(std::all_of(saturated.begin(), saturated.end(), [](float value) { return std::isfinite(value) && std::abs(value) < 32; }),
              "Saturated polyphony produced unbounded audio");
        std::cout << "32-voice render: 1 second of audio in " << elapsed << " seconds (CPU measurement, not device latency)\n";

        juce::ScopedJuceInitialiser_GUI gui;
        std::unique_ptr<juce::AudioProcessor> processor(createPluginFilter());
        processor->setRateAndBufferSizeDetails(rate, 512); processor->prepareToPlay(rate, 512);
        check(processor->getNumPrograms() == soundCount, "Host programs omit available instruments");
        set(*processor, "scale", 9); set(*processor, "tonic", 5); set(*processor, "panelLow", 48);
        for (int i = 0; i < soundCount; ++i) {
            processor->setCurrentProgram(i);
            check(raw(*processor, "sound") == i && processor->getCurrentProgram() == i &&
                  processor->getProgramName(i) == juce::String::fromUTF8(sounds[i].label), "Host program selected the wrong instrument");
            check(raw(*processor, "scale") == 9 && raw(*processor, "tonic") == 5 && raw(*processor, "panelLow") == 48,
                  "Host instrument program reset tuning or performance controls");
        }
        const int chosen = soundIndexForID("kanun-sampled");
        set(*processor, "sound", static_cast<float>(chosen));
        auto state = saved(*processor);
        check(state["soundID"].toString() == "kanun-sampled" && state.hasProperty("catalogID"),
              "Sound and tuning state identities were conflated");
        state.getChildWithProperty("id", "sound").setProperty("value", 1, nullptr);
        recall(*processor, state);
        check(raw(*processor, "sound") == chosen, "Stable sound ID did not win over a stale numerical choice");
        check(raw(*processor, "scale") == 9 && raw(*processor, "tonic") == 5, "Sound recall changed the tuning");
        state.removeProperty("soundID", nullptr);
        state.removeChild(state.getChildWithProperty("id", "sound"), nullptr);
        recall(*processor, state);
        check(raw(*processor, "sound") == 0, "Old sessions inherited an unrelated current instrument");
        state.setProperty("soundID", "missing-future-instrument", nullptr);
        set(*processor, "sound", 2); recall(*processor, state);
        check(raw(*processor, "sound") == 0, "Unknown sound ID falsely recalled another named instrument");
        juce::AudioBuffer<float> silent(2, 512); juce::MidiBuffer midi;
        processor->processBlock(silent, midi);
        check(silent.getMagnitude(0, 512) == 0, "State recall replayed a live sound");
        set(*processor, "sound", 2);
        midi.addEvent(juce::MidiMessage::programChange(1, 4), 0);
        processor->processBlock(silent, midi);
        check(raw(*processor, "sound") == 2, "Incoming MIDI Program Change unexpectedly remapped the sound bank");
        processor->releaseResources();
        std::cout << checks << " sound-bank checks: " << soundCount << " distinct renders, real samples, decay/sustain, pitch, ownership, programs and stable state pass\n";
        return 0;
    } catch (const std::exception& error) { std::cerr << "FAIL " << error.what() << '\n'; return 1; }
}
