// SPDX-License-Identifier: AGPL-3.0-only
#include <juce_audio_processors/juce_audio_processors.h>
#include "ControllerRouting.h"
#if JUCE_MAC
 #include "MacHardware.h"
#endif

namespace {
using APVTS = juce::AudioProcessorValueTreeState;
constexpr bool touch = TIHULU_TOUCH_BAR != 0;
const juce::StringArray targets {"Modulation (CC1)", "Expression (CC11)", "Filter (CC74)", "Wah (CC4)", "Sustain (CC64)", "Pitch bend"};
const juce::Colour paper {0xff182329}, ink {0xfff6f5ea}, mint {0xffa6e8b7}, gold {0xffffce74};
const auto accent = touch ? mint : gold;
juce::ParameterID id(const char* key) { return {key, 1}; }

APVTS::ParameterLayout makeParameters() {
    APVTS::ParameterLayout layout;
    layout.add(std::make_unique<juce::AudioParameterInt>(id("channel"), "Output channel", 1, 16, 1),
               std::make_unique<juce::AudioParameterChoice>(id("target"), "Controller", targets, touch ? 0 : 1),
               std::make_unique<juce::AudioParameterFloat>(id("position"), "Position", 0.f, 1.f, 0.f));
    if constexpr (touch) {
        layout.add(std::make_unique<juce::AudioParameterInt>(id("root"), "Bottom note", 0, 115, 60));
    } else {
        layout.add(std::make_unique<juce::AudioParameterInt>(id("low"), "Closed angle", 5, 174, 65),
                   std::make_unique<juce::AudioParameterInt>(id("high"), "Open angle", 6, 175, 135),
                   std::make_unique<juce::AudioParameterBool>(id("reverse"), "Reverse pedal", false));
    }
    return layout;
}

class Controller final : public juce::AudioProcessor {
public:
    static BusesProperties buses() {
        if (juce::PluginHostType::getPluginLoadedAs() == wrapperType_AudioUnit) return {};
        return BusesProperties().withInput("Input", juce::AudioChannelSet::stereo(), true)
                                .withOutput("Output", juce::AudioChannelSet::stereo(), true);
    }
    Controller() : juce::AudioProcessor(buses()),
        state(*this, nullptr, touch ? "TihuluTouchBar" : "TihuluLidPedal", makeParameters()),
        channel(state.getRawParameterValue("channel")), target(state.getRawParameterValue("target")),
        position(state.getRawParameterValue("position")), root(touch ? state.getRawParameterValue("root") : nullptr) {}

    const juce::String getName() const override { return JucePlugin_Name; }
    bool acceptsMidi() const override { return true; }
    bool producesMidi() const override { return true; }
    bool isMidiEffect() const override { return wrapperType == wrapperType_AudioUnit; }
    bool hasEditor() const override { return true; }
    juce::AudioProcessorEditor* createEditor() override;
    double getTailLengthSeconds() const override { return 0; }
    int getNumPrograms() override { return 1; }
    int getCurrentProgram() override { return 0; }
    void setCurrentProgram(int) override {}
    const juce::String getProgramName(int) override { return {}; }
    void changeProgramName(int, const juce::String&) override {}
    bool isBusesLayoutSupported(const BusesLayout& layout) const override {
        if (layout.inputBuses.isEmpty() && layout.outputBuses.isEmpty()) return true;
        const auto out = layout.getMainOutputChannelSet();
        return layout.getMainInputChannelSet() == out && (out == juce::AudioChannelSet::mono() || out == juce::AudioChannelSet::stereo());
    }
    void prepareToPlay(double, int) override {
        outgoing.ensureSize(65536);
        lastPosition = position->load();
        cancelLocal();
    }
    void releaseResources() override { cancelLocal(); }
    void getStateInformation(juce::MemoryBlock& data) override {
        if (auto xml = state.copyState().createXml()) copyXmlToBinary(*xml, data);
    }
    void setStateInformation(const void* data, int size) override {
        if (auto xml = getXmlFromBinary(data, size); xml && xml->hasTagName(state.state.getType())) {
            state.replaceState(juce::ValueTree::fromXml(*xml));
            storedPosition.store(position->load());
            restored.fetch_add(1);
            cancelLocal();
        }
    }

    enum Action { keyUp, keyDown, hold, latch, liveLid };
    void post(Action action, int value) { // Sole producer: editor message thread.
        const auto write = writeIndex.load(std::memory_order_relaxed);
        const auto next = (write + 1) % queue.size();
        if (next == readIndex.load(std::memory_order_acquire)) { cancelLocal(); return; }
        queue[write] = { action, value, generation.load() };
        writeIndex.store(next, std::memory_order_release);
    }
    void cancelLocal() { generation.fetch_add(1); }
    void startLid() {
        lidStamp = juce::Time::getMillisecondCounter();
        lidActive = true;
    }
    void lidSample(float pos) {
        if (!lidActive.load()) return;
        lidStamp = juce::Time::getMillisecondCounter();
        post(liveLid, juce::roundToInt(pos * 16383));
    }
    void stopLid() { lidActive = false; cancelLocal(); }
    bool isLidActive() const { return lidActive.load(); }

    void processBlock(juce::AudioBuffer<float>& buffer, juce::MidiBuffer& events) override {
        process(buffer, events, false);
    }
    void processBlockBypassed(juce::AudioBuffer<float>& buffer, juce::MidiBuffer& events) override {
        process(buffer, events, true);
    }

    APVTS state;
private:
    struct Item { Action action; int value; unsigned epoch; };
    std::array<Item, 256> queue {};
    std::atomic<size_t> writeIndex {}, readIndex {};
    std::atomic<unsigned> generation {}, restored {};
    std::atomic<float> storedPosition {};
    std::atomic<bool> lidActive {};
    std::atomic<juce::uint32> lidStamp {};
    unsigned previousEpoch = 0, previousRestore = 0;
    float lastPosition = 0;
    bool wasBypassed = false;
    std::atomic<float>* const channel;
    std::atomic<float>* const target;
    std::atomic<float>* const position;
    std::atomic<float>* const root;
    tihulu::ControllerRouting routing;
    juce::MidiBuffer outgoing;

    void process(juce::AudioBuffer<float>& audio, juce::MidiBuffer& events, bool bypassed) {
        // No input bus in the MIDI FX AU. VST3 returns the original audio.
        for (int i = getTotalNumInputChannels(); i < audio.getNumChannels(); ++i)
            audio.clear(i, 0, audio.getNumSamples());
        if (audio.getNumSamples() <= 0) return;
        outgoing.clear();
        auto send = [this](tihulu::Wire msg) {
            const juce::uint8 bytes[] = {static_cast<juce::uint8>(msg.status), static_cast<juce::uint8>(msg.data1),
                                         static_cast<juce::uint8>(msg.data2)};
            outgoing.addEvent(bytes, 3, 0);
        };
        if (lidActive.load() && (juce::Time::getMillisecondCounter() - lidStamp.load()) > 500u)
            stopLid();
        const auto epoch = generation.load();
        const int ch = static_cast<int>(channel->load()) - 1, t = static_cast<int>(target->load());
        const int bottom = root ? static_cast<int>(root->load()) : 60;
        if (previousEpoch != epoch || bypassed != wasBypassed) routing.release(send);
        previousEpoch = epoch;
        wasBypassed = bypassed;
        routing.configure(ch, t, bottom, send);

        const auto restoredNow = restored.load();
        if (restoredNow != previousRestore) {
            lastPosition = storedPosition.load();
            previousRestore = restoredNow;
        }
        const float requested = position->load();
        if (!bypassed && requested != lastPosition) routing.position(requested, send);
        lastPosition = requested;
        auto read = readIndex.load(std::memory_order_relaxed);
        const auto end = writeIndex.load(std::memory_order_acquire);
        while (read != end) {
            const auto e = queue[read];
            read = (read + 1) % queue.size();
            if (e.epoch != epoch || bypassed) continue;
            switch (e.action) {
                case keyUp: case keyDown: routing.key(e.value, e.action == keyDown, send); break;
                case hold: case latch: routing.pedal(e.action == hold ? 1u : 2u, e.value != 0, send); break;
                case liveLid:
                    if (lidActive.load()) routing.position(static_cast<float>(e.value) / 16383.f, send);
                    break;
            }
        }
        readIndex.store(read, std::memory_order_release);
        for (auto event : events)
            if (routing.host(event.data, event.numBytes))
                outgoing.addEvent(event.data, event.numBytes, event.samplePosition);
        events.swapWith(outgoing);
    }
};

class Keys final : public juce::Component {
public:
    explicit Keys(Controller& p) : proc(p) {
        setTitle("Touch Bar piano");
        setDescription("Press and drag across eight keys.");
        setMouseCursor(juce::MouseCursor::PointingHandCursor);
    }
    void paint(juce::Graphics& g) override {
        auto area = getLocalBounds().toFloat();
        const int bottom = static_cast<int>(proc.state.getRawParameterValue("root")->load());
        for (int i = 0; i < 8; ++i) {
            const auto key = juce::Rectangle<float>(area.getWidth() * i / 8.f, 0, area.getWidth() / 8.f - 2, area.getHeight());
            g.setColour(i == pressed ? mint : ink);
            g.fillRoundedRectangle(key, 4);
            g.setColour(paper);
            g.drawText(juce::MidiMessage::getMidiNoteName(bottom + tihulu::keyOffsets[i], true, true, 4),
                       key.reduced(3, 4).toNearestInt(), juce::Justification::centredBottom);
        }
    }
    void mouseDown(const juce::MouseEvent& e) override { setKey(at(e)); }
    void mouseDrag(const juce::MouseEvent& e) override { setKey(at(e)); }
    void mouseUp(const juce::MouseEvent&) override { setKey(-1); }
    void reset() { setKey(-1); }
private:
    Controller& proc;
    int pressed = -1;
    int at(const juce::MouseEvent& e) const {
        return getLocalBounds().contains(e.getPosition()) ? 8 * e.x / juce::jmax(1, getWidth()) : -1;
    }
    void setKey(int key) {
        if (key == pressed) return;
        if (pressed >= 0) proc.post(Controller::keyUp, pressed);
        pressed = key;
        if (pressed >= 0) proc.post(Controller::keyDown, pressed);
        repaint();
    }
};

class Editor final : public juce::AudioProcessorEditor, private juce::Timer {
public:
    explicit Editor(Controller& p) : AudioProcessorEditor(p), proc(p), keys(p) {
        for (int i = 1; i <= 16; ++i) channel.addItem(juce::String(i), i);
        target.addItemList(targets, 1);
        channel.setTitle("Output channel");
        target.setTitle("Controller");
        addAndMakeVisible(channel); addAndMakeVisible(target);
        channelAttachment = std::make_unique<APVTS::ComboBoxAttachment>(proc.state, "channel", channel);
        targetAttachment = std::make_unique<APVTS::ComboBoxAttachment>(proc.state, "target", target);
        bindSlider(position, "position", "Position", posAttachment);
        addAndMakeVisible(release);
        release.onClick = [this] { releaseAll(); };
        if constexpr (touch) {
            bindSlider(root, "root", "Bottom note", rootAttachment);
            root.onValueChange = [this] { keys.repaint(); };
            addAndMakeVisible(keys);
            addAndMakeVisible(hold); addAndMakeVisible(latch);
            hold.onStateChange = [this] {
                const bool down = hold.isDown();
                if (down != holdDown) { holdDown = down; proc.post(Controller::hold, down ? 1 : 0); }
            };
            latch.setClickingTogglesState(true);
            latch.onClick = [this] { proc.post(Controller::latch, latch.getToggleState() ? 1 : 0); };
           #if JUCE_MAC && TIHULU_TOUCH_BAR
            touchView = tihulu::makeTouchResponder([this](int i, bool down) {
                proc.post(down ? Controller::keyDown : Controller::keyUp, i);
            }, []{});
            anchor.setView(touchView); addAndMakeVisible(anchor);
           #endif
        } else {
            bindSlider(low, "low", "Closed angle", lowAttachment);
            bindSlider(high, "high", "Open angle", highAttachment);
            addAndMakeVisible(reverse);
            reverseAttachment = std::make_unique<APVTS::ButtonAttachment>(proc.state, "reverse", reverse);
           #if JUCE_MAC && !TIHULU_TOUCH_BAR
            addAndMakeVisible(sensor);
            sensor.onClick = [this] {
                if (reader) { stopSensor("Lid sensor stopped."); return; }
                std::string message;
                reader = tihulu::LidReader::open(message);
                status = message;
                if (reader) {
                    proc.startLid(); lastSample = juce::Time::getMillisecondCounter();
                    sensor.setButtonText("Stop lid sensor"); startTimerHz(10);
                }
                repaint();
            };
           #endif
        }
        setSize(550, touch ? 345 : 375);
    }
    ~Editor() override {
        stopTimer();
        #if JUCE_MAC && TIHULU_TOUCH_BAR
         tihulu::removeTouchResponder(touchView);
         anchor.setView(nullptr);
        #endif
        if constexpr (!touch) proc.stopLid();
        proc.cancelLocal();
    }
    void paint(juce::Graphics& g) override {
        g.fillAll(paper);
        g.setColour(accent); g.setFont(juce::FontOptions(25.f, juce::Font::bold));
        g.drawText(touch ? "Touch Bar" : "Lid Pedal", 18, 8, 505, 33, juce::Justification::centredLeft);
        g.setColour(ink); g.setFont(juce::FontOptions(14.f));
        const auto label = [&](const char* text, int y) {
            g.drawText(text, 20, y, 118, 28, juce::Justification::centredLeft);
        };
        label("Controller", 58); label("Position", 94);
        g.drawText("Channel", 359, 58, 60, 28, juce::Justification::centredLeft);
        if constexpr (touch) { label("Bottom note", 132); }
        else { label("Closed angle", 134); label("Open angle", 169); }
        g.setColour(ink.withAlpha(.78f)); g.setFont(juce::FontOptions(13.f));
        g.drawFittedText(status, 20, touch ? 295 : 302, getWidth() - 40, 52, juce::Justification::centredLeft, 3);
    }
    void resized() override {
        target.setBounds(138, 58, 211, 28); channel.setBounds(424, 58, 103, 28);
        position.setBounds(138, 94, 389, 28);
        if constexpr (touch) {
            root.setBounds(138, 132, 202, 28); keys.setBounds(20, 174, 507, 59);
            hold.setBounds(20, 248, 103, 28); latch.setBounds(130, 248, 106, 28);
            release.setBounds(439, 248, 88, 28);
           #if JUCE_MAC && TIHULU_TOUCH_BAR
            anchor.setBounds(241, 248, 192, 28);
           #endif
        } else {
            low.setBounds(138, 134, 389, 28); high.setBounds(138, 169, 389, 28);
            reverse.setBounds(138, 208, 190, 28);
            release.setBounds(439, 254, 88, 28);
           #if JUCE_MAC && !TIHULU_TOUCH_BAR
            sensor.setBounds(20, 254, 171, 28);
           #endif
        }
    }
private:
    using SliderAttachment = APVTS::SliderAttachment;
    Controller& proc;
    Keys keys;
    juce::ComboBox channel, target;
    juce::Slider position, root, low, high;
    juce::TextButton hold {"Hold sustain"}, latch {"Latch sustain"}, release {"Release"};
    juce::ToggleButton reverse {"Reverse lid direction"};
    std::unique_ptr<APVTS::ComboBoxAttachment> channelAttachment, targetAttachment;
    std::unique_ptr<SliderAttachment> posAttachment, rootAttachment, lowAttachment, highAttachment;
    std::unique_ptr<APVTS::ButtonAttachment> reverseAttachment;
    bool holdDown = false;
    juce::String status {"DAW MIDI input passes through. Route the output to an instrument."};
    #if JUCE_MAC && TIHULU_TOUCH_BAR
     juce::NSViewComponent anchor;
     void* touchView = nullptr;
    #endif
    #if JUCE_MAC && !TIHULU_TOUCH_BAR
     std::unique_ptr<tihulu::LidReader> reader;
     juce::TextButton sensor {"Start lid sensor"};
     juce::uint32 lastSample = 0;
     void stopSensor(juce::String reason) {
         stopTimer(); proc.stopLid(); reader.reset();
         sensor.setButtonText("Start lid sensor");
         status = std::move(reason); repaint();
     }
    #endif
    void releaseAll() {
        keys.reset();
        holdDown = false;
        latch.setToggleState(false, juce::dontSendNotification);
        #if JUCE_MAC && !TIHULU_TOUCH_BAR
         if (reader) stopSensor("Lid sensor stopped.");
        #endif
        proc.cancelLocal();
    }
    void timerCallback() override {
        #if JUCE_MAC && !TIHULU_TOUCH_BAR
         if (!reader) return;
         const auto now = juce::Time::getMillisecondCounter();
         const auto angle = reader->degrees();
         const auto receipt = juce::Time::getMillisecondCounter();
         if (!proc.isLidActive() || receipt - lastSample > 500u || receipt - now > 500u) {
             stopSensor("Lid signal lost. Start again after checking the sensor."); return;
         }
         if (!angle) return;
         lastSample = now;
         const float lo = proc.state.getRawParameterValue("low")->load();
         const float hi = proc.state.getRawParameterValue("high")->load();
         if (hi <= lo) { stopSensor("Open angle must exceed closed angle."); return; }
         float pos = juce::jlimit(0.f, 1.f, (static_cast<float>(*angle) - lo) / (hi - lo));
         if (proc.state.getRawParameterValue("reverse")->load() >= .5f) pos = 1.f - pos;
         proc.lidSample(pos);
         status = "Live lid sensor   " + juce::String(*angle) + juce::String::fromUTF8("°   ·   ") + juce::String(juce::roundToInt(pos * 100)) + "%";
         repaint();
        #endif
    }
    void bindSlider(juce::Slider& slider, const char* key, const char* title,
                    std::unique_ptr<SliderAttachment>& attachment) {
        slider.setTitle(title);
        slider.setSliderStyle(juce::Slider::LinearHorizontal);
        slider.setTextBoxStyle(juce::Slider::TextBoxRight, false, 55, 25);
        slider.setColour(juce::Slider::trackColourId, accent);
        addAndMakeVisible(slider);
        attachment = std::make_unique<SliderAttachment>(proc.state, key, slider);
    }
};
juce::AudioProcessorEditor* Controller::createEditor() { return new Editor(*this); }
}
juce::AudioProcessor* JUCE_CALLTYPE createPluginFilter() { return new Controller(); }
