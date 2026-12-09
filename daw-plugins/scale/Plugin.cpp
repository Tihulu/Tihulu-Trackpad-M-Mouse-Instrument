// SPDX-License-Identifier: AGPL-3.0-only
#include <juce_audio_utils/juce_audio_utils.h>
#include "ScaleEngine.h"
#include "ScalePanelEditor.h"
#include <atomic>

namespace {
using tihulu::scale::Engine;
using tihulu::scale::Tuning;
using tihulu::scale::presets;
using Parameters = juce::AudioProcessorValueTreeState;

juce::StringArray scaleNames() {
    juce::StringArray names;
    for (auto& preset : presets) names.add(juce::String::fromUTF8(preset.label));
    return names;
}
const juce::StringArray tonics {"C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"};
const juce::StringArray pitchModes {"Scale catalogue", "Incoming MIDI"};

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
    return params;
}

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
    ScalePlugin() : AudioProcessor(BusesProperties().withOutput("Output", juce::AudioChannelSet::stereo(), true)) {
        for (size_t i = 0; i < std::size(tihulu::scale::panelControls); ++i)
            panelValues[i] = state.getRawParameterValue(tihulu::scale::panelControls[i].parameter);
        publishHeldKeys();
    }
    const juce::String getName() const override { return "Tihulu Scale Piano"; }
    bool acceptsMidi() const override { return true; }
    bool producesMidi() const override { return false; }
    bool isMidiEffect() const override { return false; }
    bool isBusesLayoutSupported(const BusesLayout& b) const override {
        return b.getMainOutputChannelSet() == juce::AudioChannelSet::mono() ||
               b.getMainOutputChannelSet() == juce::AudioChannelSet::stereo();
    }
    void prepareToPlay(double rate, int) override {
        engine.prepare(rate);
        panelSustain.store(false, std::memory_order_relaxed);
        publishHeldKeys();
        editorKeys.release();
        gain.reset(rate, 0.02);
        gain.setCurrentAndTargetValue(juce::Decibels::decibelsToGain(level->load()));
    }
    void releaseResources() override { reset(); }
    void reset() override { panelSustain.store(false, std::memory_order_relaxed); engine.reset(); editorKeys.release(); publishHeldKeys(); }
    // Maximum release is 0.055 * 2^(63/12) seconds per e-fold; the
    // envelope retires below 0.00005. Report the full possible release tail.
    double getTailLengthSeconds() const override { return 21.0; }
    int getNumPrograms() override { return 1; }
    int getCurrentProgram() override { return 0; }
    void setCurrentProgram(int) override {}
    const juce::String getProgramName(int index) override { return index == 0 ? "Default" : ""; }
    void changeProgramName(int, const juce::String&) override {}
    bool hasEditor() const override { return true; }
    juce::AudioProcessorEditor* createEditor() override;
    void getStateInformation(juce::MemoryBlock& output) override {
        auto saved = state.copyState();
        if (state.getRawParameterValue("panelSpring")->load() >= 0.5f)
            if (auto bend = saved.getChildWithProperty("id", "panelPitch"); bend.isValid())
                bend.setProperty("value", 0, nullptr);
        if (auto param = saved.getChildWithProperty("id", "scale"); param.isValid()) {
            const int index = juce::jlimit(0, static_cast<int>(std::size(presets)) - 1,
                                           static_cast<int>(param.getProperty("value")));
            saved.setProperty("catalogID", presets[index].id, nullptr);
        }
        if (auto xml = saved.createXml()) copyXmlToBinary(*xml, output);
    }
    void setStateInformation(const void* data, int length) override {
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
            const auto spring = saved.getChildWithProperty("id", "panelSpring");
            if (static_cast<float>(spring["value"]) >= 0.5f)
                saved.getChildWithProperty("id", "panelPitch").setProperty("value", 0, nullptr);
            panelSustain.store(false, std::memory_order_relaxed);
            editorKeys.release();
            state.replaceState(saved);
        }
    }
    Tuning tuning() const {
        return {juce::jlimit(0, static_cast<int>(std::size(presets)) - 1, juce::roundToInt(scale->load())),
                juce::roundToInt(tonic->load()), lock->load() >= 0.5f, pitchSource->load() >= 0.5f};
    }
    void processBlock(juce::AudioBuffer<float>& audio, juce::MidiBuffer& midi) override {
        juce::ScopedNoDenormals denormals;
        audio.clear();
        const int length = audio.getNumSamples();
        auto current = tuning();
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

    Parameters state {*this, nullptr, "TihuluScalePianoState", layout()};
    EditorKeys editorKeys;
    std::atomic<bool> panic {false};
    std::atomic<bool> panelSustain {false};
    std::array<std::atomic<std::uint32_t>, 4> heldKeys{};

private:
    Engine engine;
    void publishHeldKeys() {
        const auto held = engine.heldHostKeys();
        for (size_t i = 0; i < held.size(); ++i) heldKeys[i].store(held[i], std::memory_order_relaxed);
    }
    juce::SmoothedValue<float> gain;
    const std::atomic<float>* pitchSource = state.getRawParameterValue("pitchSource");
    const std::atomic<float>* scale = state.getRawParameterValue("scale");
    const std::atomic<float>* tonic = state.getRawParameterValue("tonic");
    const std::atomic<float>* lock = state.getRawParameterValue("lock");
    const std::atomic<float>* level = state.getRawParameterValue("level");
    std::array<const std::atomic<float>*, std::size(tihulu::scale::panelControls)> panelValues{};
    const std::atomic<float>* panelLow = state.getRawParameterValue("panelLow");
    const std::atomic<float>* panelHigh = state.getRawParameterValue("panelHigh");
};

class ScaleEditor final : public juce::AudioProcessorEditor,
                          private juce::MidiKeyboardState::Listener,
                          private juce::Timer {
public:
    explicit ScaleEditor(ScalePlugin& p)
        : AudioProcessorEditor(p), plugin(p),
          keys(keyState, juce::MidiKeyboardComponent::horizontalKeyboard), panel(p.state, p.panelSustain) {
        title.setText("Scale Piano", juce::dontSendNotification);
        title.setFont(juce::FontOptions(26.0f, juce::Font::bold));
        addAndMakeVisible(title);
        addAndMakeVisible(panel);
        setupLabel(modeLabel, "Pitch source");
        setupLabel(scaleLabel, "Scale / makam");
        setupLabel(tonicLabel, "Tonic");
        setupLabel(levelLabel, "Output level");
        for (auto* component : std::initializer_list<juce::Component*>{&pitch, &scales, &roots, &lock, &level, &keys, &silence, &hint})
            addAndMakeVisible(*component);
        pitch.setName("Pitch source");
        scales.setName("Scale or makam");
        roots.setName("Tonic");
        level.setName("Output level");
        pitch.addItemList(pitchModes, 1);
        roots.addItemList(tonics, 1);
        juce::String previousGroup;
        for (int i = 0; i < static_cast<int>(std::size(presets)); ++i) {
            auto group = juce::String::fromUTF8(presets[i].group);
            if (group != previousGroup) { scales.addSectionHeading(group); previousGroup = group; }
            scales.addItem(juce::String::fromUTF8(presets[i].label), i + 1);
        }
        lock.setButtonText("Scale lock");
        silence.setButtonText("All notes off");
        silence.onClick = [this] { panel.releaseGestures(); plugin.editorKeys.release(); plugin.panic.store(true); };
        level.setSliderStyle(juce::Slider::LinearHorizontal);
        level.setTextBoxStyle(juce::Slider::TextBoxRight, false, 72, 24);
        level.setTextValueSuffix(" dB");
        pitchLink = std::make_unique<ComboLink>(p.state, "pitchSource", pitch);
        scaleLink = std::make_unique<ComboLink>(p.state, "scale", scales);
        rootLink = std::make_unique<ComboLink>(p.state, "tonic", roots);
        lockLink = std::make_unique<Parameters::ButtonAttachment>(p.state, "lock", lock);
        levelLink = std::make_unique<Parameters::SliderAttachment>(p.state, "level", level);
        keys.setMidiChannelsToDisplay(3);
        keys.setKeyWidth(24);
        keys.setLowestVisibleKey(48);
        keys.setKeyPressBaseOctave(5);
        keys.setColour(juce::MidiKeyboardComponent::keyDownOverlayColourId, juce::Colour(0xc663c5a9));
        keyState.addListener(this);
        setResizable(true, true);
        setResizeLimits(720, 680, 1600, 1400);
        setSize(840, 760);
        refreshHint();
        startTimerHz(12);
    }
    ~ScaleEditor() override {
        stopTimer();
        keyState.removeListener(this);
        plugin.editorKeys.release();
    }
    void visibilityChanged() override { if (!isShowing()) releaseLiveInput(); }
    void parentHierarchyChanged() override { if (!isShowing()) releaseLiveInput(); }
    void paint(juce::Graphics& g) override {
        g.fillAll(juce::Colour(0xff172520));
    }
    void resized() override {
        auto area = getLocalBounds().reduced(16, 10);
        auto heading = area.removeFromTop(38);
        silence.setBounds(heading.removeFromRight(110).reduced(0, 5));
        title.setBounds(heading);
        auto line = area.removeFromTop(50);
        auto left = line.removeFromLeft(156);
        modeLabel.setBounds(left.removeFromTop(19)); pitch.setBounds(left.reduced(0, 1));
        line.removeFromLeft(9);
        auto right = line.removeFromRight(88);
        tonicLabel.setBounds(right.removeFromTop(19)); roots.setBounds(right.reduced(0, 1));
        line.removeFromRight(9);
        scaleLabel.setBounds(line.removeFromTop(19)); scales.setBounds(line.reduced(0, 1));
        auto effects = area.removeFromTop(40);
        lock.setBounds(effects.removeFromLeft(136));
        levelLabel.setBounds(effects.removeFromLeft(82));
        level.setBounds(effects);
        hint.setBounds(area.removeFromTop(38));
        keys.setBounds(area.removeFromTop(100).reduced(0, 5));
        panel.setBounds(area);
    }
private:
    using ComboLink = Parameters::ComboBoxAttachment;
    ScalePlugin& plugin;
    juce::MidiKeyboardState keyState;
    juce::MidiKeyboardComponent keys;
    tihulu::scale::ScaleMidiPanel panel;
    juce::Label title, modeLabel, scaleLabel, tonicLabel, levelLabel, hint;
    juce::ComboBox pitch, scales, roots;
    juce::ToggleButton lock;
    juce::TextButton silence;
    juce::Slider level;
    std::unique_ptr<ComboLink> pitchLink, scaleLink, rootLink;
    std::unique_ptr<Parameters::ButtonAttachment> lockLink;
    std::unique_ptr<Parameters::SliderAttachment> levelLink;
    void setupLabel(juce::Label& label, juce::String text) {
        label.setText(text, juce::dontSendNotification);
        label.setFont(juce::FontOptions(13.0f));
        addAndMakeVisible(label);
    }
    std::array<std::uint32_t, 4> displayedKeys{};
    bool wasShowing = false, wasForeground = false;
    void releaseLiveInput() {
        panel.releaseGestures();
        keyState.reset();
        plugin.editorKeys.release();
    }
    void timerCallback() override {
        const bool showing = isShowing(), foreground = juce::Process::isForegroundProcess();
        if ((wasShowing && !showing) || (wasForeground && !foreground)) releaseLiveInput();
        wasShowing = showing; wasForeground = foreground;
        refreshHint();
        for (size_t i = 0; i < displayedKeys.size(); ++i) {
            const auto held = plugin.heldKeys[i].load(std::memory_order_relaxed);
            const auto changed = displayedKeys[i] ^ held;
            if (!changed) continue;
            for (int offset = 0; offset < 32; ++offset) {
                const auto bit = std::uint32_t{1} << offset;
                if (!(changed & bit)) continue;
                const int key = static_cast<int>(i) * 32 + offset;
                if (held & bit) keyState.noteOn(2, key, 1.0f);
                else keyState.noteOff(2, key, 0.0f);
            }
            displayedKeys[i] = held;
        }
    }
    void refreshHint() {
        const auto tuning = plugin.tuning();
        const int low = juce::roundToInt(plugin.state.getRawParameterValue("panelLow")->load());
        const int high = juce::roundToInt(plugin.state.getRawParameterValue("panelHigh")->load());
        int first = 128, last = -1;
        for (int key = 0; key < 128; ++key) {
            const auto note = tihulu::scale::pitchForKey(tuning, key);
            if (low <= high && note && *note >= low - 1e-8 && *note <= high + 1e-8) {
                first = std::min(first,key); last = key;
            }
        }
        // Dense scales use consecutive input keys for tuning degrees. Display
        // the input span that actually reaches the requested sounding notes.
        keys.setAvailableRange(last < 0 ? 0 : first, last < 0 ? 0 : last);
        keys.setEnabled(last >= 0);
        scales.setEnabled(!tuning.incoming);
        roots.setEnabled(!tuning.incoming);
        lock.setEnabled(!tuning.incoming);
        juce::String text = "Each MIDI channel follows pitch bend, vibrato, expression and sustain.";
        if (!tuning.incoming) {
            const auto& preset = presets[tuning.preset];
            text = !preset.periodic ? "Finite tuning: consecutive keys from the tonic play its documented pitches."
                 : !preset.chromatic ? "Consecutive keys advance one tuning degree, including microtonal steps."
                 : tuning.locked ? "Scale lock mutes keys outside this scale."
                                 : "Other keys play in equal temperament; scale notes keep their tuning.";
        }
        if (last < 0) text = "No notes in this range for the selected tuning.";
        if (hint.getText() != text) hint.setText(text, juce::dontSendNotification);
    }
    void handleNoteOn(juce::MidiKeyboardState*, int channel, int key, float velocity) override {
        if (channel == 1) plugin.editorKeys.post(key, juce::jlimit(1, 127, juce::roundToInt(127 * velocity)));
    }
    void handleNoteOff(juce::MidiKeyboardState*, int channel, int key, float) override {
        if (channel == 1) plugin.editorKeys.post(key, 0);
    }
};
juce::AudioProcessorEditor* ScalePlugin::createEditor() { return new ScaleEditor(*this); }
}

juce::AudioProcessor* JUCE_CALLTYPE createPluginFilter() { return new ScalePlugin(); }
