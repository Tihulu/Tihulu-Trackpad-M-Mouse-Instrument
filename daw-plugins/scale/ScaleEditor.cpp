// SPDX-License-Identifier: AGPL-3.0-only
#include <juce_audio_utils/juce_audio_utils.h>
#include "ScalePlugin.h"
#include "ScalePanelEditor.h"
#include "ScaleSoundSamples.h"

namespace tihulu::scale {
// JUCE's ordinary ComboBox attachment maps visual item indices, not item IDs.
// The grouped sound menu deliberately has a different visual order from the
// stable host/catalog order, so bind its explicit IDs in both directions.
class SoundChoiceAttachment final : private juce::ComboBox::Listener {
public:
    SoundChoiceAttachment(Parameters& state, juce::ComboBox& filter, juce::ComboBox& menu)
        : banks(filter), combo(menu),
          baseLink(*state.getParameter("sound"), [this](float value) {
              base = juce::roundToInt(value);
              if (extra == 0) refresh();
          }),
          extraLink(*state.getParameter("extraSound"), [this](float value) { extra = juce::roundToInt(value); refresh(); }) {
        banks.addItem("All banks", 1);
        for (int i = 0; i < soundGroupCount; ++i)
            banks.addItem(juce::String::fromUTF8(soundGroups[i].label), i + 2);
        banks.setSelectedId(1, juce::dontSendNotification);
        populate();
        baseLink.sendInitialUpdate();
        extraLink.sendInitialUpdate();
        banks.addListener(this);
        combo.addListener(this);
    }
    ~SoundChoiceAttachment() override {
        banks.removeListener(this);
        combo.removeListener(this);
    }
private:
    juce::ComboBox& banks;
    juce::ComboBox& combo;
    int base = 0, extra = 0;
    juce::ParameterAttachment baseLink, extraLink;

    void populate() {
        combo.clear(juce::dontSendNotification);
        const int filter = banks.getSelectedId() - 2;
        for (int group = 0; group < soundGroupCount; ++group) {
            if (filter >= 0 && filter != group) continue;
            if (filter < 0) combo.addSectionHeading(juce::String::fromUTF8(soundGroups[group].label));
            for (int i = 0; i < soundCount; ++i) {
                const auto& sound = sounds[i];
                if (std::string_view(soundGroups[group].id) != sound.group) continue;
                combo.addItem(juce::String::fromUTF8(sound.label), i + 1);
            }
        }
    }
    void refresh(bool reveal = true) {
        const int selected = SoundChoice::index(base, extra);
        const auto& sound = sounds[selected];
        // Browsing a bank is silent. Automation outside the filter must
        // still reveal the actual playing sound and its correct menu ID.
        const int filter = banks.getSelectedId() - 2;
        bool visible = filter < 0 || std::string_view(soundGroups[filter].id) == sound.group;
        if (reveal && !visible) {
            banks.setSelectedId(1, juce::dontSendNotification);
            populate();
            visible = true;
        }
        combo.setTextWhenNothingSelected(juce::String("Current: ") + juce::String::fromUTF8(sound.label));
        combo.setSelectedId(visible ? selected + 1 : 0, juce::dontSendNotification);
    }
    void comboBoxChanged(juce::ComboBox* changed) override {
        if (changed == &banks) {
            populate();
            refresh(false);
            return;
        }
        const int index = combo.getSelectedId() - 1;
        if (index < 0 || index >= soundCount) return;
        if (index < SoundChoice::baseCount) baseLink.setValueAsCompleteGesture(static_cast<float>(index));
        extraLink.setValueAsCompleteGesture(static_cast<float>(SoundChoice::extraFor(index)));
    }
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
        setupLabel(soundLabel, "Instrument / sound bank");
        setupLabel(scaleLabel, "Scale / makam");
        setupLabel(tonicLabel, "Tonic");
        setupLabel(levelLabel, "Output level");
        for (auto* component : std::initializer_list<juce::Component*>{&pitch, &banks, &sounds, &scales, &roots, &lock, &level, &keys, &silence, &hint})
            addAndMakeVisible(*component);
        pitch.setName("Pitch source");
        banks.setName("Sound bank filter");
        banks.setTooltip("Filter the list without changing the current sound.");
        banks.setWantsKeyboardFocus(true);
        sounds.setName("Instrument / sound bank");
        sounds.setTooltip("Choose a sound. Existing notes keep their original instrument; the next note uses this selection.");
        sounds.setWantsKeyboardFocus(true);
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
        soundLink = std::make_unique<SoundChoiceAttachment>(p.state, banks, sounds);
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
        setResizeLimits(720, 730, 1600, 1450);
        setSize(840, 810);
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
        auto soundLine = area.removeFromTop(50);
        soundLabel.setBounds(soundLine.removeFromTop(19));
        banks.setBounds(soundLine.removeFromLeft(220).reduced(0, 1));
        soundLine.removeFromLeft(9);
        sounds.setBounds(soundLine.reduced(0, 1));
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
    juce::Label title, modeLabel, soundLabel, scaleLabel, tonicLabel, levelLabel, hint;
    juce::ComboBox pitch, banks, sounds, scales, roots;
    juce::ToggleButton lock;
    juce::TextButton silence;
    juce::Slider level;
    std::unique_ptr<ComboLink> pitchLink, scaleLink, rootLink;
    std::unique_ptr<SoundChoiceAttachment> soundLink;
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
        const auto& sound = tihulu::scale::sounds[plugin.soundIndex()];
        if (sound.kind == tihulu::scale::SoundKind::sample &&
            !tihulu::scale::DecodedSoundSamples::shared().available(sound.sampleBank))
            text = "Recorded kanun samples are unavailable. Choose another instrument.";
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
