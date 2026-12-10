// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include <juce_audio_processors/juce_audio_processors.h>
#include "ScaleEngine.h"
#include <atomic>

namespace tihulu::scale {
using Parameters = juce::AudioProcessorValueTreeState;
extern const juce::StringArray tonics, pitchModes;

// Keep version 2's normalized automation at exactly n/49. The additional
// choice overrides it only when non-zero. Never renumber either range.
struct SoundChoice {
    static constexpr int baseCount = 50;
    static constexpr int extraCount = 46;
    static_assert(soundCount == baseCount + extraCount, "Add a new parameter to extend the automated bank");
    static int index(int base, int extra) {
        return extra > 0 ? baseCount - 1 + juce::jlimit(1, extraCount, extra)
                         : juce::jlimit(0, baseCount - 1, base);
    }
    static int extraFor(int index) { return juce::jmax(0, index - baseCount + 1); }
};

struct KeyEvent {
    int key = 0, velocity = 0;
    std::uint32_t generation = 0;
};

// One producer (the JUCE message thread) and one render-thread consumer. An
// overflow or editor close invalidates all queued UI events and sounds only
// on the editor's own lane. DAW notes have separate ownership.
class EditorKeys {
public:
    void release() { generation.fetch_add(1, std::memory_order_release); }
    void post(int key, int velocity) {
        auto slice = fifo.write(1);
        if (slice.blockSize1 == 0) { release(); return; }
        events[static_cast<size_t>(slice.startIndex1)] = {key, velocity, generation.load(std::memory_order_acquire)};
    }
    void dispatch(Engine& engine, Tuning tuning) {
        auto slice = fifo.read(fifo.getNumReady());
        const auto current = generation.load(std::memory_order_acquire);
        if (current != appliedGeneration) {
            engine.silenceLane(Engine::keyboardLane);
            appliedGeneration = current;
        }
        slice.forEach([&](int index) {
            const auto event = events[static_cast<size_t>(index)];
            if (event.generation == current) engine.noteOn(Engine::keyboardLane, event.key, event.velocity, tuning);
        });
    }
private:
    std::array<KeyEvent, 256> events{};
    juce::AbstractFifo fifo {static_cast<int>(events.size())};
    std::atomic<std::uint32_t> generation {0};
    std::uint32_t appliedGeneration = 0;
};

class ScalePlugin final : public juce::AudioProcessor {
public:
    ScalePlugin();
    const juce::String getName() const override;
    bool acceptsMidi() const override;
    bool producesMidi() const override;
    bool isMidiEffect() const override;
    bool isBusesLayoutSupported(const BusesLayout& b) const override;
    void prepareToPlay(double rate, int) override;
    void releaseResources() override;
    void reset() override;
    double getTailLengthSeconds() const override;
    int getNumPrograms() override;
    int getCurrentProgram() override;
    void setCurrentProgram(int index) override;
    const juce::String getProgramName(int index) override;
    void changeProgramName(int, const juce::String&) override;
    bool hasEditor() const override;
    juce::AudioProcessorEditor* createEditor() override;
    void getStateInformation(juce::MemoryBlock& output) override;
    void setStateInformation(const void* data, int length) override;
    Tuning tuning() const;
    int soundIndex() const;
    void processBlock(juce::AudioBuffer<float>& audio, juce::MidiBuffer& midi) override;

    Parameters state;
    EditorKeys editorKeys;
    std::atomic<bool> panic {false};
    std::atomic<bool> panelSustain {false};
    std::array<std::atomic<std::uint32_t>, 4> heldKeys{};

private:
    Engine engine;
    void publishHeldKeys();
    juce::SmoothedValue<float> gain;
    const std::atomic<float>* pitchSource = state.getRawParameterValue("pitchSource");
    const std::atomic<float>* scale = state.getRawParameterValue("scale");
    const std::atomic<float>* tonic = state.getRawParameterValue("tonic");
    const std::atomic<float>* lock = state.getRawParameterValue("lock");
    const std::atomic<float>* level = state.getRawParameterValue("level");
    const std::atomic<float>* sound = state.getRawParameterValue("sound");
    const std::atomic<float>* extraSound = state.getRawParameterValue("extraSound");
    std::array<const std::atomic<float>*, std::size(tihulu::scale::panelControls)> panelValues{};
    const std::atomic<float>* panelLow = state.getRawParameterValue("panelLow");
    const std::atomic<float>* panelHigh = state.getRawParameterValue("panelHigh");
};
}
