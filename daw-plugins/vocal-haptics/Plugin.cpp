// SPDX-License-Identifier: AGPL-3.0-only
#include <juce_audio_processors/juce_audio_processors.h>
#include "../dictation/DictationField.h"
#include "Motor.h"

namespace {
using namespace tihulu::vocal;
using Parameters = juce::AudioProcessorValueTreeState;
const juce::StringArray modes {"Words", "Notes", "Words + Notes"};
Parameters::ParameterLayout parameters() {
    Parameters::ParameterLayout p;
    const auto id = [](const char* name) { return juce::ParameterID(name, 1); };
    p.add(std::make_unique<juce::AudioParameterChoice>(id("mode"), "Taptic source", modes, 2),
          std::make_unique<juce::AudioParameterInt>(id("channel"), "MIDI channel (0 = all)", 0, 16, 0),
          std::make_unique<juce::AudioParameterInt>(id("syllableMs"), "Syllable duration (ms)", 100, 1200, 280),
          std::make_unique<juce::AudioParameterBool>(id("voice"), "Audible voice", true));
    return p;
}

class VocalProcessor final : public juce::AudioProcessor {
public:
    VocalProcessor() : AudioProcessor(BusesProperties().withOutput("Output", juce::AudioChannelSet::stereo(), true)) {
        setLyrics(juce::String::fromUTF8("Merhaba"));
    }
    const juce::String getName() const override { return JucePlugin_Name; }
    bool acceptsMidi() const override { return true; }
    bool producesMidi() const override { return false; }
    bool isMidiEffect() const override { return false; }
    bool hasEditor() const override { return true; }
    juce::AudioProcessorEditor* createEditor() override;
    bool isBusesLayoutSupported(const BusesLayout& layout) const override {
        const auto out = layout.getMainOutputChannelSet();
        return out == juce::AudioChannelSet::mono() || out == juce::AudioChannelSet::stereo();
    }
    int getNumPrograms() override { return 1; }
    int getCurrentProgram() override { return 0; }
    void setCurrentProgram(int) override {}
    const juce::String getProgramName(int) override { return {}; }
    void changeProgramName(int, const juce::String&) override {}
    double getTailLengthSeconds() const override { return 0.18; }
    void prepareToPlay(double rate, int) override {
        performance.prepare(rate);
        stop();
        playing = false;
    }
    void releaseResources() override { stop(); }
    void reset() override { stop(); }
    void setLyrics(juce::String value) {
        value = value.substring(0, 4096);
        const auto newPhrase = tihulu::voice::makePhrase(value.toRawUTF8());
        const juce::ScopedLock textGuard(textLock);
        if (value == lyrics) return;
        lyrics = std::move(value);
        // Only the small compiled phrase is shared with the audio processor.
        const juce::SpinLock::ScopedLockType guard(phraseLock);
        pendingPhrase = newPhrase;
        playable.store(newPhrase.count != 0);
        ++textRevision;
    }
    juce::String getLyrics() const { const juce::ScopedLock guard(textLock); return lyrics; }
    void playText() { preview.store(true); }
    void stop() { preview.store(false); ++cancelled; motor.clear(); }
    void getStateInformation(juce::MemoryBlock& block) override {
        auto copy = state.copyState();
        copy.setProperty("lyrics", getLyrics(), nullptr);
        copy.setProperty("turkish", turkish.load(), nullptr);
        if (auto xml = copy.createXml()) copyXmlToBinary(*xml, block);
    }
    void setStateInformation(const void* ptr, int bytes) override {
        if (auto xml = getXmlFromBinary(ptr, bytes); xml && xml->hasTagName(state.state.getType())) {
            auto restored = juce::ValueTree::fromXml(*xml);
            motor.disarm();
            stop();
            turkish.store(bool(restored.getProperty("turkish", false)));
            setLyrics(restored.getProperty("lyrics", "Merhaba").toString());
            state.replaceState(restored);
        }
    }
    void processBlockBypassed(juce::AudioBuffer<float>& audio, juce::MidiBuffer& midi) override {
        audio.clear(); midi.clear();
        stop();
        displayCue.store(0); displaySyllable.store(-1);
    }
    void processBlock(juce::AudioBuffer<float>& audio, juce::MidiBuffer& midi) override {
        juce::ScopedNoDenormals noDenormals;
        audio.clear();
        const int length = audio.getNumSamples();
        if (auto* head = getPlayHead()) {
            if (const auto time = head->getPosition()) {
                const bool nowPlaying = time->getIsPlaying();
                if (playing && !nowPlaying) stop();
                playing = nowPlaying;
            }
        }
        if (const auto epoch = cancelled.load(); previousCancel != epoch) {
            performance.stop();
            previousCancel = epoch;
        }
        if (textRevision.load() != applied) {
            const juce::SpinLock::ScopedTryLockType guard(phraseLock);
            if (guard.isLocked()) {
                performance.setPhrase(pendingPhrase);
                motor.clear();
                applied = textRevision.load();
            }
        }
        const auto source = static_cast<Mode>(std::clamp(int(mode->load()), 0, 2));
        const auto listen = int(channel->load());
        if (source != previousMode || listen != previousChannel) motor.clear();
        previousMode = source;
        previousChannel = listen;
        performance.configure(source, listen, int(duration->load()));
        unsigned lastOnset = performance.attacks();
        std::uint32_t hit = 0;
        const auto observeAttack = [&] {
            if (lastOnset != performance.attacks()) {
                lastOnset = performance.attacks();
                hit = performance.cue().pack();
            }
        };
        if (preview.exchange(false)) { performance.playText(); observeAttack(); }
        const bool audible = voice->load() >= 0.5f;
        int offset = 0;
        auto* left = audio.getNumChannels() > 0 ? audio.getWritePointer(0) : nullptr;
        auto* right = audio.getNumChannels() > 1 ? audio.getWritePointer(1) : nullptr;
        const auto renderTo = [&](int end) {
            for (; offset < end; ++offset) {
                const float v = performance.sample();
                if (audible && left) left[offset] = v;
                if (audible && right) right[offset] = v;
            }
            observeAttack();
        };
        for (auto event : midi) {
            renderTo(std::clamp(event.samplePosition, offset, length));
            performance.midi(event.data, event.numBytes);
            observeAttack();
            // The worker also keeps a short attack for notes that end within a block.
            // A controller change on that voice must apply to the pending impulse.
            if (event.numBytes >= 3 && (event.data[0] & 0xf0) == 0xb0 &&
                (event.data[0] & 15) == performance.expressionChannel() &&
                (event.data[1] == 11 || event.data[1] == 121)) {
                motor.clear();
                if (hit) hit = performance.cue().pack();
            }
            // Panic received after an attack in the same block cancels its pending impulse.
            if (event.numBytes && (event.data[0] == 0xff ||
                (event.numBytes >= 3 && (event.data[0] & 0xf0) == 0xb0 &&
                 (event.data[1] == 120 || event.data[1] == 123))) && !performance.cue().velocity) {
                hit = 0;
                motor.clear();
            }
        }
        renderTo(length);
        midi.clear(); // Instrument owns its output; it doesn't feed note events back to its input.
        const auto cue = performance.cue().pack();
        displayCue.store(cue);
        displaySyllable.store(performance.syllable());
        if (!isNonRealtime() && cancelled.load() == previousCancel) motor.publish(cue, hit);
        else motor.clear();
    }

    Parameters state {*this, nullptr, "TihuluVocalHaptics", parameters()};
    Motor motor;
    std::atomic<bool> turkish {false}, playable {false};
    std::atomic<unsigned> textRevision {0};
    std::atomic<std::uint32_t> displayCue {0};
    std::atomic<int> displaySyllable {-1};
private:
    std::atomic<float>* const mode = state.getRawParameterValue("mode");
    std::atomic<float>* const channel = state.getRawParameterValue("channel");
    std::atomic<float>* const duration = state.getRawParameterValue("syllableMs");
    std::atomic<float>* const voice = state.getRawParameterValue("voice");
    mutable juce::CriticalSection textLock;
    juce::String lyrics;
    juce::SpinLock phraseLock;
    Phrase pendingPhrase;
    std::atomic<unsigned> cancelled {0};
    std::atomic<bool> preview {false};
    unsigned applied = 0, previousCancel = 0;
    bool playing = false;
    Mode previousMode = Mode::together;
    int previousChannel = 0;
    Performance performance;
};

class VocalEditor final : public juce::AudioProcessorEditor, private juce::Timer {
public:
    explicit VocalEditor(VocalProcessor& p) : AudioProcessorEditor(p), processor(p) {
        for (auto* c : std::initializer_list<juce::Component*>{
                 &language, &heading, &mode, &channel, &modeLabel, &channelLabel, &duration, &durationLabel,
                 &voice, &textLabel, &field, &play, &stop, &copy, &instructions, &status, &monitor}) addAndMakeVisible(c);
       #if JUCE_MAC
        addAndMakeVisible(arm);
        addAndMakeVisible(dictate);
        dictate.onClick = [this] { field.focusForInput(); };
        arm.onClick = [this] {
            if (processor.motor.requested()) processor.motor.disarm();
            else processor.motor.arm();
            updateStatus();
        };
       #endif
        heading.setText("Tihulu Vocal Haptics", juce::dontSendNotification);
        heading.setFont(juce::FontOptions(25, juce::Font::bold));
        heading.setColour(juce::Label::textColourId, juce::Colour(0xffabe0bf));
        language.onClick = [this] {
            processor.turkish.store(!processor.turkish.load());
            setLanguage();
        };
        for (int i = 0; i <= 16; ++i) channel.addItem(i == 0 ? "All" : juce::String(i), i + 1);
        mode.addItemList(modes, 1);
        mode.setTitle("Taptic source"); channel.setTitle("MIDI channel");
        auto* channelParameter = processor.state.getParameter("channel");
        channel.onChange = [this, channelParameter] {
            const auto v = float(channel.getSelectedId() - 1);
            channelParameter->beginChangeGesture();
            channelParameter->setValueNotifyingHost(channelParameter->convertTo0to1(v));
            channelParameter->endChangeGesture();
        };
        modeAttachment = std::make_unique<Parameters::ComboBoxAttachment>(processor.state, "mode", mode);
        duration.setSliderStyle(juce::Slider::LinearHorizontal);
        duration.setTextBoxStyle(juce::Slider::TextBoxRight, false, 76, 24);
        duration.setTextValueSuffix(" ms");
        durationAttachment = std::make_unique<Parameters::SliderAttachment>(processor.state, "syllableMs", duration);
        voiceAttachment = std::make_unique<Parameters::ButtonAttachment>(processor.state, "voice", voice);
        revision = processor.textRevision.load();
        field.setText(processor.getLyrics());
        field.onChange = [this] {
            processor.setLyrics(field.getText());
            revision = processor.textRevision.load();
        };
        play.onClick = [this] { processor.playText(); };
        stop.onClick = [this] { processor.stop(); };
        copy.onClick = [this] { juce::SystemClipboard::copyTextToClipboard(field.getText()); };
        setLanguage();
        updateStatus();
        setSize(620, 480);
        startTimerHz(12);
    }
    ~VocalEditor() override { stopTimer(); field.onChange = {}; }
    void paint(juce::Graphics& g) override { g.fillAll(juce::Colour(0xff172427)); }
    void resized() override {
        auto box = getLocalBounds().reduced(18, 12);
        auto row = box.removeFromTop(36);
        language.setBounds(row.removeFromRight(76).reduced(0, 3));
        heading.setBounds(row);
        box.removeFromTop(8);
        row = box.removeFromTop(32);
        modeLabel.setBounds(row.removeFromLeft(100));
        mode.setBounds(row.removeFromLeft(180).reduced(0, 2));
        row.removeFromLeft(16);
        channelLabel.setBounds(row.removeFromLeft(98));
        channel.setBounds(row.reduced(0, 2));
        row = box.removeFromTop(37);
        durationLabel.setBounds(row.removeFromLeft(120)); duration.setBounds(row.removeFromLeft(230));
        voice.setBounds(row);
        textLabel.setBounds(box.removeFromTop(24));
        field.setBounds(box.removeFromTop(81));
        box.removeFromTop(6);
        row = box.removeFromTop(31);
       #if JUCE_MAC
        dictate.setBounds(row.removeFromLeft(155).reduced(2, 0));
       #endif
        copy.setBounds(row.removeFromLeft(105).reduced(2, 0));
        play.setBounds(row.removeFromLeft(138).reduced(2, 0));
        stop.setBounds(row.removeFromLeft(92).reduced(2, 0));
        instructions.setBounds(box.removeFromTop(62));
       #if JUCE_MAC
        arm.setBounds(box.removeFromTop(30).removeFromLeft(220));
       #endif
        status.setBounds(box.removeFromTop(50));
        monitor.setBounds(box.removeFromTop(30));
    }
private:
    VocalProcessor& processor;
    tihulu::voice::DictationField field;
    juce::Label heading, modeLabel, channelLabel, durationLabel, textLabel, instructions, status, monitor;
    juce::ComboBox mode, channel;
    juce::Slider duration;
    juce::ToggleButton voice;
    juce::TextButton language, play, stop, copy, arm, dictate;
    std::unique_ptr<Parameters::ComboBoxAttachment> modeAttachment;
    std::unique_ptr<Parameters::SliderAttachment> durationAttachment;
    std::unique_ptr<Parameters::ButtonAttachment> voiceAttachment;
    unsigned revision = 0;
    bool turkish = false;
    juce::String tr(const char* en, const char* tur) const { return juce::String::fromUTF8(turkish ? tur : en); }
    void setLanguage() {
        turkish = processor.turkish.load();
        const auto set = [](juce::Label& l, const juce::String& s) { l.setText(s, juce::dontSendNotification); };
        language.setButtonText(tr("Türkçe", "English"));
        set(modeLabel, tr("Taptic source", "Titreşim kaynağı"));
        mode.changeItemText(1, tr("Words", "Söz")); mode.changeItemText(2, tr("Notes", "Nota"));
        mode.changeItemText(3, tr("Words + Notes", "Söz + Nota"));
        set(channelLabel, tr("MIDI channel", "MIDI kanalı")); channel.changeItemText(1, tr("All", "Tümü"));
        set(durationLabel, tr("Syllable length", "Hece süresi"));
        voice.setButtonText(tr("Audible voice", "Şarkı sesini duy"));
        set(textLabel, tr("Lyrics / plain text (4,096 characters)", "Söz / düz metin (4.096 karakter)"));
        field.setAccessibleName(textLabel.getText());
        copy.setButtonText(tr("Copy text", "Metni kopyala"));
        dictate.setButtonText(tr("Focus for Dictation", "Dikte alanına git"));
        play.setButtonText(tr("Play text", "Metni çal")); stop.setButtonText(tr("Stop", "Durdur"));
       #if JUCE_MAC
        set(instructions, tr("Type, paste or use your Mac Dictation shortcut in the text field. Hold a MIDI note for singing, or press Play text to hear the first 128 syllables without a keyboard.",
                             "Yaz, yapıştır veya metin alanında Mac dikte kısayolunu kullan. Şarkı için MIDI notasını tut. Klavyesiz çalmak için Metni çal’a bas. İlk 128 hece seslendirilir."));
       #else
        set(instructions, tr("Type or paste text. Hold a MIDI note for singing, or press Play text to hear the first 128 syllables without a keyboard.",
                             "Metni yaz veya yapıştır. Şarkı için MIDI notasını tut. Klavyesiz çalmak için Metni çal’a bas. İlk 128 hece seslendirilir."));
       #endif
        updateStatus();
    }
    void updateStatus() {
        juce::String message;
       #if JUCE_MAC
        const bool armed = processor.motor.requested();
        arm.setButtonText(armed ? tr("Disarm Force Touch", "Force Touch’ı kapat") : tr("Arm Force Touch", "Force Touch’ı etkinleştir"));
        switch (processor.motor.status()) {
            case Motor::off: message = tr("Force Touch is off.", "Force Touch kapalı."); break;
            case Motor::starting: message = tr("Opening the Force Touch trackpad…", "Force Touch trackpad açılıyor…"); break;
            case Motor::ready: message = tr("Force Touch driver open. Play a note or start the lyrics.", "Force Touch sürücüsü açık. Bir nota veya metin çal."); break;
            case Motor::missingLibrary: message = tr("The bundled motor library could not load.", "Eklentideki titreşim kitaplığı yüklenemedi."); break;
            case Motor::reserved: message = tr("Another instance is using Force Touch. Disarm it first.", "Force Touch başka bir eklenti örneğinde açık. Önce onu kapat."); break;
            case Motor::unavailable: message = tr("Could not open a compatible Force Touch actuator.", "Uyumlu Force Touch motoru açılamadı."); break;
            case Motor::interrupted: message = tr("The actuator stopped accepting frames. Check the trackpad and arm again.", "Motor titreşimi kabul etmedi. Trackpad’i kontrol edip yeniden etkinleştir."); break;
        }
       #else
        message = tr("Audio and tactile monitor available. Physical Force Touch output requires macOS.", "Ses ve titreşim göstergesi etkin. Fiziksel Force Touch çıkışı macOS gerektirir.");
       #endif
        status.setText(message, juce::dontSendNotification);
        const auto cue = Cue::unpack(processor.displayCue.load());
        const auto syl = processor.displaySyllable.load();
        auto note = tr("Taptic idle", "Titreşim bekliyor");
        if (cue.velocity) {
            note = tr("Taptic carrier   ", "Titreşim frekansı   ") + juce::String(Frame::from(cue).carrier, 1) + " Hz";
            if (syl >= 0) note += tr("     Syllable ", "     Hece ") + juce::String(syl + 1);
        }
        monitor.setText(note, juce::dontSendNotification);
        const int selected = int(processor.state.getRawParameterValue("channel")->load()) + 1;
        channel.setSelectedId(selected, juce::dontSendNotification);
        play.setEnabled(int(processor.state.getRawParameterValue("mode")->load()) != 1 && processor.playable.load());
    }
    void timerCallback() override {
        if (turkish != processor.turkish.load()) setLanguage();
        if (const auto changed = processor.textRevision.load(); changed != revision) {
            field.setText(processor.getLyrics());
            revision = changed;
        }
        updateStatus();
    }
};
juce::AudioProcessorEditor* VocalProcessor::createEditor() { return new VocalEditor(*this); }
}
juce::AudioProcessor* JUCE_CALLTYPE createPluginFilter() { return new VocalProcessor(); }
