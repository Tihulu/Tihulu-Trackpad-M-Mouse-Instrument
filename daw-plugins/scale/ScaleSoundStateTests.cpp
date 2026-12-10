// SPDX-License-Identifier: AGPL-3.0-only
#include <juce_audio_processors_headless/juce_audio_processors_headless.h>
#include <juce_data_structures/juce_data_structures.h>
#include "ScaleSoundCatalogue.h"
#include <algorithm>
#include <iostream>
#include <stdexcept>

juce::AudioProcessor* JUCE_CALLTYPE createPluginFilter();
using namespace tihulu::scale;
namespace {
int checks = 0;
constexpr double rate = 48000;
void check(bool value, const std::string& reason) {
    ++checks;
    if (!value) throw std::runtime_error(reason);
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
        juce::ScopedJuceInitialiser_GUI gui;
        std::unique_ptr<juce::AudioProcessor> processor(createPluginFilter());
        processor->setRateAndBufferSizeDetails(rate, 512); processor->prepareToPlay(rate, 512);
        check(processor->getNumPrograms() == soundCount, "Host programs omit available instruments");
        auto& original = parameter(*processor, "sound");
        auto& expansion = parameter(*processor, "extraSound");
        check(original.getNumSteps() == 50 && expansion.getNumSteps() == 47 && raw(*processor, "extraSound") == 0,
              "Old automation must retain 50 steps and default to its original bank");
        for (int index = 0; index < 50; ++index) {
            const float normalized = static_cast<float>(index) / 49.0f;
            original.setValueNotifyingHost(normalized);
            check(processor->getCurrentProgram() == index && raw(*processor, "sound") == index &&
                  original.getText(normalized, 256) == juce::String::fromUTF8(sounds[index].label),
                  "An old normalized automation value changed instruments");
        }
        set(*processor, "scale", 9); set(*processor, "tonic", 5); set(*processor, "panelLow", 48);
        for (int i = 0; i < soundCount; ++i) {
            processor->setCurrentProgram(i);
            check(raw(*processor, "sound") == std::min(i, 49) && raw(*processor, "extraSound") == std::max(0, i - 49) &&
                  processor->getCurrentProgram() == i &&
                  processor->getProgramName(i) == juce::String::fromUTF8(sounds[i].label), "Host program selected the wrong instrument");
            check(raw(*processor, "scale") == 9 && raw(*processor, "tonic") == 5 && raw(*processor, "panelLow") == 48,
                  "Host instrument program reset tuning or performance controls");
            auto snapshot = saved(*processor);
            check(snapshot["soundID"].toString() == sounds[i].id, "Saved the wrong instrument ID");
            snapshot.getChildWithProperty("id", "sound").setProperty("value", 7, nullptr);
            snapshot.getChildWithProperty("id", "extraSound").setProperty("value", 3, nullptr);
            processor->setCurrentProgram(0);
            recall(*processor, snapshot);
            check(processor->getCurrentProgram() == i && raw(*processor, "sound") == std::min(i, 49) &&
                  raw(*processor, "extraSound") == std::max(0, i - 49), "Recall lost the selected or underlying instrument");
        }
        processor->setCurrentProgram(-1); processor->setCurrentProgram(soundCount);
        check(processor->getCurrentProgram() == soundCount - 1, "An invalid program changed the selected instrument");
        set(*processor, "extraSound", 0);
        check(processor->getCurrentProgram() == 49, "Disabling the expansion lost the original automation choice");
        const int chosen = soundIndexForID("kanun-sampled");
        set(*processor, "sound", static_cast<float>(chosen));
        auto state = saved(*processor);
        check(state["soundID"].toString() == "kanun-sampled" && state.hasProperty("catalogID"),
              "Sound and tuning state identities were conflated");
        state.getChildWithProperty("id", "sound").setProperty("value", 1, nullptr);
        state.removeChild(state.getChildWithProperty("id", "extraSound"), nullptr);
        state.removeProperty("baseSoundID", nullptr);
        processor->setCurrentProgram(50);
        recall(*processor, state);
        check(raw(*processor, "sound") == chosen && raw(*processor, "extraSound") == 0 &&
              processor->getCurrentProgram() == chosen, "Version 2 sound ID did not win over a stale numerical choice");
        check(raw(*processor, "scale") == 9 && raw(*processor, "tonic") == 5, "Sound recall changed the tuning");
        state.removeProperty("soundID", nullptr);
        state.removeChild(state.getChildWithProperty("id", "sound"), nullptr);
        processor->setCurrentProgram(95);
        recall(*processor, state);
        check(raw(*processor, "sound") == 0 && processor->getCurrentProgram() == 0,
              "Old sessions inherited an unrelated current instrument");
        state.setProperty("soundID", "missing-future-instrument", nullptr);
        set(*processor, "sound", 2); processor->setCurrentProgram(50); recall(*processor, state);
        check(raw(*processor, "sound") == 0 && processor->getCurrentProgram() == 0,
              "Unknown sound ID falsely recalled another named instrument");
        juce::AudioBuffer<float> silent(2, 512); juce::MidiBuffer midi;
        processor->processBlock(silent, midi);
        check(silent.getMagnitude(0, 512) == 0, "State recall replayed a live sound");
        set(*processor, "sound", 2);
        midi.addEvent(juce::MidiMessage::programChange(1, 4), 0);
        processor->processBlock(silent, midi);
        check(raw(*processor, "sound") == 2, "Incoming MIDI Program Change unexpectedly remapped the sound bank");
        processor->releaseResources();
        std::cout << checks << " sound program, independent sound/tuning state, legacy recall and silent restoration checks pass\n";
        return 0;
    } catch (const std::exception& error) { std::cerr << "FAIL " << error.what() << '\n'; return 1; }
}
