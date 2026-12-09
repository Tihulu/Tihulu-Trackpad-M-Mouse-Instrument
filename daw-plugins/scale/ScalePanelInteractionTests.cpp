// SPDX-License-Identifier: AGPL-3.0-only
#include "ScalePanelEditor.h"
#include <iostream>
#include <stdexcept>
#include <vector>
#if JUCE_LINUX
#include "../tests/X11TestEnvironment.h"
#endif

juce::AudioProcessor* JUCE_CALLTYPE createPluginFilter();
using namespace tihulu::scale;
namespace {
int checks = 0;
void check(bool value, const char* message) {
    ++checks; if (!value) throw std::runtime_error(message);
}
juce::RangedAudioParameter& parameter(juce::AudioProcessor& processor, const char* id) {
    for (auto* item : processor.getParameters())
        if (auto* ranged = dynamic_cast<juce::RangedAudioParameter*>(item); ranged && ranged->paramID == id) return *ranged;
    throw std::runtime_error(std::string("Missing native panel parameter: ") + id);
}
float raw(juce::AudioProcessor& processor, const char* id) {
    auto& p = parameter(processor,id); return p.convertFrom0to1(p.getValue());
}
void set(juce::AudioProcessor& processor, const char* id, float value) {
    auto& p = parameter(processor,id); p.setValueNotifyingHost(p.convertTo0to1(value));
}
class ParameterGestureTrace final : private juce::AudioProcessorParameter::Listener {
public:
    explicit ParameterGestureTrace(juce::RangedAudioParameter& p) : parameter(p) { parameter.addListener(this); }
    ~ParameterGestureTrace() override { parameter.removeListener(this); }
    void clear() { events.clear(); }
    bool completedAt(float expected) const {
        bool active = false, changed = false;
        float last = 0;
        for (const auto& event : events) {
            if (event.kind == begin) { if (active) return false; active = true; }
            else if (event.kind == end) { if (!active) return false; active = false; }
            else { if (!active) return false; changed = true; last = event.value; }
        }
        return changed && !active && !events.empty() && events.back().kind == end && last == expected;
    }
private:
    enum Kind { begin, value, end };
    struct Event { Kind kind; float value; };
    juce::RangedAudioParameter& parameter;
    std::vector<Event> events;
    void parameterValueChanged(int, float normalized) override {
        events.push_back({value, parameter.convertFrom0to1(normalized)});
    }
    void parameterGestureChanged(int, bool starting) override { events.push_back({starting ? begin : end, 0}); }
};
template<class T> T* find(juce::Component& parent, const juce::String& name = {}) {
    if (auto* match = dynamic_cast<T*>(&parent); match && (name.isEmpty() || match->getName() == name)) return match;
    for (auto* child : parent.getChildren()) if (auto* result = find<T>(*child,name)) return result;
    return nullptr;
}
juce::MouseEvent mouse(juce::Component& component, float x, bool held = false, float origin = 15) {
    const auto now = juce::Time::getCurrentTime();
    const float y = component.getHeight() / 2.0f;
    return {juce::Desktop::getInstance().getMainMouseSource(),{x,y},
        juce::ModifierKeys(held ? juce::ModifierKeys::leftButtonModifier : 0),1,0,0,0,0,
        &component,&component,now,{origin,y},now,1,x != origin};
}
void checkSilent(juce::AudioProcessor& processor) {
    juce::AudioBuffer<float> buffer(2,512); juce::MidiBuffer midi;
    buffer.clear(); processor.processBlock(buffer,midi);
    check(buffer.getMagnitude(0,512) == 0,"Project recall replayed a live note");
}
}
int main() {
    try {
        #if JUCE_LINUX
        if (juce::SystemStats::getEnvironmentVariable("DISPLAY",{}).isEmpty()) {
            std::cout << "Native editor interaction checks require DISPLAY (use xvfb-run).\n";
            return 77;
        }
        tihulu::test::X11TestEnvironment x11;
        #endif
        juce::ScopedJuceInitialiser_GUI gui;
        std::unique_ptr<juce::AudioProcessor> processor(createPluginFilter());
        processor->setRateAndBufferSizeDetails(48000,512); processor->prepareToPlay(48000,512);
        std::unique_ptr<juce::AudioProcessorEditor> editor(processor->createEditorAndMakeActive());
        check(editor != nullptr,"Scale editor missing");
        editor->addToDesktop(0); editor->setVisible(true);
        auto* pitch = find<PanelSlider>(*editor,"Pitch bend");
        auto* pedal = find<PanelPedal>(*editor);
        check(pitch && pedal,"Shared native performance controls missing");
        check(pitch->getWantsKeyboardFocus(),"Pitch control is not keyboard focusable");
        check(raw(*processor,"panelSpring") == 1 && raw(*processor,"panelPitch") == 0,"Spring bend must be the default");
        ParameterGestureTrace pitchTrace(parameter(*processor,"panelPitch"));

        // A release outside the control must centre the complete 14-bit bend.
        pitch->mouseDown(mouse(*pitch,15,true));
        pitch->mouseDrag(mouse(*pitch,pitch->getWidth() - 10.0f,true));
        check(raw(*processor,"panelPitch") != 0,"Pointer drag did not bend pitch");
        pitch->mouseUp(mouse(*pitch,pitch->getWidth() + 70.0f));
        check(raw(*processor,"panelPitch") == 0,"Outside pointer release left spring pitch bent");
        check(pitchTrace.completedAt(0),"Spring pointer return was outside the host automation gesture");
        // A musician can release a played note while still holding the bend.
        pitchTrace.clear();
        pitch->mouseDown(mouse(*pitch,15,true));
        pitch->mouseDrag(mouse(*pitch,pitch->getWidth() * 0.75f,true));
        const auto heldPitch = raw(*processor,"panelPitch");
        pitch->keyPressed(juce::KeyPress('a')); pitch->keyStateChanged(false);
        check(raw(*processor,"panelPitch") == heldPitch && heldPitch != 0,
              "An unrelated key release interrupted a held pointer bend");
        pitch->keyPressed(juce::KeyPress(juce::KeyPress::rightKey));
        const auto adjustedPitch = raw(*processor,"panelPitch");
        pitch->keyStateChanged(false);
        check(raw(*processor,"panelPitch") == adjustedPitch && adjustedPitch != 0,
              "A pitch key release interrupted a held pointer bend");
        pitch->mouseUp(mouse(*pitch,pitch->getWidth() + 70.0f));
        check(pitchTrace.completedAt(0),"Combined pointer/key bend unbalanced the host automation gesture");
        pitchTrace.clear();
        check(pitch->keyPressed(juce::KeyPress(juce::KeyPress::rightKey)),"Pitch arrow key was not handled");
        check(raw(*processor,"panelPitch") != 0,"Keyboard pitch did not move");
        pitch->keyStateChanged(false);
        check(raw(*processor,"panelPitch") == 0,"Keyboard release left spring pitch bent");
        check(pitchTrace.completedAt(0),"Spring keyboard return was outside the host automation gesture");
        juce::MouseWheelDetails wheel{}; wheel.deltaY = 0.4f;
        pitch->setValue(4096,juce::sendNotificationSync);
        pitch->focusLost(juce::Component::focusChangedDirectly);
        check(raw(*processor,"panelPitch") == 0,"Lost focus left spring pitch bent");
        set(*processor,"panelSpring",0);
        pitch->setValue(-4096,juce::sendNotificationSync);
        pitch->mouseUp(mouse(*pitch,50)); pitch->keyStateChanged(false);
        pitch->focusLost(juce::Component::focusChangedDirectly);
        check(raw(*processor,"panelPitch") == -4096,"Keep mode lost its held position");
        pitchTrace.clear();
        pitch->keyPressed(juce::KeyPress(juce::KeyPress::rightKey));
        const auto keptKeyboardPitch = raw(*processor,"panelPitch");
        pitch->keyStateChanged(false);
        check(raw(*processor,"panelPitch") == keptKeyboardPitch && pitchTrace.completedAt(keptKeyboardPitch),
              "Keep keyboard input lost its value or host gesture completion");

        pedal->mouseDown(mouse(*pedal,15,true)); check(pedal->getToggleState(),"Pointer sustain did not hold");
        pedal->mouseUp(mouse(*pedal,15)); check(!pedal->getToggleState(),"Momentary sustain did not release");
        pedal->mouseDown(mouse(*pedal,15,true)); pedal->mouseDrag(mouse(*pedal,70,true));
        pedal->mouseUp(mouse(*pedal,70)); check(pedal->getToggleState(),"Slide-to-lock sustain did not latch");
        pedal->keyPressed(juce::KeyPress(juce::KeyPress::spaceKey));
        pedal->keyPressed(juce::KeyPress(juce::KeyPress::spaceKey));
        check(!pedal->getToggleState(),"Key autorepeat re-engaged a released sustain lock");
        pedal->keyStateChanged(false);
        pedal->keyPressed(juce::KeyPress(juce::KeyPress::spaceKey));
        check(pedal->getToggleState(),"Keyboard sustain did not hold");
        pedal->keyStateChanged(false); check(!pedal->getToggleState(),"Keyboard sustain did not release");
        pedal->mouseWheelMove(mouse(*pedal,15),wheel); check(pedal->getToggleState(),"Scroll-to-lock sustain failed");
        set(*processor,"panelSpring",1); pitch->setValue(4096,juce::sendNotificationSync);
        editor->setVisible(false);
        check(!pedal->getToggleState() && raw(*processor,"panelPitch") == 0,"Hidden editor retained live sustain or spring bend");
        set(*processor,"panelSpring",0); pitch->setValue(-2048,juce::sendNotificationSync);
        editor->setVisible(true); editor->setVisible(false);
        check(raw(*processor,"panelPitch") == -2048,"Hiding the editor discarded keep mode");

        // DAW project state owns stable settings, never momentary spring pitch.
        set(*processor,"panelSpring",1); set(*processor,"panelPitch",5000);
        set(*processor,"panelLow",48); set(*processor,"panelHigh",84);
        set(*processor,"panelBrightness",73);
        juce::MemoryBlock state; processor->getStateInformation(state);
        check(raw(*processor,"panelPitch") == 5000,"Saving a project altered the live gesture");
        std::unique_ptr<juce::AudioProcessor> recalled(createPluginFilter());
        recalled->setRateAndBufferSizeDetails(48000,512); recalled->prepareToPlay(48000,512);
        recalled->setStateInformation(state.getData(),static_cast<int>(state.getSize()));
        check(raw(*recalled,"panelPitch") == 0 && raw(*recalled,"panelSpring") == 1,"Project recalled transient spring pitch");
        check(raw(*recalled,"panelLow") == 48 && raw(*recalled,"panelHigh") == 84 && raw(*recalled,"panelBrightness") == 73,
              "Project recall lost stable panel settings");
        checkSilent(*recalled);
        set(*processor,"panelSpring",0); set(*processor,"panelPitch",5000);
        processor->getStateInformation(state); recalled->setStateInformation(state.getData(),static_cast<int>(state.getSize()));
        check(raw(*recalled,"panelSpring") == 0 && raw(*recalled,"panelPitch") == 5000,"Project recall lost explicit keep pitch");
        editor->setVisible(true); set(*processor,"panelSpring",1); pitch->setValue(0,juce::sendNotificationSync);
        pitchTrace.clear();
        pitch->keyPressed(juce::KeyPress(juce::KeyPress::rightKey));
        editor->setVisible(false);
        check(raw(*processor,"panelPitch") == 0 && pitchTrace.completedAt(0),
              "Hiding the editor retained a keyboard bend or host gesture");
        editor->setVisible(true);
        pitchTrace.clear();
        pitch->mouseWheelMove(mouse(*pitch,40),wheel);
        check(raw(*processor,"panelPitch") != 0,"Wheel pitch did not move");
        bool wheelReturned = false;
        juce::Timer::callAfterDelay(240,[&] {
            wheelReturned = raw(*processor,"panelPitch") == 0;
            juce::MessageManager::getInstance()->stopDispatchLoop();
        });
        juce::MessageManager::getInstance()->runDispatchLoop();
        check(wheelReturned,"Wheel spring did not return after input ended");
        check(pitchTrace.completedAt(0),"Spring wheel return was outside the host automation gesture");
        pitchTrace.clear();
        pitch->keyPressed(juce::KeyPress(juce::KeyPress::rightKey));
        editor.reset();
        check(raw(*processor,"panelPitch") == 0 && pitchTrace.completedAt(0),
              "Closing the editor retained a keyboard bend or host gesture");
        recalled->releaseResources(); processor->releaseResources();
        std::cout << checks << " native editor spring/keep, sustain, lifecycle and project-state checks pass\n";
        return 0;
    } catch (const std::exception& error) { std::cerr << "FAIL " << error.what() << '\n'; return 1; }
}
