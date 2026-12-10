// SPDX-License-Identifier: AGPL-3.0-only
#include "ScalePlugin.h"
#include "ScaleSoundSamples.h"

namespace tihulu::scale {
const juce::StringArray tonics {"C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"};
const juce::StringArray pitchModes {"Scale catalogue", "Incoming MIDI"};
namespace {
juce::StringArray scaleNames() {
    juce::StringArray names;
    for (auto& preset : presets) names.add(juce::String::fromUTF8(preset.label));
    return names;
}
juce::StringArray soundNames(bool expanded) {
    juce::StringArray names;
    if (expanded) names.add("Use Instrument");
    const int start = expanded ? SoundChoice::baseCount : 0;
    const int end = expanded ? soundCount : SoundChoice::baseCount;
    for (int index = start; index < end; ++index) names.add(juce::String::fromUTF8(sounds[index].label));
    return names;
}

Parameters::ParameterLayout layout() {
    Parameters::ParameterLayout params;
    const auto id = [](const char* name) { return juce::ParameterID(name, 1); };
    params.add(std::make_unique<juce::AudioParameterChoice>(id("pitchSource"), "Pitch source", pitchModes, 0));
    params.add(std::make_unique<juce::AudioParameterChoice>(id("scale"), "Scale", scaleNames(), 0));
    params.add(std::make_unique<juce::AudioParameterChoice>(id("tonic"), "Tonic", tonics, 0));
    params.add(std::make_unique<juce::AudioParameterBool>(id("lock"), "Scale lock", true));
    params.add(std::make_unique<juce::AudioParameterFloat>(id("level"), "Output level",
               juce::NormalisableRange<float>(-60, 0, 0.1f), -6.0f,
               juce::AudioParameterFloatAttributes().withLabel("dB")));
    for (const auto& control : tihulu::scale::panelControls)
        params.add(std::make_unique<juce::AudioParameterInt>(id(control.parameter),
            juce::String("MIDI panel · ") + control.label,
            control.cc < 0 ? -8192 : 0, control.cc < 0 ? 8191 : 127, control.initial));
    params.add(std::make_unique<juce::AudioParameterBool>(id("panelSpring"), "Spring pitch bend", true));
    params.add(std::make_unique<juce::AudioParameterInt>(id("panelLow"), "Lowest note", 0, 127, 0));
    params.add(std::make_unique<juce::AudioParameterInt>(id("panelHigh"), "Highest note", 0, 127, 127));
    // Append a new AU version, preserving every existing parameter's identity/order.
    params.add(std::make_unique<juce::AudioParameterChoice>(juce::ParameterID("sound", 2),
        "Instrument", soundNames(false), 0));
    params.add(std::make_unique<juce::AudioParameterChoice>(juce::ParameterID("extraSound", 3),
        "Expansion", soundNames(true), 0));
    return params;
}

}

ScalePlugin::ScalePlugin() : AudioProcessor(BusesProperties().withOutput("Output", juce::AudioChannelSet::stereo(), true)), state(*this, nullptr, "TihuluScalePianoState", layout()) {
    engine.setSamples(&tihulu::scale::DecodedSoundSamples::shared().samples());
    for (size_t i = 0; i < std::size(tihulu::scale::panelControls); ++i)
        panelValues[i] = state.getRawParameterValue(tihulu::scale::panelControls[i].parameter);
    publishHeldKeys();
}

const juce::String ScalePlugin::getName() const { return "Tihulu Scale Piano"; }

bool ScalePlugin::acceptsMidi() const { return true; }

bool ScalePlugin::producesMidi() const { return false; }

bool ScalePlugin::isMidiEffect() const { return false; }

bool ScalePlugin::isBusesLayoutSupported(const BusesLayout& b) const {
    return b.getMainOutputChannelSet() == juce::AudioChannelSet::mono() ||
           b.getMainOutputChannelSet() == juce::AudioChannelSet::stereo();
}

void ScalePlugin::prepareToPlay(double rate, int) {
    engine.prepare(rate);
    panelSustain.store(false, std::memory_order_relaxed);
    publishHeldKeys();
    editorKeys.release();
    gain.reset(rate, 0.02);
    gain.setCurrentAndTargetValue(juce::Decibels::decibelsToGain(level->load()));
}

void ScalePlugin::releaseResources() { reset(); }

void ScalePlugin::reset() { panelSustain.store(false, std::memory_order_relaxed); engine.reset(); editorKeys.release(); publishHeldKeys(); }

double ScalePlugin::getTailLengthSeconds() const { return Engine::maximumReleaseSeconds(); }

int ScalePlugin::getNumPrograms() { return tihulu::scale::soundCount; }

int ScalePlugin::getCurrentProgram() { return soundIndex(); }

void ScalePlugin::setCurrentProgram(int index) {
    if (index < 0 || index >= soundCount) return;
    const auto set = [this](const char* id, int value) {
        auto* parameter = state.getParameter(id);
        const auto normalized = parameter->convertTo0to1(static_cast<float>(value));
        if (parameter->getValue() != normalized) parameter->setValueNotifyingHost(normalized);
    };
    // Update the underlying choice before lifting the override.
    if (index < SoundChoice::baseCount) set("sound", index);
    set("extraSound", SoundChoice::extraFor(index));
}

const juce::String ScalePlugin::getProgramName(int index) {
    return index >= 0 && index < tihulu::scale::soundCount
         ? juce::String::fromUTF8(tihulu::scale::sounds[index].label) : juce::String{};
}

void ScalePlugin::changeProgramName(int, const juce::String&) {}

bool ScalePlugin::hasEditor() const { return true; }

void ScalePlugin::getStateInformation(juce::MemoryBlock& output) {
    auto saved = state.copyState();
    if (state.getRawParameterValue("panelSpring")->load() >= 0.5f)
        if (auto bend = saved.getChildWithProperty("id", "panelPitch"); bend.isValid())
            bend.setProperty("value", 0, nullptr);
    if (auto param = saved.getChildWithProperty("id", "scale"); param.isValid()) {
        const int index = juce::jlimit(0, static_cast<int>(std::size(presets)) - 1,
                                       static_cast<int>(param.getProperty("value")));
        saved.setProperty("catalogID", presets[index].id, nullptr);
    }
    const auto base = static_cast<int>(saved.getChildWithProperty("id", "sound")["value"]);
    const auto extra = static_cast<int>(saved.getChildWithProperty("id", "extraSound")["value"]);
    saved.setProperty("baseSoundID", sounds[SoundChoice::index(base, 0)].id, nullptr);
    saved.setProperty("soundID", sounds[SoundChoice::index(base, extra)].id, nullptr);
    if (auto xml = saved.createXml()) copyXmlToBinary(*xml, output);
}

void ScalePlugin::setStateInformation(const void* data, int length) {
    if (auto xml = getXmlFromBinary(data, length); xml && xml->hasTagName(state.state.getType())) {
        auto saved = juce::ValueTree::fromXml(*xml);
        // Restoring by ID keeps a song's fine tuning if the catalogue is extended.
        const juce::String wanted = saved["catalogID"].toString();
        auto param = saved.getChildWithProperty("id", "scale");
        if (param.isValid()) for (int i = 0; i < static_cast<int>(std::size(presets)); ++i) {
            if (wanted == juce::String::fromUTF8(presets[i].id)) {
                param.setProperty("value", i, nullptr);
                break;
            }
        }
        // Older sessions have no panel parameters. Restore their neutral
        // defaults instead of inheriting a previous project's controls.
        const auto ensure = [&](const char* id, int value) {
            if (!saved.getChildWithProperty("id", id).isValid()) {
                juce::ValueTree item("PARAM");
                item.setProperty("id", id, nullptr); item.setProperty("value", value, nullptr);
                saved.addChild(item, -1, nullptr);
            }
        };
        for (const auto& control : tihulu::scale::panelControls) ensure(control.parameter, control.initial);
        ensure("panelSpring", 1); ensure("panelLow", 0); ensure("panelHigh", 127);
        ensure("sound", 0);
        ensure("extraSound", 0);
        // Sound identity is independent of scale/makam identity. Legacy
        // projects and unknown IDs deliberately restore Grand piano.
        const int selected = soundIndexForID(saved["soundID"].toString().toStdString());
        const int base = selected < SoundChoice::baseCount ? selected
            : soundIndexForID(saved["baseSoundID"].toString().toStdString());
        saved.getChildWithProperty("id", "sound").setProperty("value", base < SoundChoice::baseCount ? base : 0, nullptr);
        saved.getChildWithProperty("id", "extraSound").setProperty("value", SoundChoice::extraFor(selected), nullptr);
        const auto spring = saved.getChildWithProperty("id", "panelSpring");
        if (static_cast<float>(spring["value"]) >= 0.5f)
            saved.getChildWithProperty("id", "panelPitch").setProperty("value", 0, nullptr);
        panelSustain.store(false, std::memory_order_relaxed);
        editorKeys.release();
        state.replaceState(saved);
    }
}

Tuning ScalePlugin::tuning() const {
    return {juce::jlimit(0, static_cast<int>(std::size(presets)) - 1, juce::roundToInt(scale->load())),
            juce::roundToInt(tonic->load()), lock->load() >= 0.5f, pitchSource->load() >= 0.5f};
}

int ScalePlugin::soundIndex() const {
    const int extra = juce::roundToInt(extraSound->load());
    return SoundChoice::index(juce::roundToInt(sound->load()), extra);
}

void ScalePlugin::processBlock(juce::AudioBuffer<float>& audio, juce::MidiBuffer& midi) {
    juce::ScopedNoDenormals denormals;
    audio.clear();
    const int length = audio.getNumSamples();
    auto current = tuning();
    engine.setSound(soundIndex());
    tihulu::scale::PanelSettings panel;
    for (size_t i = 0; i < std::size(tihulu::scale::panelControls); ++i) {
        const auto& control = tihulu::scale::panelControls[i];
        const int value = juce::roundToInt(panelValues[i]->load(std::memory_order_relaxed));
        if (control.cc < 0) panel.pitch = value;
        else panel.cc[static_cast<size_t>(control.cc)] = value;
    }
    panel.low = juce::roundToInt(panelLow->load(std::memory_order_relaxed));
    panel.high = juce::roundToInt(panelHigh->load(std::memory_order_relaxed));
    engine.setPanel(panel);
    engine.setPanelSustain(panelSustain.load(std::memory_order_relaxed));
    editorKeys.dispatch(engine, current);
    if (panic.exchange(false, std::memory_order_relaxed)) {
        panelSustain.store(false, std::memory_order_relaxed); engine.reset();
    }
    int cursor = 0;
    auto renderTo = [&](int end) {
        if (audio.getNumChannels() && end > cursor) {
            engine.render(audio.getWritePointer(0, cursor),
                          audio.getNumChannels() > 1 ? audio.getWritePointer(1, cursor) : nullptr,
                          end - cursor);
        }
        cursor = end;
    };
    for (auto metadata : midi) {
        renderTo(juce::jlimit(cursor, length, metadata.samplePosition));
        if (metadata.numBytes != 3) continue;
        const auto* data = metadata.data;
        const int lane = data[0] & 15, key = data[1] & 127, value = data[2] & 127;
        switch (data[0] & 0xf0) {
        case 0x90: engine.noteOn(lane, key, value, current); break;
        case 0x80: engine.noteOff(lane, key); break;
        case 0xb0: engine.controller(lane, key, value); break;
        case 0xe0: engine.wheel(lane, key | (value << 7)); break;
        default: break;
        }
    }
    renderTo(length);
    publishHeldKeys();
    midi.clear();
    gain.setTargetValue(juce::Decibels::decibelsToGain(level->load()));
    for (int i = 0; i < length; ++i) {
        auto amplitude = gain.getNextValue();
        for (int c = 0; c < audio.getNumChannels(); ++c) {
            auto sample = audio.getSample(c, i) * amplitude;
            const auto peak = std::abs(sample);
            if (peak > 0.8f) sample = std::copysign(1.0f - 0.2f / (1.0f + 5.0f * (peak - 0.8f)), sample);
            audio.setSample(c, i, sample);
        }
    }
}

void ScalePlugin::publishHeldKeys() {
    const auto held = engine.heldHostKeys();
    for (size_t i = 0; i < held.size(); ++i) heldKeys[i].store(held[i], std::memory_order_relaxed);
}
}

juce::AudioProcessor* JUCE_CALLTYPE createPluginFilter() { return new tihulu::scale::ScalePlugin(); }
