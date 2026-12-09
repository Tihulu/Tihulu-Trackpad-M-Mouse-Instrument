// SPDX-License-Identifier: AGPL-3.0-only
#include <juce_audio_processors/juce_audio_processors.h>
#include "TouchRouting.h"
#include "SwipeGesture.h"
#if JUCE_MAC
 #include "NativeSurface.h"
#endif

namespace {
namespace touch = tihulu::touch;
using State = juce::AudioProcessorValueTreeState;
constexpr bool helper = TIHULU_TOUCH_HELPER != 0;
const juce::StringArray controls {"Off", "Modulation (CC1)", "Expression (CC11)", "Filter (CC74)",
                                 "Wah (CC4)", "Sustain (CC64)", "Pitch bend"};
const juce::Colour background{0xff172726}, field{0xff223b39}, light{0xfff3efe0}, accent{0xff9de4bc};
juce::String utf(const char* s) { return juce::String::fromUTF8(s); }
juce::ParameterID id(const char* name) { return {name, 1}; }

State::ParameterLayout parameters() {
    State::ParameterLayout list;
    list.add(std::make_unique<juce::AudioParameterInt>(id("channel"), "Output channel", 1, 16, 1),
             std::make_unique<juce::AudioParameterChoice>(id("control"), "Touch control", controls, helper ? 2 : 0),
             std::make_unique<juce::AudioParameterChoice>(id("language"), "Language", juce::StringArray{"English", utf("Türkçe")}, 0));
    if constexpr (helper)
        list.add(std::make_unique<juce::AudioParameterChoice>(id("axis"), "Control axis", juce::StringArray{"X", "Y"}, 1));
    else
        list.add(std::make_unique<juce::AudioParameterInt>(id("root"), "Lowest MIDI note", 0, 115, 60));
    return list;
}

class Processor final : public juce::AudioProcessor, private State::Listener {
    static BusesProperties buses() {
        if (juce::PluginHostType::getPluginLoadedAs() == wrapperType_AudioUnit) return {};
        return BusesProperties().withInput("Input", juce::AudioChannelSet::stereo(), true)
                                .withOutput("Output", juce::AudioChannelSet::stereo(), true);
    }
public:
    Processor() : AudioProcessor(buses()), state(*this, nullptr, helper ? "TouchHelper" : "TouchInstrument", parameters()),
        channel(state.getRawParameterValue("channel")), control(state.getRawParameterValue("control")),
        setting(state.getRawParameterValue(helper ? "axis" : "root")) {
        for (auto key : {"channel", "control", helper ? "axis" : "root"}) state.addParameterListener(key, this);
    }
    ~Processor() override {
        for (auto key : {"channel", "control", helper ? "axis" : "root"}) state.removeParameterListener(key, this);
    }
    const juce::String getName() const override { return JucePlugin_Name; }
    bool acceptsMidi() const override { return true; }
    bool producesMidi() const override { return true; }
    bool isMidiEffect() const override { return wrapperType == wrapperType_AudioUnit; }
    bool hasEditor() const override { return true; }
    juce::AudioProcessorEditor* createEditor() override;
    double getTailLengthSeconds() const override { return 0.; }
    int getNumPrograms() override { return 1; }
    int getCurrentProgram() override { return 0; }
    void setCurrentProgram(int) override {}
    const juce::String getProgramName(int) override { return "Default"; }
    void changeProgramName(int, const juce::String&) override {}
    bool isBusesLayoutSupported(const BusesLayout& layout) const override {
        if (layout.inputBuses.isEmpty() && layout.outputBuses.isEmpty()) return true;
        const auto output = layout.getMainOutputChannelSet();
        return layout.getMainInputChannelSet() == output
            && (output == juce::AudioChannelSet::mono() || output == juce::AudioChannelSet::stereo());
    }
    void prepareToPlay(double, int) override {
        output.ensureSize(65536);
        newStream = true;
        wasPlaying = false;
        cancel();
    }
    void releaseResources() override { cancel(); }
    void reset() override { cancel(); }
    void getStateInformation(juce::MemoryBlock& block) override {
        if (auto xml = state.copyState().createXml()) copyXmlToBinary(*xml, block);
    }
    void setStateInformation(const void* data, int size) override {
        if (auto xml = getXmlFromBinary(data, size); xml && xml->hasTagName(state.state.getType())) {
            const juce::ScopedLock lock(stateLock);
            recalling.store(true);
            cancel();
            state.replaceState(juce::ValueTree::fromXml(*xml));
            cancel();
            recalling.store(false);
        }
    }

    unsigned revision() const { return epoch.load(); }
    void cancel() { swipeDeadline.store(0); epoch.fetch_add(1); }
    void trackSwipe(touch::Phase phase) {
        swipeDeadline.store(phase == touch::Phase::end ? 0 : touch::SwipeGesture::now() + touch::SwipeGesture::idleMillis);
    }
    // Only the editor message thread produces events. Overflow cancels every
    // pending edge so loss of an individual release cannot strand a note.
    void post(touch::Event event) {
        const auto tag = revision();
        if (recalling.load() || bypass.load()) return;
        const auto index = writeIndex.load(std::memory_order_relaxed);
        const auto next = (index + 1) % queue.size();
        if (next == readIndex.load(std::memory_order_acquire)) { cancel(); return; }
        queue[index] = {event, tag};
        writeIndex.store(next, std::memory_order_release);
    }
    void processBlock(juce::AudioBuffer<float>& audio, juce::MidiBuffer& midi) override { process(audio, midi, false); }
    void processBlockBypassed(juce::AudioBuffer<float>& audio, juce::MidiBuffer& midi) override { process(audio, midi, true); }
    State state;
private:
    void parameterChanged(const juce::String&, float) override { cancel(); }
    struct Item { touch::Event event {}; unsigned tag = 0; };
    std::array<Item, 512> queue {};
    std::atomic<size_t> readIndex {}, writeIndex {};
    std::atomic<unsigned> epoch {};
    std::atomic<int64_t> swipeDeadline {};
    std::atomic<bool> recalling {}, bypass {};
    juce::CriticalSection stateLock;
    unsigned previousEpoch = 0;
    bool newStream = true, wasPlaying = false;
    std::atomic<float> *const channel, *const control, *const setting;
    touch::Routing routing;
    juce::MidiBuffer output;

    void process(juce::AudioBuffer<float>& audio, juce::MidiBuffer& midi, bool bypassed) {
        for (int i = getTotalNumInputChannels(); i < audio.getNumChannels(); ++i)
            audio.clear(i, 0, audio.getNumSamples());
        if (audio.getNumSamples() == 0) return;
        if (bypass.exchange(bypassed) != bypassed) cancel();
        if (auto* playhead = getPlayHead()) {
            if (const auto time = playhead->getPosition()) {
                if (wasPlaying && !time->getIsPlaying()) cancel();
                wasPlaying = time->getIsPlaying();
            }
        }
        output.clear();
        int offset = 0;
        auto send = [&](tihulu::Wire m) {
            const juce::uint8 bytes[] {static_cast<juce::uint8>(m.status), static_cast<juce::uint8>(m.data1),
                                       static_cast<juce::uint8>(m.data2)};
            output.addEvent(bytes, 3, offset);
        };
        const auto tag = revision();
        if (tag != previousEpoch || newStream) routing.release(send);
        if (newStream) { routing.resetUpstream(); newStream = false; }
        previousEpoch = tag;
        const int chosen = static_cast<int>(setting->load());
        const int mappedChannel = static_cast<int>(channel->load()) - 1;
        routing.configure({mappedChannel, helper ? 60 : chosen,
                           static_cast<int>(control->load()) - 1, !helper, !helper || chosen == 1}, send);
        const bool accept = !bypassed && !recalling.load() && tag == revision();
        auto index = readIndex.load(std::memory_order_relaxed);
        const auto end = writeIndex.load(std::memory_order_acquire);
        while (index != end) {
            const auto& item = queue[index];
            if (accept && item.tag == tag) routing.apply(item.event, send);
            index = (index + 1) % queue.size();
        }
        readIndex.store(index, std::memory_order_release);
        auto deadline = swipeDeadline.load();
        if (deadline != 0 && touch::SwipeGesture::now() >= deadline && swipeDeadline.compare_exchange_strong(deadline, 0))
            routing.apply({touch::Phase::end, 0}, send);
        for (auto e : midi) {
            offset = e.samplePosition;
            if (e.numBytes == 3 && e.data[0] == (0xb0 | mappedChannel)
                && (e.data[1] == 120 || e.data[1] == 121 || e.data[1] == 123)) cancel();
            if (routing.host(e.data, e.numBytes, send)) output.addEvent(e.data, e.numBytes, offset);
        }
        midi.swapWith(output);
    }
};

class Pad final : public juce::Component {
public:
    explicit Pad(Processor& p) : processor(p) {
        setComponentID("performance-pad");
        setTitle(helper ? "MIDI Helper control surface" : "Touch Instrument keyboard");
        setMouseCursor(juce::MouseCursor::CrosshairCursor);
    }
    void gesture(touch::Event event) {
        processor.post(event);
        if (event.slot < 0 || event.slot >= touch::Routing::maxContacts) return;
        auto& dot = dots[static_cast<size_t>(event.slot)];
        if (event.phase == touch::Phase::begin || (event.phase == touch::Phase::move && dot.active))
            dot = {true, event.x, event.y};
        if (event.phase == touch::Phase::end) dot = {};
        repaint();
    }
    void clearTouches() { dots = {}; repaint(); }
    void paint(juce::Graphics& g) override {
        const auto bounds = getLocalBounds().toFloat();
        g.setColour(field); g.fillRoundedRectangle(bounds, 6);
        if constexpr (!helper) {
            const auto width = bounds.getWidth() / 8;
            const int root = static_cast<int>(processor.state.getRawParameterValue("root")->load());
            for (int key = 0; key < 8; ++key) {
                const auto x = width * key;
                if (key > 0) { g.setColour(light.withAlpha(.25f)); g.drawVerticalLine(juce::roundToInt(x), 0.f, bounds.getHeight()); }
                g.setColour(light);
                g.drawText(juce::MidiMessage::getMidiNoteName(root + tihulu::keyOffsets[key], true, true, 4),
                           juce::Rectangle<float>{x, bounds.getHeight() - 34, width, 28}, juce::Justification::centred);
            }
        } else {
            const bool vertical = processor.state.getRawParameterValue("axis")->load() > .5f;
            g.setColour(light.withAlpha(.7f));
            const bool bend = processor.state.getRawParameterValue("control")->load() == 6.f;
            const auto upper = bend ? "16383" : "127";
            g.drawText(vertical ? upper : "0", 8, 6, 40, 20, juce::Justification::centredLeft);
            g.drawText(vertical ? "0" : upper, vertical ? 8 : getWidth() - 48,
                       vertical ? getHeight() - 27 : 6, 40, 20, juce::Justification::centredLeft);
        }
        for (const auto& dot : dots) {
            if (dot.active) {
                g.setColour(accent);
                g.fillEllipse(juce::jlimit(6.f, bounds.getWidth()-6, dot.x*bounds.getWidth())-6,
                              juce::jlimit(6.f, bounds.getHeight()-6, (1-dot.y)*bounds.getHeight())-6, 12, 12);
            }
        }
    }
    void mouseDown(const juce::MouseEvent& e) override { pointer(e, touch::Phase::begin); }
    void mouseDrag(const juce::MouseEvent& e) override { pointer(e, touch::Phase::move); }
    void mouseUp(const juce::MouseEvent& e) override { pointer(e, touch::Phase::end); }
private:
    Processor& processor;
    struct Dot { bool active = false; float x = 0, y = 0; };
    std::array<Dot, touch::Routing::maxContacts> dots {};
    void pointer(const juce::MouseEvent& e, touch::Phase phase) {
        gesture({phase, e.source.getIndex(), juce::jlimit(0.f, 1.f, e.position.x/std::max(1,getWidth())),
                 juce::jlimit(0.f, 1.f, 1.f-e.position.y/std::max(1,getHeight()))});
    }
};

class Editor final : public juce::AudioProcessorEditor, private juce::Timer {
public:
    explicit Editor(Processor& p) : AudioProcessorEditor(p), processor(p), pad(p) {
        for (auto* c : std::initializer_list<juce::Component*>{&channel, &control, &language, &pad,
                                                              &hold, &lock, &panic}) addAndMakeVisible(*c);
        channel.setTitle("MIDI channel"); control.setTitle("MIDI controller"); language.setTitle("Language");
        for (int i = 1; i <= 16; ++i) channel.addItem(juce::String(i), i);
        control.addItemList(controls, 1);
        language.addItemList({"English", utf("Türkçe")}, 1);
        bind(channelAttachment, "channel", channel);
        bind(controlAttachment, "control", control);
        bind(languageAttachment, "language", language);
        if constexpr (helper) {
            addAndMakeVisible(axis); axis.addItemList({"X", "Y"}, 1);
            axis.setTitle("Control axis"); bind(axisAttachment, "axis", axis);
        } else {
            addAndMakeVisible(root); root.setRange(0, 115, 1);
            root.setTitle("Lowest MIDI note");
            root.setSliderStyle(juce::Slider::IncDecButtons);
            root.setTextBoxStyle(juce::Slider::TextBoxLeft, false, 44, 26);
            rootAttachment = std::make_unique<State::SliderAttachment>(p.state, "root", root);
        }
        hold.onStateChange = [this] {
            const bool down = hold.isDown();
            if (down != holding) { holding = down; processor.post({touch::Phase::hold, down ? 1 : 0}); }
        };
        lock.setClickingTogglesState(true);
        lock.onClick = [this] { processor.post({touch::Phase::lock, lock.getToggleState() ? 1 : 0}); };
        panic.onClick = [this] { processor.cancel(); sync(); };
       #if JUCE_MAC
        addAndMakeVisible(native);
        native.setTitle("Touch input mode");
        native.addItem("Pointer / click-drag", 1);
        native.addItem("Trackpad finger contacts", 2);
        native.addItem("Magic Mouse swipe", 3);
        native.setSelectedId(1, juce::dontSendNotification);
        native.onChange = [this] {
            processor.cancel(); sync(); detach();
            if (native.getSelectedId() > 1) {
                const bool swipe = native.getSelectedId() == 3;
                nativeView = touch::makeNativeSurface(swipe, {
                    [this, swipe](touch::Event e) {
                        if (swipe) processor.trackSwipe(e.phase);
                        pad.gesture(e);
                    },
                    [this] { processor.cancel(); sync(); }
                });
                overlay.setView(nativeView); addAndMakeVisible(overlay); resized();
            }
            translate();
        };
       #endif
        sync(); translate();
        setSize(615, 400); startTimerHz(20);
    }
    ~Editor() override {
        stopTimer();
       #if JUCE_MAC
        detach();
       #endif
        processor.cancel();
    }
    void paint(juce::Graphics& g) override {
        g.fillAll(background);
        g.setColour(accent); g.setFont(juce::FontOptions(24.f, juce::Font::bold));
        g.drawText(helper ? "Tihulu MIDI Helper" : "Tihulu Touch Instrument", 16, 10, 450, 38, juce::Justification::centredLeft);
        g.setColour(light); g.setFont(juce::FontOptions(14.f));
        g.drawFittedText(helper ? tr("Play a MIDI keyboard through this FX. Drag on the pad to shape its sound.",
                                    "MIDI klavyeni bu efektten geçir. Sesi değiştirmek için yüzeyde sürükle.")
                                : tr("Place this MIDI FX before an instrument. Play the eight notes on the pad.",
                                    "Bu MIDI efektini bir enstrümanın önüne ekle. Yüzeydeki sekiz notayı çal."),
                         18, 51, getWidth()-36, 36, juce::Justification::centredLeft, 2);
        g.drawText(tr("Channel", "Kanal"), 18, 92, 63, 26, juce::Justification::centredLeft);
        g.drawText(helper ? tr("Axis", "Eksen") : tr("Lowest", "Alt nota"), 165, 92, 65, 26, juce::Justification::centredLeft);
        g.drawText(helper ? tr("Control", "Kontrol") : tr("Y axis", "Y ekseni"), 357, 92, 65, 26, juce::Justification::centredLeft);
        auto hint = tr("Pointer mode: click and drag with a trackpad, Magic Mouse or mouse.",
                       "İşaretçi modu: Trackpad, Magic Mouse veya fareyle tıklayıp sürükle.");
       #if JUCE_MAC
        if (native.getSelectedId() == 2)
            hint = tr("Keep this window active and the pointer over the pad. Lift, then touch the trackpad.",
                      "Bu pencere etkin ve işaretçi yüzeyin üzerindeyken parmaklarını kaldırıp trackpad’e dokun.");
        if (native.getSelectedId() == 3)
            hint = tr("Keep the pointer over the pad. Swipe on Magic Mouse to move from the last position. Lift to release.",
                      "İşaretçiyi yüzeyin üzerinde tut. Magic Mouse üzerinde kaydırarak son konumdan ilerle. Bırakmak için parmağını kaldır.");
       #endif
        g.drawFittedText(hint, 18, 348, getWidth()-36, 44, juce::Justification::centredLeft, 2);
    }
    void resized() override {
        language.setBounds(478, 15, 117, 29);
        channel.setBounds(81, 92, 66, 27); root.setBounds(226, 92, 105, 27); axis.setBounds(226, 92, 105, 27);
        control.setBounds(421, 92, 174, 27);
        pad.setBounds(18, 132, getWidth()-36, 164);
        hold.setBounds(18, 308, 110, 30); lock.setBounds(135, 308, 112, 30);
        panic.setBounds(500, 308, 95, 30);
       #if JUCE_MAC
        native.setBounds(254, 308, 235, 30); overlay.setBounds(pad.getBounds());
       #endif
    }
private:
    using Attachment = State::ComboBoxAttachment;
    Processor& processor;
    Pad pad;
    juce::ComboBox channel, control, axis, language;
    juce::Slider root;
    juce::TextButton hold, lock, panic;
    std::unique_ptr<Attachment> channelAttachment, controlAttachment, axisAttachment, languageAttachment;
    std::unique_ptr<State::SliderAttachment> rootAttachment;
    unsigned seen = 0;
    bool holding = false, turkish = false, wasActive = false;
   #if JUCE_MAC
    juce::ComboBox native;
    juce::NSViewComponent overlay;
    void* nativeView = nullptr;
    void detach() {
        if (!nativeView) return;
        overlay.setView(nullptr); overlay.setVisible(false);
        touch::destroyNativeSurface(nativeView); nativeView = nullptr;
    }
   #endif
    void bind(std::unique_ptr<Attachment>& a, const char* key, juce::ComboBox& box) {
        a = std::make_unique<Attachment>(processor.state, key, box);
    }
    juce::String tr(const char* en, const char* tur) const { return utf(turkish ? tur : en); }
    void sync() {
        seen = processor.revision();
        holding = false; lock.setToggleState(false, juce::dontSendNotification);
       #if JUCE_MAC
        if (nativeView) touch::resetNativeSurface(nativeView);
       #endif
        pad.clearTouches();
    }
    void translate() {
        turkish = processor.state.getRawParameterValue("language")->load() > .5f;
        hold.setButtonText(tr("Hold sustain", "Sustain basılı"));
        lock.setButtonText(tr("Lock sustain", "Sustain kilidi"));
        panic.setButtonText(tr("Release all", "Tümünü bırak"));
        const juce::StringArray local {utf("Kapalı"), utf("Modülasyon (CC1)"), utf("İfade (CC11)"),
                                      "Filtre (CC74)", "Wah (CC4)", "Sustain (CC64)", utf("Perde bükme")};
        const int chosenControl = control.getSelectedId();
        for (int i = 0; i < controls.size(); ++i) control.changeItemText(i+1, turkish ? local[i] : controls[i]);
        control.setSelectedId(chosenControl, juce::dontSendNotification);
       #if JUCE_MAC
        const int chosenInput = native.getSelectedId();
        native.changeItemText(1, tr("Pointer / click-drag", "İşaretçi / tıkla-sürükle"));
        native.changeItemText(2, tr("Trackpad finger contacts", "Trackpad parmak temasları"));
        native.changeItemText(3, tr("Magic Mouse swipe", "Magic Mouse kaydırma"));
        native.setSelectedId(chosenInput, juce::dontSendNotification);
       #endif
        repaint(); pad.repaint();
    }
    void timerCallback() override {
        const bool active = isShowing() && juce::Process::isForegroundProcess();
        if (!active && wasActive) processor.cancel();
        wasActive = active;
        if (seen != processor.revision()) sync();
       #if JUCE_MAC
        if (nativeView) touch::tickNativeSurface(nativeView);
       #endif
        if (turkish != (processor.state.getRawParameterValue("language")->load() > .5f)) translate();
    }
};
juce::AudioProcessorEditor* Processor::createEditor() { return new Editor(*this); }
}
juce::AudioProcessor* JUCE_CALLTYPE createPluginFilter() { return new Processor(); }
