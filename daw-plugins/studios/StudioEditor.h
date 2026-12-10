// SPDX-License-Identifier: AGPL-3.0-only
#pragma once

// Include after StudioProcessor. Construct the browser only after an explicit click.
class StudioEditor final : public juce::AudioProcessorEditor, private juce::Timer {
public:
    explicit StudioEditor(StudioProcessor& p) : AudioProcessorEditor(p), processor(p) {
        for (auto* button : {&open, &stop, &test, &save, &load, &language})
            setupButton(*button);
        open.setColour(juce::TextButton::buttonColourId, mint);
        open.setColour(juce::TextButton::textColourOffId, background);
        open.onClick = [this] { launch(false); };
       #if TIHULU_POCKET_NATIVE_MIDI && JUCE_MAC
        setupButton(bluetooth);
        bluetooth.onClick = [] { juce::BluetoothMidiDevicePairingDialogue::open(); };
       #endif
        stop.onClick = [this] { stopSession(); };
        test.onStateChange = [this] {
            const auto down = test.isDown();
            if (down != testDown) {
                testDown = down;
                processor.setTestNote(down);
            }
        };
        save.onClick = [this] { choosePreset(true); };
        load.onClick = [this] { choosePreset(false); };
        language.onClick = [this] { turkish = !turkish; localise(); };
       #if JUCE_MAC && JUCE_WEB_BROWSER
        setupButton(embedded);
        embedded.onClick = [this] { launch(true); };
       #endif
        for (auto* label : {&title, &description, &sessionStatus, &fileResult}) {
            addAndMakeVisible(*label);
            label->setBorderSize({});
            label->setJustificationType(juce::Justification::centredLeft);
            label->setColour(juce::Label::textColourId, muted);
            label->setFont(juce::FontOptions(15.f));
        }
        title.setText(processor.getName(), juce::dontSendNotification);
        title.setFont(juce::FontOptions(28.f, juce::Font::bold));
        title.setColour(juce::Label::textColourId, ink);
        sessionStatus.setFont(juce::FontOptions(14.f));
        fileResult.setFont(juce::FontOptions(13.f));
        localise();
        setResizable(true, true);
        setResizeLimits(580, 328, 1800, 1300);
        setSize(668, 328);
        updateStatus();
        startTimerHz(4);
    }

    ~StudioEditor() override {
        stopTimer();
        if (testDown) processor.setTestNote(false);
       #if JUCE_MAC && JUCE_WEB_BROWSER
        if (web != nullptr) {
            web.reset();
            processor.stopStudio();
        }
       #endif
    }

    void paint(juce::Graphics& graphics) override {
        graphics.fillAll(background);
        graphics.setColour(panel);
        graphics.fillRoundedRectangle(12.f, 12.f, float(getWidth() - 24), 224.f, 12.f);
    }

    void resized() override {
        const int left = 28, right = getWidth() - left;
        title.setBounds(left, 28, right - left - 96, 36);
        language.setBounds(right - 82, 30, 82, 28);
        description.setBounds(left, 72, right - left, 47);
        const int stopWidth = turkish ? 83 : 75;
        int x = left;
        auto place = [&](juce::Component& c, int width) {
            c.setBounds(x, 138, width, 39);
            x += width + 8;
        };
        place(open, turkish ? 151 : 169);
       #if JUCE_MAC && JUCE_WEB_BROWSER
        place(embedded, turkish ? 158 : 165);
       #endif
        place(stop, stopWidth);
        sessionStatus.setBounds(left, 187, right - left, 38);
        test.setBounds(left, 254, turkish ? 164 : 148, 34);
        const int presetWidth = turkish ? 139 : 124;
        load.setBounds(right - presetWidth, 254, presetWidth, 34);
        save.setBounds(right - 2 * presetWidth - 8, 254, presetWidth, 34);
        fileResult.setBounds(left, 293, right - left, 24);
       #if TIHULU_POCKET_NATIVE_MIDI && JUCE_MAC
        bluetooth.setBounds(right - 205, 190, 205, 32);
        sessionStatus.setBounds(left, 187, right - left - 213, 38);
       #endif
       #if JUCE_MAC && JUCE_WEB_BROWSER
        if (web != nullptr) web->setBounds(0, 328, getWidth(), juce::jmax(0, getHeight() - 328));
       #endif
    }

private:
    StudioProcessor& processor;
    juce::TextButton open, stop, test, save, load, language;
       #if TIHULU_POCKET_NATIVE_MIDI && JUCE_MAC
        juce::TextButton bluetooth;
       #endif
    juce::Label title, description, sessionStatus, fileResult;
    std::unique_ptr<juce::FileChooser> chooser;
    bool turkish = false, testDown = false;
    const juce::Colour background{0xff13211f}, panel{0xff20312e}, ink{0xfff3f6e8},
                       muted{0xffc1cec4}, mint{0xffacdfc0};
   #if JUCE_MAC && JUCE_WEB_BROWSER
    juce::TextButton embedded;
    std::unique_ptr<juce::WebBrowserComponent> web;
   #endif

    juce::String text(const char* en, const char* tr) const {
        return juce::String::fromUTF8(turkish ? tr : en);
    }

    void setupButton(juce::TextButton& button) {
        addAndMakeVisible(button);
        button.setColour(juce::TextButton::buttonColourId, juce::Colour(0xff344842));
        button.setColour(juce::TextButton::textColourOffId, ink);
    }

    void localise() {
        open.setButtonText(text("Open in browser", "Tarayıcıda aç"));
       #if JUCE_MAC && JUCE_WEB_BROWSER
        embedded.setButtonText(text("Open in plug-in", "Eklentide aç"));
       #endif
        stop.setButtonText(text("Stop", "Durdur"));
       #if TIHULU_POCKET_NATIVE_MIDI && JUCE_MAC
        bluetooth.setButtonText(text("Pair Bluetooth MIDI…", "Bluetooth MIDI eşleştir…"));
       #endif
        test.setButtonText(text("Hold test note", "Test notasını basılı tut"));
        save.setButtonText(text("Save preset…", "Preset kaydet…"));
        load.setButtonText(text("Load preset…", "Preset yükle…"));
        language.setButtonText(text("Türkçe", "English"));
        const auto name = processor.getName();
        const auto hint = name.containsIgnoreCase("pocket")
            ? text("Open Pocket Studio, choose Pair phone, then connect your phone to play the instrument on this track.",
                   "Pocket Studio’yu aç, telefonu eşleştir ve bu kanaldaki enstrümanı telefonundan çal.")
            : name.containsIgnoreCase("gamepad") || name.containsIgnoreCase("xbox")
            ? text("Connect your controller, open the studio in your browser and press a button to play the instrument on this track.",
                   "Kumandayı bağla, stüdyoyu tarayıcıda aç ve bu kanaldaki enstrümanı çalmak için bir tuşa bas.")
            : text("Open Hand Studio in your browser and select Start camera. Your hand plays the instrument on this track.",
                   "Hand Studio’yu tarayıcıda aç ve kamerayı başlat. Bu kanaldaki enstrümanı el hareketlerinle çal.");
        description.setText(hint, juce::dontSendNotification);
        updateStatus();
        resized();
    }

    void launch(bool inPlugin) {
       #if JUCE_MAC && JUCE_WEB_BROWSER
        if (web != nullptr && !inPlugin) stopSession();
       #else
        juce::ignoreUnused(inPlugin);
       #endif
        const auto address = processor.openStudio();
        if (address.isEmpty()) {
            updateStatus();
            return;
        }
       #if JUCE_MAC && JUCE_WEB_BROWSER
        if (inPlugin) {
            if (!web) {
               #if defined(TIHULU_NATIVE_GAMEPAD_VIEW)
                web = tihulu::makeMacGamepadView(address);
               #else
                web = std::make_unique<studio::EmbeddedStudioView>(address);
               #endif
                addAndMakeVisible(*web);
                setSize(juce::jmax(840, getWidth()), juce::jmax(720, getHeight()));
                resized();
                web->goToURL(address);
            }
            updateStatus();
            return;
        }
       #endif
        if (!juce::URL(address).launchInDefaultBrowser())
            fileResult.setText(text("The system could not open the browser.", "Sistem tarayıcıyı açamadı."),
                               juce::dontSendNotification);
        updateStatus();
    }

    void stopSession() {
       #if JUCE_MAC && JUCE_WEB_BROWSER
        if (web != nullptr) {
            web.reset();
            setSize(juce::jmin(700, getWidth()), 328);
        }
       #endif
        processor.setTestNote(false);
        processor.stopStudio();
        updateStatus();
    }

    void choosePreset(bool writing) {
        const auto prompt = writing ? text("Save studio preset", "Stüdyo presetini kaydet")
                                    : text("Load studio preset", "Stüdyo presetini yükle");
        const auto docs = juce::File::getSpecialLocation(juce::File::userDocumentsDirectory);
        chooser = std::make_unique<juce::FileChooser>(prompt,
            writing ? docs.getChildFile(processor.getName() + ".tihulu-preset") : docs, "*.tihulu-preset");
        const auto mode = writing ? juce::FileBrowserComponent::saveMode | juce::FileBrowserComponent::warnAboutOverwriting
                                  : juce::FileBrowserComponent::openMode;
        save.setEnabled(false);
        load.setEnabled(false);
        chooser->launchAsync(mode | juce::FileBrowserComponent::canSelectFiles,
            [safe = juce::Component::SafePointer<StudioEditor>(this), writing](const juce::FileChooser& result) {
                if (!safe) return;
                safe->save.setEnabled(true);
                safe->load.setEnabled(true);
                const auto file = result.getResult();
                if (file == juce::File{}) return;
                const auto ok = writing ? safe->processor.savePreset(file) : safe->processor.loadPreset(file);
                const auto message = ok
                    ? (writing ? safe->text("Saved ", "Kaydedildi · ") : safe->text("Loaded ", "Yüklendi · ")) + file.getFileName()
                    : writing ? safe->text("Could not save this file.", "Bu dosya kaydedilemedi.")
                              : safe->text("Could not load this studio preset.", "Bu stüdyo preseti yüklenemedi.");
                safe->fileResult.setText(message, juce::dontSendNotification);
                safe->updateStatus();
            });
    }

    void updateStatus() {
        auto state = processor.status();
        if (turkish) {
            if (state == "Studio closed") state = text("", "Stüdyo kapalı");
            else if (state == "Waiting for studio editor") state = text("", "Stüdyo penceresi bekleniyor");
            else if (state == "Editor idle") state = text("", "Stüdyo penceresi beklemede");
            else state = state.replace("Studio connected", text("", "Stüdyo bağlı"));
        }
        sessionStatus.setText(state, juce::dontSendNotification);
    }
    void timerCallback() override { updateStatus(); }
};
