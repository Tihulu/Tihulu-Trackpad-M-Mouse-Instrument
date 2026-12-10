// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include "ScaleEngine.h"
#include "ScaleSoundData.h"
#include <juce_audio_formats/juce_audio_formats.h>
#include <vector>

namespace tihulu::scale {
// Constructed by the processor constructor, never by noteOn/processBlock.
// The immutable PCM and its views live for the process lifetime, so switching
// sounds cannot allocate, decode, free a buffer or invalidate a held voice.
class DecodedSoundSamples {
public:
    static const DecodedSoundSamples& shared() {
        static const DecodedSoundSamples result;
        return result;
    }
    const SampleSet& samples() const { return views; }
    bool available(int bank) const {
        bool found = false;
        for (std::size_t i = 0; i < soundSampleCount; ++i) {
            if (soundSampleReferences[i].bank != bank) continue;
            found = true;
            if (!views[i].data) return false;
        }
        return found;
    }
private:
    std::array<std::vector<float>, soundSampleCount> pcm;
    SampleSet views{};
    DecodedSoundSamples() {
        juce::AudioFormatManager formats;
        formats.registerFormat(new juce::FlacAudioFormat(), true);
        for (std::size_t i = 0; i < soundSampleCount; ++i) {
            const auto& reference = soundSampleReferences[i];
            const char* bytes = nullptr;
            int size = 0;
            for (int item = 0; item < ScaleSoundData::namedResourceListSize; ++item) {
                const auto* name = ScaleSoundData::namedResourceList[item];
                if (juce::String::fromUTF8(reference.filename) == ScaleSoundData::getNamedResourceOriginalFilename(name)) {
                    bytes = ScaleSoundData::getNamedResource(name, size);
                    break;
                }
            }
            if (!bytes || size <= 0) continue;
            auto input = std::make_unique<juce::MemoryInputStream>(bytes, static_cast<std::size_t>(size), false);
            std::unique_ptr<juce::AudioFormatReader> reader(formats.createReaderFor(std::move(input)));
            if (!reader || reader->sampleRate < 8000 || reader->sampleRate > 192000 ||
                reader->lengthInSamples < 2 || reader->lengthInSamples > reader->sampleRate * 30 ||
                reader->numChannels < 1 || reader->numChannels > 2) continue;
            const int length = static_cast<int>(reader->lengthInSamples);
            juce::AudioBuffer<float> decoded(static_cast<int>(reader->numChannels), length);
            if (!reader->read(&decoded, 0, length, 0, true, true)) continue;
            auto& target = pcm[i];
            target.resize(static_cast<std::size_t>(length));
            bool valid = true;
            for (int frame = 0; frame < length; ++frame) {
                float value = decoded.getSample(0, frame);
                if (decoded.getNumChannels() == 2) value = 0.5f * (value + decoded.getSample(1, frame));
                if (!std::isfinite(value)) { valid = false; break; }
                target[static_cast<std::size_t>(frame)] = value;
            }
            if (valid) views[i] = {target.data(), length, reader->sampleRate, reference.midi, reference.bank};
        }
    }
};
}
