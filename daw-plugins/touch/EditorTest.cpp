// SPDX-License-Identifier: AGPL-3.0-only
#include <juce_audio_processors/juce_audio_processors.h>
#include <array>
#include <stdexcept>
#include <iostream>

namespace {
constexpr bool helper = TIHULU_TOUCH_HELPER != 0;
using Bytes = std::array<int, 4>; // MIDI triple and sample offset

void expect(const juce::MidiBuffer& midi, std::initializer_list<Bytes> expected, int line) {
    auto want = expected.begin();
    for (auto e : midi) {
        if (e.numBytes != 3) throw std::runtime_error("Unexpected MIDI size");
        const Bytes bytes = {e.data[0], e.data[1], e.data[2], e.samplePosition};
        if ( want == expected.end() || *want++ != bytes)
            throw std::runtime_error("Unexpected event at line " + std::to_string(line));
    }
    if (want != expected.end()) throw std::runtime_error("Missing event at line " + std::to_string(line));
}
#define EXPECT(...) expect(midi, {__VA_ARGS__}, __LINE__)
}

int main() {
    try {
        juce::ScopedJuceInitialiser_GUI gui;
        std::unique_ptr<juce::AudioProcessor> processor(createPluginFilter());
        processor->prepareToPlay(48000, 128);
        std::unique_ptr<juce::AudioProcessorEditor> editor(processor->createEditorAndMakeActive());
        auto* pad = editor->findChildWithID("performance-pad");
        if (!pad) throw std::runtime_error("Couldn't find playing surface");
        const auto pointer = [&](float x, float y) {
            const juce::Point<float> pt{x*pad->getWidth(), (1-y)*pad->getHeight()};
            const auto time = juce::Time::getCurrentTime();
            return juce::MouseEvent(juce::Desktop::getInstance().getMainMouseSource(), pt,
                juce::ModifierKeys::leftButtonModifier, 0, 0, 0, 0, 0, pad, pad, time, pt, time, 1, false);
        };
        juce::AudioBuffer<float> audio(2, 128);
        juce::MidiBuffer midi;
        const auto block = [&] { processor->processBlock(audio, midi); };
        const auto keyboard = [&] { midi.addEvent(juce::MidiMessage::noteOn(2, 54, (juce::uint8)87), 33); };
        pad->mouseDown(pointer(0, .25f));
        keyboard(); block();
        if (helper) EXPECT({0xb0,11,32,0}, {0x91,54,87,33});
        else EXPECT({0x90,60,96,0}, {0x91,54,87,33});
        midi.clear(); pad->mouseDrag(pointer(1, .75f)); block();
        if (helper) EXPECT({0xb0,11,95,0});
        else EXPECT({0x80,60,0,0}, {0x90,72,96,0});
        midi.clear(); pad->mouseUp(pointer(1, .75f)); block();
        if (helper) EXPECT({0xb0,11,127,0});
        else EXPECT({0x80,72,0,0});
        juce::MemoryBlock state;
        processor->getStateInformation(state);
        // A held input releases on entry to bypass, then cannot rearm from stray moves.
        midi.clear(); pad->mouseDown(pointer(0,.25f)); block();
        midi.clear(); keyboard(); processor->processBlockBypassed(audio, midi);
        if (helper) EXPECT({0xb0,11,127,0}, {0x91,54,87,33});
        else EXPECT({0x80,60,0,0}, {0x91,54,87,33});
        midi.clear(); pad->mouseDrag(pointer(.75f,.5f)); block(); EXPECT();
        midi.clear(); pad->mouseDown(pointer(0,.25f)); block();
        midi.clear(); processor->setStateInformation(state.getData(), static_cast<int>(state.getSize())); block();
        if (helper) EXPECT({0xb0,11,127,0}); else EXPECT({0x80,60,0,0});
        midi.clear(); pad->mouseDown(pointer(0,.25f)); block();
        midi.clear(); processor->releaseResources(); processor->prepareToPlay(44100,128); block();
        if (helper) EXPECT({0xb0,11,127,0}); else EXPECT({0x80,60,0,0});
        midi.clear(); pad->mouseDown(pointer(0,.25f)); block();
        midi.clear(); processor->editorBeingDeleted(editor.get()); editor.reset(); block();
        if (helper) EXPECT({0xb0,11,127,0}); else EXPECT({0x80,60,0,0});
        processor->releaseResources();
        std::cout << "Editor, external MIDI, bypass, state, stream restart and editor close passed.\n";
        return 0;
    } catch (const std::exception& e) { std::cerr << e.what() << '\n'; return 1; }
}
