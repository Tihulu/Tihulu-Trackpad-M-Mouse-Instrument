// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include <juce_audio_utils/juce_audio_utils.h>
#include "ScalePanel.h"
#include "ScalePanelPresets.h"
#include <atomic>
#include <set>

namespace tihulu::scale {
class PanelSlider final : public juce::Slider, private juce::Timer {
public:
    std::function<bool()> spring;
    void returnSpring() {
        stopTimer();
        if (spring && spring() && getValue() != 0) {
            if (gestureActive) setValue(0, juce::sendNotificationSync);
            else {
                // Wheel timeout/focus loss can happen after JUCE has closed its
                // drag. The centre value still needs a complete host gesture.
                ScopedDragNotification gesture(*this);
                setValue(0, juce::sendNotificationSync);
            }
        }
        keyboardGesture.reset();
        pitchKeysActive = false;
    }
    void mouseDown(const juce::MouseEvent& event) override {
        stopTimer();
        keyboardGesture.reset();
        pitchKeysActive = false;
        pointerActive = true;
        Slider::mouseDown(event);
        if (!gestureActive) pointerActive = false;
    }
    void mouseUp(const juce::MouseEvent& event) override {
        // APVTS ends the host gesture inside Slider::mouseUp. Include the spring
        // return before that boundary so Touch automation records the centre.
        returnSpring();
        Slider::mouseUp(event);
        pointerActive = false;
    }
    void mouseWheelMove(const juce::MouseEvent& event, const juce::MouseWheelDetails& wheel) override {
        if (pointerActive) return;
        keyboardGesture.reset();
        pitchKeysActive = false;
        Slider::mouseWheelMove(event, wheel);
        if (spring && spring() && (wheel.deltaX != 0 || wheel.deltaY != 0)) startTimer(160);
    }
    bool keyPressed(const juce::KeyPress& key) override {
        if (!spring || key.getModifiers().isAnyModifierKeyDown() || !isPitchKey(key.getKeyCode()))
            return Slider::keyPressed(key);
        stopTimer();
        // JUCE's keyboard step does not create its own drag notification. Hold
        // one until key-up, or reuse the pointer's existing gesture if dragging.
        if (!gestureActive) keyboardGesture = std::make_unique<ScopedDragNotification>(*this);
        pitchKeysActive = true;
        return Slider::keyPressed(key);
    }
    bool keyStateChanged(bool down) override {
        const bool handled = Slider::keyStateChanged(down);
        if (!down && pitchKeysActive && !anyPitchKeyDown()) {
            pitchKeysActive = false;
            if (!pointerActive) returnSpring();
            return true;
        }
        return handled;
    }
    void focusLost(FocusChangeType cause) override { Slider::focusLost(cause); returnSpring(); }
private:
    bool gestureActive = false, pointerActive = false, pitchKeysActive = false;
    std::unique_ptr<ScopedDragNotification> keyboardGesture;
    static bool isPitchKey(int code) {
        return code == juce::KeyPress::leftKey || code == juce::KeyPress::rightKey
            || code == juce::KeyPress::upKey || code == juce::KeyPress::downKey;
    }
    static bool anyPitchKeyDown() {
        for (auto code : {juce::KeyPress::leftKey, juce::KeyPress::rightKey,
                          juce::KeyPress::upKey, juce::KeyPress::downKey})
            if (juce::KeyPress::isKeyCurrentlyDown(code)) return true;
        return false;
    }
    void startedDragging() override { gestureActive = true; Slider::startedDragging(); }
    void stoppedDragging() override { gestureActive = false; Slider::stoppedDragging(); }
    void timerCallback() override {
        if (pointerActive || isMouseButtonDown()) return;
        stopTimer(); returnSpring();
    }
};

class PanelPedal final : public juce::TextButton {
public:
    std::function<void(bool, bool)> changed;
    PanelPedal() {
        setButtonText("Hold sustain");
        onClick = [this] { if (!physicalClick && !keyHeld) setLocked(!locked); };
    }
    void release() { locked = held = keyHeld = keyActive = false; update(); }
    void setLocked(bool value) { locked = value; held = false; update(); }
    void mouseDown(const juce::MouseEvent& event) override {
        physicalClick = true;
        if (locked) { locked = false; held = false; }
        else held = true;
        update(); TextButton::mouseDown(event);
    }
    void mouseDrag(const juce::MouseEvent& event) override {
        if (held && event.getDistanceFromDragStartX() >= 36) setLocked(true);
        TextButton::mouseDrag(event);
    }
    void mouseUp(const juce::MouseEvent& event) override {
        held = false; update(); TextButton::mouseUp(event); physicalClick = false;
    }
    void mouseWheelMove(const juce::MouseEvent&, const juce::MouseWheelDetails& wheel) override {
        if (std::abs(wheel.deltaX) + std::abs(wheel.deltaY) > 0) setLocked(true);
    }
    bool keyPressed(const juce::KeyPress& key) override {
        if (key == juce::KeyPress::rightKey) { setLocked(true); return true; }
        if (key == juce::KeyPress::spaceKey || key == juce::KeyPress::returnKey) {
            if (!keyActive) {
                keyActive = true;
                if (locked) { locked = false; keyHeld = false; }
                else keyHeld = true;
                update();
            }
            return true;
        }
        return TextButton::keyPressed(key);
    }
    bool keyStateChanged(bool down) override {
        if (!down && keyActive) { keyHeld = keyActive = false; update(); return true; }
        return TextButton::keyStateChanged(down);
    }
    void focusLost(FocusChangeType cause) override {
        held = keyHeld = keyActive = false; update(); TextButton::focusLost(cause);
    }
private:
    bool locked = false, held = false, keyHeld = false, keyActive = false, physicalClick = false;
    void update() {
        const bool on = locked || held || keyHeld;
        setToggleState(on, juce::dontSendNotification);
        setButtonText(locked ? "Sustain locked" : on ? "Sustain held" : "Hold sustain");
        if (changed) changed(on, locked);
    }
};

class ScaleMidiPanel final : public juce::Component, private juce::Timer {
    using State = juce::AudioProcessorValueTreeState;
public:
    ScaleMidiPanel(State& parameters, std::atomic<bool>& pedalState) : state(parameters), sustain(pedalState) {
        heading.setText("MIDI panel", juce::dontSendNotification);
        heading.setFont(juce::FontOptions(18.0f, juce::Font::bold));
        for (auto* component : std::initializer_list<juce::Component*>{&heading, &pitchMode, &pedal, &latch,
                &lowLabel, &highLabel, &low, &high, &rangeReset, &preset, &name, &save, &updatePreset, &load, &rename, &remove,
                &exportFile, &importFile, &status}) addAndMakeVisible(component);
        pitchMode.addItem("Spring · return to centre", 1); pitchMode.addItem("Keep last position", 2);
        pitchMode.setName("Pitch bend behaviour");
        pitchMode.onChange = [this] {
            set("panelSpring", pitchMode.getSelectedId() == 1 ? 1 : 0);
            if (pitchMode.getSelectedId() == 1) set("panelPitch", 0);
        };
        latch.setButtonText("Lock sustain");
        latch.onClick = [this] { pedal.setLocked(latch.getToggleState()); };
        pedal.setTooltip("Hold for sustain. Slide right or scroll to lock. Tap again to release.");
        pedal.changed = [this](bool on, bool locked) {
            sustain.store(on, std::memory_order_relaxed);
            latch.setToggleState(locked, juce::dontSendNotification);
        };
        lowLabel.setText("Lowest note", juce::dontSendNotification);
        highLabel.setText("Highest note", juce::dontSendNotification);
        low.setName("Lowest note"); high.setName("Highest note");
        rangeReset.setButtonText("Reset range");
        rangeReset.onClick = [this] { set("panelLow",0); set("panelHigh",127); };
        for (int note = 0; note < 128; ++note) {
            const auto label = juce::MidiMessage::getMidiNoteName(note, true, true, 4) + " · " + juce::String(note);
            low.addItem(label, note + 1); high.addItem(label, note + 1);
        }
        low.onChange = [this] {
            const int value = low.getSelectedId() - 1;
            const bool crosses = value > raw("panelHigh");
            set("panelLow", value);
            if (crosses) set("panelHigh", value);
        };
        high.onChange = [this] {
            const int value = high.getSelectedId() - 1;
            const bool crosses = value < raw("panelLow");
            set("panelHigh", value);
            if (crosses) set("panelLow", value);
        };
        for (size_t i = 0; i < std::size(panelControls); ++i) {
            const auto& spec = panelControls[i];
            auto slider = std::make_unique<PanelSlider>();
            slider->setName(spec.label);
            slider->setWantsKeyboardFocus(true);
            slider->setSliderStyle(spec.cc < 0 ? juce::Slider::LinearHorizontal : juce::Slider::RotaryVerticalDrag);
            slider->setTextBoxStyle(juce::Slider::TextBoxBelow, false, 65, 20);
            slider->setDoubleClickReturnValue(true, spec.initial);
            if (spec.cc < 0) {
                slider->spring = [this] { return raw("panelSpring") >= 0.5f; };
                slider->setTextBoxIsEditable(false);
            }
            sliders.push_back(std::move(slider)); addAndMakeVisible(*sliders.back());
            labels[i].setText(spec.label, juce::dontSendNotification); addAndMakeVisible(labels[i]);
            resets[i].setButtonText(juce::String::fromUTF8("↶ ") + juce::String(spec.initial));
            resets[i].setTooltip(juce::String("Reset ") + spec.label + " to its starting value");
            resets[i].onClick = [this, i] { set(panelControls[i].parameter, panelControls[i].initial); };
            addAndMakeVisible(resets[i]);
            links.push_back(std::make_unique<State::SliderAttachment>(state, spec.parameter, *sliders.back()));
        }
        preset.setTextWhenNothingSelected("Choose a panel preset"); preset.setName("Panel presets");
        preset.onChange = [this] {
            const int index = preset.getSelectedId() - 1;
            if (juce::isPositiveAndBelow(index, bank.size())) name.setText(bank[index]["name"].toString());
            updatePresetButtons();
        };
        name.setName("Preset name"); name.setTextToShowWhenEmpty("Preset name", juce::Colours::grey);
        name.setInputRestrictions(64); name.onReturnKey = [this] { savePreset(false); };
        save.setButtonText("Save new"); updatePreset.setButtonText("Update"); load.setButtonText("Load"); rename.setButtonText("Rename"); remove.setButtonText("Delete");
        exportFile.setButtonText("Export presets"); importFile.setButtonText("Import presets");
        save.onClick = [this] { savePreset(false); };
        updatePreset.onClick = [this] { savePreset(true); };
        load.onClick = [this] { loadPreset(); };
        rename.onClick = [this] { renamePreset(); };
        remove.onClick = [this] {
            if (!refreshBankFromDisk()) return;
            const int index = preset.getSelectedId() - 1;
            if (!juce::isPositiveAndBelow(index, bank.size())) return;
            auto old = bank; bank.remove(index);
            if (!writeBank()) bank = old;
            refreshPresets();
        };
        exportFile.onClick = [this] { chooseFile(false); };
        importFile.onClick = [this] { chooseFile(true); };
        const auto file = bankFile();
        if (file.existsAsFile()) {
            if (file.getSize() > maxBytes || !readBank(file.loadFileAsString(), false))
                message("The saved preset file is invalid. Import a valid panel preset file.");
        }
        refreshPresets(); refresh(); startTimerHz(12);
    }
    ~ScaleMidiPanel() override {
        stopTimer(); releaseGestures();
    }
    void releaseGestures() { pedal.release(); sliders.front()->returnSpring(); }
    void resized() override {
        auto area = getLocalBounds().reduced(8, 4);
        auto title = area.removeFromTop(31);
        pitchMode.setBounds(title.removeFromRight(210).reduced(3));
        latch.setBounds(title.removeFromRight(115)); pedal.setBounds(title.removeFromRight(138).reduced(3));
        heading.setBounds(title);
        auto range = area.removeFromTop(34);
        lowLabel.setBounds(range.removeFromLeft(85)); low.setBounds(range.removeFromLeft(135).reduced(3));
        range.removeFromLeft(18); highLabel.setBounds(range.removeFromLeft(88)); high.setBounds(range.removeFromLeft(135).reduced(3));
        rangeReset.setBounds(range.removeFromRight(110).reduced(3));
        status.setBounds(area.removeFromBottom(25));
        auto actions = area.removeFromBottom(32);
        save.setBounds(actions.removeFromLeft(82).reduced(3)); load.setBounds(actions.removeFromLeft(58).reduced(3));
        updatePreset.setBounds(actions.removeFromLeft(74).reduced(3));
        rename.setBounds(actions.removeFromLeft(79).reduced(3)); remove.setBounds(actions.removeFromLeft(65).reduced(3));
        importFile.setBounds(actions.removeFromRight(120).reduced(3)); exportFile.setBounds(actions.removeFromRight(120).reduced(3));
        auto names = area.removeFromBottom(32);
        preset.setBounds(names.removeFromLeft(names.getWidth() / 2).reduced(3)); name.setBounds(names.reduced(3));
        const int width = area.getWidth() / 4, height = area.getHeight() / 3;
        for (size_t i = 0; i < std::size(panelControls); ++i) {
            auto cell = juce::Rectangle<int>(area.getX() + static_cast<int>(i % 4) * width,
                area.getY() + static_cast<int>(i / 4) * height, width, height).reduced(4);
            auto line = cell.removeFromTop(20); resets[i].setBounds(line.removeFromRight(48)); labels[i].setBounds(line);
            sliders[i]->setBounds(cell);
        }
    }
private:
    static constexpr int maxBytes = 262144, maxPresets = 50;
    State& state;
    std::atomic<bool>& sustain;
    juce::Label heading, lowLabel, highLabel, status;
    juce::ComboBox pitchMode, low, high, preset;
    PanelPedal pedal;
    juce::ToggleButton latch;
    juce::TextEditor name;
    juce::TextButton save, updatePreset, load, rename, remove, exportFile, importFile, rangeReset;
    std::vector<std::unique_ptr<PanelSlider>> sliders;
    std::array<juce::Label, std::size(panelControls)> labels;
    std::array<juce::TextButton, std::size(panelControls)> resets;
    std::vector<std::unique_ptr<State::SliderAttachment>> links;
    juce::Array<juce::var> bank;
    std::unique_ptr<juce::FileChooser> chooser;
    float raw(const char* id) const { return state.getRawParameterValue(id)->load(); }
    void set(const char* id, float value) {
        auto* parameter = state.getParameter(id);
        parameter->beginChangeGesture(); parameter->setValueNotifyingHost(parameter->convertTo0to1(value)); parameter->endChangeGesture();
    }
    void setRange(int lowest, int highest) {
        // Move the restrictive endpoint first. The render thread can observe
        // either write; never temporarily widen a disjoint replacement range.
        if (highest < raw("panelLow")) { set("panelHigh",highest); set("panelLow",lowest); }
        else { set("panelLow",lowest); set("panelHigh",highest); }
    }
    void message(const juce::String& text) { status.setText(text, juce::dontSendNotification); }
    void refresh() {
        pitchMode.setSelectedId(raw("panelSpring") >= 0.5f ? 1 : 2, juce::dontSendNotification);
        low.setSelectedId(juce::roundToInt(raw("panelLow")) + 1, juce::dontSendNotification);
        high.setSelectedId(juce::roundToInt(raw("panelHigh")) + 1, juce::dontSendNotification);
        if (!sustain.load(std::memory_order_relaxed) && pedal.getToggleState()) pedal.release();
    }
    void timerCallback() override { refresh(); }
    static juce::File bankFile() {
        return juce::File::getSpecialLocation(juce::File::userApplicationDataDirectory)
            .getChildFile("Tihulu").getChildFile("ScalePiano").getChildFile("midi-panel-presets.json");
    }
    juce::String bankJSON() const { return panelPresets::encode(bank); }
    bool writeBank() {
        const auto text = bankJSON();
        const auto file = bankFile();
        if (text.getNumBytesAsUTF8() > maxBytes || file.getParentDirectory().createDirectory().failed() || !file.replaceWithText(text)) {
            message("Could not save presets. Your settings are still available in this window."); return false;
        }
        message("Panel presets saved."); return true;
    }
    bool readBank(const juce::String& json, bool merge) {
        juce::Array<juce::var> incoming,next;
        if (!panelPresets::decode(json,incoming)) return false;
        if (merge) {
            if (!panelPresets::merge(bank,incoming,next)) return false;
        } else next = std::move(incoming);
        bank = std::move(next); return true;
    }
    bool refreshBankFromDisk() {
        // Several instrument instances share this library. Read the newest
        // bank before an action and resolve selection by ID, never by stale row.
        const int selected = preset.getSelectedId() - 1;
        const auto id = juce::isPositiveAndBelow(selected,bank.size()) ? bank[selected]["id"].toString() : juce::String{};
        const auto file = bankFile();
        if (file.existsAsFile()) {
            if (file.getSize() > maxBytes || !readBank(file.loadFileAsString(),false)) {
                message("Could not read the latest presets. The library was not changed."); return false;
            }
        } else bank.clear();
        int next = 0;
        for (int i = 0; i < bank.size(); ++i) if (bank[i]["id"].toString() == id) { next = i + 1; break; }
        refreshPresets(next); return true;
    }
    void updatePresetButtons() {
        const bool selected = juce::isPositiveAndBelow(preset.getSelectedId() - 1,bank.size());
        for (auto* button : {&load,&rename,&remove,&updatePreset}) button->setEnabled(selected);
        save.setEnabled(bank.size() < maxPresets);
        exportFile.setEnabled(!bank.isEmpty());
    }
    bool usableName(const juce::String& title, int excluded) {
        if (!panelPresets::validName(title)) { message("Enter a preset name of 1–64 characters."); return false; }
        for (int i = 0; i < bank.size(); ++i)
            if (i != excluded && bank[i]["name"].toString().equalsIgnoreCase(title)) {
                message("That preset name is already in use. Choose another name or Update it."); return false;
            }
        return true;
    }
    void refreshPresets(int selected = 0) {
        preset.clear(juce::dontSendNotification);
        for (int i = 0; i < bank.size(); ++i) preset.addItem(bank[i]["name"].toString(), i + 1);
        preset.setSelectedId(selected, juce::dontSendNotification);
        updatePresetButtons();
    }
    void savePreset(bool updating) {
        const auto title = name.getText().trim();
        if (!refreshBankFromDisk()) return;
        const int selected = updating ? preset.getSelectedId() - 1 : -1;
        if (updating && !juce::isPositiveAndBelow(selected,bank.size())) { message("Choose a preset to update."); return; }
        if (!usableName(title,selected)) return;
        if (selected < 0 && bank.size() >= maxPresets) { message("The preset library is full (50 presets)."); return; }
        auto* entry = new juce::DynamicObject();
        entry->setProperty("id", selected >= 0 ? bank[selected]["id"] : juce::var(juce::Uuid().toString()));
        entry->setProperty("name", title); entry->setProperty("group", "play"); entry->setProperty("cc", 3);
        const bool spring = raw("panelSpring") >= 0.5f;
        entry->setProperty("pitchMode", spring ? "spring" : "keep");
        auto* range = new juce::DynamicObject(); range->setProperty("low", juce::roundToInt(raw("panelLow")));
        range->setProperty("high", juce::roundToInt(raw("panelHigh"))); entry->setProperty("range", juce::var(range));
        auto* values = new juce::DynamicObject();
        for (const auto& control : panelControls) if (control.cc >= 0 || !spring)
            values->setProperty(control.action, juce::roundToInt(raw(control.parameter)));
        entry->setProperty("values", juce::var(values));
        const auto clean = panelPresets::normalize(juce::var(entry));
        if (clean.isVoid()) { message("The current note range is invalid. Set Lowest note at or below Highest note."); return; }
        auto old = bank;
        if (selected >= 0) bank.set(selected, clean); else bank.add(clean);
        if (!writeBank()) bank = old;
        refreshPresets(selected >= 0 ? selected + 1 : bank.size());
    }
    void loadPreset() {
        if (!refreshBankFromDisk()) return;
        const int selected = preset.getSelectedId() - 1;
        if (!juce::isPositiveAndBelow(selected, bank.size())) { message("Choose a preset to load."); return; }
        const auto item = bank[selected], values = item["values"], range = item["range"];
        const bool spring = item["pitchMode"] == "spring";
        pedal.release(); set("panelSpring", spring ? 1 : 0);
        for (const auto& control : panelControls) {
            const auto value = values.getProperty(control.action, control.initial);
            set(control.parameter, control.cc < 0 && spring ? 0 : static_cast<float>(value));
        }
        setRange(range.isVoid() ? 0 : static_cast<int>(range["low"]),
                 range.isVoid() ? 127 : static_cast<int>(range["high"]));
        refresh(); message("Loaded supported Scale Piano controls. Sustain stays released.");
    }
    void renamePreset() {
        const auto title = name.getText().trim();
        if (!refreshBankFromDisk()) return;
        const int selected = preset.getSelectedId() - 1;
        if (!juce::isPositiveAndBelow(selected, bank.size())) { message("Choose a preset to rename."); return; }
        if (!usableName(title,selected)) return;
        auto replacement = juce::JSON::parse(juce::JSON::toString(bank[selected]));
        replacement.getDynamicObject()->setProperty("name", title);
        auto old = bank; bank.set(selected, replacement);
        if (!writeBank()) bank = old;
        refreshPresets(selected + 1);
    }
    void chooseFile(bool importing) {
        chooser = std::make_unique<juce::FileChooser>(importing ? "Import MIDI panel presets" : "Export MIDI panel presets",
            juce::File::getSpecialLocation(juce::File::userDocumentsDirectory).getChildFile("tihulu-midi-panel.json"), "*.json");
        const int flags = importing ? juce::FileBrowserComponent::openMode | juce::FileBrowserComponent::canSelectFiles
            : juce::FileBrowserComponent::saveMode | juce::FileBrowserComponent::canSelectFiles | juce::FileBrowserComponent::warnAboutOverwriting;
        chooser->launchAsync(flags, [safe = juce::Component::SafePointer<ScaleMidiPanel>(this), importing](const juce::FileChooser& choice) {
            if (!safe) return;
            const auto file = choice.getResult(); if (file == juce::File{}) return;
            if (!safe->refreshBankFromDisk()) return;
            if (importing) {
                auto old = safe->bank;
                if (file.getSize() > maxBytes || !safe->readBank(file.loadFileAsString(), true)) {
                    safe->message("Invalid preset file. No settings were changed."); return;
                }
                if (!safe->writeBank()) safe->bank = old;
                safe->refreshPresets();
            } else safe->message(file.replaceWithText(safe->bankJSON()) ? "Panel presets exported." : "Could not export the preset file.");
        });
    }
};
}
