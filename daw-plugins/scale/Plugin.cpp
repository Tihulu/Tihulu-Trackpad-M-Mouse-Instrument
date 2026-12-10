// SPDX-License-Identifier: AGPL-3.0-only
#include <juce_audio_utils/juce_audio_utils.h>
#include "ScaleEngine.h"
#include "SongLibrary.h"
#include "SongCatalogue.h"
#include "../studios/StudioServer.h"
#include "../studios/StudioSession.h"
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
    int pad = -1, count = 0;
    std::uint32_t padGeneration = 0;
    std::array<double, 8> pitches{};
};

// One producer (the JUCE message thread) and one render-thread consumer. An
// overflow or editor close invalidates all queued UI events and sounds only
// on the editor's own lane. DAW notes have separate ownership.
class EditorKeys {
public:
    void release() { generation.fetch_add(1, std::memory_order_release); }
    void releasePads() { padGeneration.fetch_add(1, std::memory_order_release); }
    void post(int key, int velocity) {
        auto slice = fifo.write(1);
        if (slice.blockSize1 == 0) { release(); return; }
        events[static_cast<size_t>(slice.startIndex1)] = {key, velocity, generation.load(std::memory_order_acquire)};
    }
    void chord(int pad, const tihulu::scale::SongChord* notes) {
        auto slice = fifo.write(1);
        if (slice.blockSize1 == 0) { release(); return; }
        KeyEvent event;
        event.pad = pad; event.generation = generation.load(std::memory_order_acquire);
        event.padGeneration = padGeneration.load(std::memory_order_acquire);
        if (notes != nullptr) { event.count = notes->count; event.pitches = notes->pitches; }
        events[static_cast<size_t>(slice.startIndex1)] = event;
    }
    void dispatch(Engine& engine, Tuning tuning) {
        auto slice = fifo.read(fifo.getNumReady());
        const auto current = generation.load(std::memory_order_acquire);
        const auto currentPads = padGeneration.load(std::memory_order_acquire);
        if (current != appliedGeneration) {
            engine.silenceLane(Engine::keyboardLane);
            for (int pad = 0; pad < Engine::padCount; ++pad) engine.silenceLane(Engine::firstPadLane + pad);
            appliedGeneration = current;
        }
        if (currentPads != appliedPadGeneration) {
            for (int pad = 0; pad < Engine::padCount; ++pad) engine.silenceLane(Engine::firstPadLane + pad);
            appliedPadGeneration = currentPads;
        }
        slice.forEach([&](int index) {
            const auto event = events[static_cast<size_t>(index)];
            if (event.generation != current) return;
            if (event.pad < 0) engine.noteOn(Engine::keyboardLane, event.key, event.velocity, tuning);
            else if (event.pad < Engine::padCount) {
                if (event.padGeneration != currentPads) return;
                const int lane = Engine::firstPadLane + event.pad;
                if (event.count == 0) engine.controller(lane, 123, 0);
                else {
                    engine.silenceLane(lane);
                    for (int voice = 0; voice < event.count; ++voice)
                        engine.noteOnPitch(lane, voice, 96, event.pitches[static_cast<size_t>(voice)]);
                }
            }
        });
    }
private:
    std::array<KeyEvent, 256> events{};
    juce::AbstractFifo fifo {static_cast<int>(events.size())};
    std::atomic<std::uint32_t> generation {0};
    std::atomic<std::uint32_t> padGeneration {0};
    std::uint32_t appliedGeneration = 0;
    std::uint32_t appliedPadGeneration = 0;
};

class ScalePlugin final : public juce::AudioProcessor, public ScaleSongSession, public StudioSession, private juce::AsyncUpdater {
public:
    ScalePlugin() : AudioProcessor(BusesProperties().withOutput("Output", juce::AudioChannelSet::stereo(), true)) {
        if (auto parsed = juce::JSON::parse(juce::String::fromUTF8(tihulu::scale::songCatalogueJSON)); parsed.isArray())
            for (const auto& entry : *parsed.getArray()) if (auto song = tihulu::scale::songBank(entry)) factorySongs.add(*song);
        for (size_t i = 0; i < std::size(tihulu::scale::panelControls); ++i)
            panelValues[i] = state.getRawParameterValue(tihulu::scale::panelControls[i].parameter);
        publishHeldKeys();
    }
    ~ScalePlugin() override { stopStudio(); cancelPendingUpdate(); }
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
        {
            const juce::ScopedLock guard(songMutex);
            saved.setProperty("importedSongs", studio::json(importedStorage), nullptr);
            saved.setProperty("songID", selectedSong, nullptr);
        }
        saved.setProperty("factorySongTuningVersion", 1, nullptr);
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
            juce::String wanted = saved["catalogID"].toString();
            // The original Ayriliq factory selection used the 12-TET comparison.
            // Upgrade that legacy default together with its corrected pad bank;
            // otherwise recalled keys and pads would use different tunings.
            // Marked sessions and deliberately selected alternative scales stay intact.
            if (!saved.hasProperty("factorySongTuningVersion")
                && saved["songID"].toString() == "ayriliq" && wanted == "az.bayati-shiraz")
                if (const auto song = findSong("ayriliq")) wanted = song->scaleID;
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
            {
                const juce::ScopedLock guard(songMutex);
                const auto storage = juce::JSON::parse(saved["importedSongs"].toString());
                importedStorage = validImports(storage) ? storage : studio::object();
                selectedSong = saved["songID"].toString();
                if (!findSong(selectedSong)) selectedSong.clear();
                ++libraryRevision;
                ++importRevision;
            }
            editorKeys.release();
        }
    }
    juce::Array<tihulu::scale::SongBank> songBanks() const override {
        const juce::ScopedLock guard(songMutex);
        auto songs = factorySongs;
        if (const auto* object = importedStorage.getDynamicObject()) for (const auto& item : object->getProperties())
            if (auto song = tihulu::scale::songBank(juce::JSON::parse(item.value.toString()))) songs.add(*song);
        return songs;
    }
    juce::String loadedSongID() const override { const juce::ScopedLock guard(songMutex); return selectedSong; }
    unsigned songRevision() const override { return libraryRevision.load(std::memory_order_relaxed); }
    bool loadSong(const juce::String& id) override {
        auto song = findSong(id);
        if (id.isNotEmpty() && !song) return false;
        editorKeys.release();
        if (song) {
            auto choose = [&](const char* name, float value) {
                auto* parameter = state.getParameter(name);
                parameter->beginChangeGesture();
                parameter->setValueNotifyingHost(parameter->convertTo0to1(value));
                parameter->endChangeGesture();
            };
            choose("scale", static_cast<float>(song->scale));
            choose("tonic", static_cast<float>(song->tonic % 12));
            choose("pitchSource", 0); choose("lock", 1);
        }
        { const juce::ScopedLock guard(songMutex); selectedSong = id; ++libraryRevision; }
        triggerAsyncUpdate();
        return true;
    }
    void holdSongPad(int pad, bool down) override {
        if (pad < 0 || pad >= 5) return;
        const auto song = findSong(loadedSongID());
        editorKeys.chord(pad, down && song ? &song->chords[static_cast<size_t>(pad)] : nullptr);
    }
    juce::String openStudioForArchive(const juce::File& archive) override {
        if (importServer) return importURL;
        auto next = std::make_unique<studio::Server>(archive, "scale-library", [this] {
            const juce::ScopedLock guard(songMutex);
            importClient = juce::Uuid().toString(); lastImportSequence = 0;
            auto data = studio::object();
            data.getDynamicObject()->setProperty("client", importClient);
            data.getDynamicObject()->setProperty("revision", importRevision);
            data.getDynamicObject()->setProperty("storage", importedStorage);
            return data;
        }, [this](const juce::var& message) { return receiveImport(message); }, [] {});
        auto url = next->start();
        if (url.isNotEmpty()) { importURL = url; importServer = std::move(next); }
        return url;
    }
    void stopStudio() override {
        importServer.reset(); importURL.clear();
        const juce::ScopedLock guard(songMutex); importClient.clear();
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
    void handleAsyncUpdate() override { updateHostDisplay(ChangeDetails().withNonParameterStateChanged(true)); }
    mutable juce::CriticalSection songMutex;
    juce::Array<tihulu::scale::SongBank> factorySongs;
    juce::var importedStorage = studio::object();
    juce::String selectedSong, importClient, importURL;
    int importRevision = 1;
    juce::int64 lastImportSequence = 0;
    std::atomic<unsigned> libraryRevision {1};
    std::unique_ptr<studio::Server> importServer;
    std::optional<tihulu::scale::SongBank> findSong(const juce::String& id) const {
        if (id.isEmpty()) return {};
        for (const auto& song : songBanks()) if (song.id == id) return song;
        return {};
    }
    static bool validImports(const juce::var& storage) {
        const auto* object = storage.getDynamicObject();
        if (object == nullptr || object->getProperties().size() > 128 || studio::json(storage).getNumBytesAsUTF8() > 4 * 1024 * 1024) return false;
        for (const auto& item : object->getProperties()) {
            if (!item.value.isString() || item.value.toString().getNumBytesAsUTF8() > 200000) return false;
            const auto value = juce::JSON::parse(item.value.toString());
            const auto song = tihulu::scale::songBank(value);
            if (!song || value["origin"].toString() != "imported" || song->bpm < 40 || song->bpm > 240
                || item.name.toString() != "tihulu.songImport.v1." + song->id) return false;
            const auto suffix = song->id.substring(9);
            if (!song->id.startsWith("imported-") || suffix.isEmpty() || suffix.length() > 120
                || !suffix.containsOnly("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-")
                || song->title.length() > 200 || song->scaleID.length() > 100) return false;
            for (const auto& chord : *value["chords"].getArray()) {
                if (chord["label"].toString().length() > 64) return false;
                for (const auto& note : *chord["notes"].getArray())
                    if (std::abs(static_cast<double>(note["cents"])) > 100) return false;
            }
            const auto source = value["source"]["url"].toString();
            if (source.isNotEmpty()) {
                const juce::URL url(source); const auto domain = url.getDomain();
                if (!source.startsWith("https://") || source.length() > 2048 || !domain.containsChar('.')
                    || domain.containsOnly("0123456789.") || (url.getPort() != 0 && url.getPort() != 443)
                    || source.substring(8).upToFirstOccurrenceOf("/", false, false).containsChar('@')) return false;
            }
        }
        return true;
    }
    studio::Reply receiveImport(const juce::var& message) {
        const juce::ScopedLock guard(songMutex);
        if (importClient.isEmpty() || message["client"].toString() != importClient) return {409, "{}"};
        if (static_cast<int>(message["revision"]) != importRevision) return {200, "{\"reload\":true}"};
        const auto seq = message["seq"];
        if (!(seq.isInt() || seq.isInt64()) || static_cast<juce::int64>(seq) <= lastImportSequence) return {400, "{}"};
        const auto storage = message["storage"];
        if (!storage.isVoid() && !validImports(storage)) return {400, "{}"};
        if (const auto* midi = message["midi"].getArray(); midi != nullptr && !midi->isEmpty()) return {400, "{}"};
        lastImportSequence = static_cast<juce::int64>(seq);
        if (!storage.isVoid()) {
            importedStorage = storage;
            if (selectedSong.isNotEmpty() && !findSong(selectedSong)) { selectedSong.clear(); editorKeys.releasePads(); }
            ++libraryRevision; triggerAsyncUpdate();
        }
        if (message["op"].toString() == "close") importClient.clear();
        return {200, "{\"ok\":true}"};
    }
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
        addAndMakeVisible(controlsViewport);
        controlsViewport.setViewedComponent(&controlsContent, false);
        controlsViewport.setScrollBarsShown(true, false);
        controlsContent.addAndMakeVisible(panel);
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
        libraryLabel.setText("Song presets", juce::dontSendNotification);
        libraryLabel.setFont(juce::FontOptions(13.0f));
        controlsContent.addAndMakeVisible(libraryLabel);
        for (auto* component : std::initializer_list<juce::Component*>{&songSearch, &songChoice, &songLoad, &songImport,
                &songClear, &songInfo, &songSource, &tempoSource, &loadedInfo}) controlsContent.addAndMakeVisible(*component);
        songSearch.setName("Search songs");
        songSearch.setTextToShowWhenEmpty("Search title, artist or makam", juce::Colour(0xff9aafa2));
        songSearch.onTextChange = [this] { filterSongs(); };
        songChoice.setName("Song or chord bank");
        songChoice.onChange = [this] { previewSong(); };
        songLoad.setButtonText("Load song");
        songLoad.onClick = [this] {
            const auto index = songChoice.getSelectedItemIndex();
            if (index >= 0 && index < filteredSongs.size() && plugin.loadSong(filteredSongs[index].id)) {
                padDown.fill(false); refreshLibrary();
            }
        };
        songImport.setButtonText("Import chords...");
        songImport.onClick = [this] {
            const auto url = plugin.openStudioForArchive(studio::resourceArchive());
            if (url.isEmpty()) songInfo.setText("The packaged song importer is unavailable.", juce::dontSendNotification);
            else juce::URL(url).launchInDefaultBrowser();
        };
        songClear.setButtonText("Close pads");
        songClear.onClick = [this] { plugin.loadSong({}); padDown.fill(false); refreshLibrary(); };
        songSource.setButtonText("Song source");
        tempoSource.setButtonText("Tempo source");
        songSource.onClick = [this] { openSongSource(false); };
        tempoSource.onClick = [this] { openSongSource(true); };
        songInfo.setFont(juce::FontOptions(13.0f));
        loadedInfo.setFont(juce::FontOptions(14.0f, juce::Font::bold));
        for (int pad = 0; pad < 5; ++pad) {
            auto& button = pads[static_cast<size_t>(pad)];
            controlsContent.addAndMakeVisible(button);
            button.setName("Song chord pad " + juce::String(pad + 1));
            button.onStateChange = [this, pad] {
                auto& pressed = padDown[static_cast<size_t>(pad)];
                const bool down = pads[static_cast<size_t>(pad)].isDown();
                if (pressed != down) { pressed = down; plugin.holdSongPad(pad, down); }
            };
        }
        setResizable(true, true);
        setResizeLimits(720, 680, 1600, 1400);
        setSize(840, 860);
        refreshLibrary();
        refreshHint();
        startTimerHz(12);
    }
    ~ScaleEditor() override {
        stopTimer();
        controlsViewport.setViewedComponent(nullptr, false);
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
        controlsViewport.setBounds(area);
        controlsContent.setSize(std::max(1, area.getWidth() - controlsViewport.getScrollBarThickness()), 620);
        area = controlsContent.getLocalBounds();
        libraryLabel.setBounds(area.removeFromTop(22));
        auto searchLine = area.removeFromTop(32);
        songImport.setBounds(searchLine.removeFromRight(126).reduced(2));
        songSearch.setBounds(searchLine.reduced(0, 2));
        auto chooseLine = area.removeFromTop(32);
        songLoad.setBounds(chooseLine.removeFromRight(100).reduced(2));
        songChoice.setBounds(chooseLine.reduced(0, 2));
        auto infoLine = area.removeFromTop(38);
        tempoSource.setBounds(infoLine.removeFromRight(104).reduced(2, 4));
        songSource.setBounds(infoLine.removeFromRight(100).reduced(2, 4));
        songInfo.setBounds(infoLine);
        auto loadedLine = area.removeFromTop(28);
        songClear.setBounds(loadedLine.removeFromRight(100).reduced(2));
        loadedInfo.setBounds(loadedLine);
        auto padLine = area.removeFromTop(42);
        const int width = padLine.getWidth() / 5;
        for (auto& pad : pads) pad.setBounds(padLine.removeFromLeft(width).reduced(2));
        panel.setBounds(area);
    }
private:
    using ComboLink = Parameters::ComboBoxAttachment;
    ScalePlugin& plugin;
    juce::MidiKeyboardState keyState;
    juce::MidiKeyboardComponent keys;
    juce::Component controlsContent;
    juce::Viewport controlsViewport;
    tihulu::scale::ScaleMidiPanel panel;
    juce::Label title, modeLabel, scaleLabel, tonicLabel, levelLabel, hint;
    juce::ComboBox pitch, scales, roots;
    juce::ToggleButton lock;
    juce::TextButton silence;
    juce::Slider level;
    juce::Label libraryLabel, songInfo, loadedInfo;
    juce::TextEditor songSearch;
    juce::ComboBox songChoice;
    juce::TextButton songLoad, songImport, songClear, songSource, tempoSource;
    std::array<juce::TextButton, 5> pads;
    std::array<bool, 5> padDown{};
    juce::Array<tihulu::scale::SongBank> filteredSongs;
    unsigned displayedSongRevision = 0;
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
        padDown.fill(false);
        plugin.editorKeys.release();
    }
    void timerCallback() override {
        if (displayedSongRevision != plugin.songRevision()) refreshLibrary();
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
    void filterSongs() {
        const auto previous = songChoice.getSelectedItemIndex();
        const auto wanted = previous >= 0 && previous < filteredSongs.size() ? filteredSongs[previous].id : plugin.loadedSongID();
        filteredSongs.clear(); songChoice.clear(juce::dontSendNotification);
        const auto tokens = juce::StringArray::fromTokens(tihulu::scale::songSearch(songSearch.getText()), " \t", "");
        int selected = 0;
        for (const auto& song : plugin.songBanks()) {
            bool matches = true;
            for (const auto& token : tokens) if (token.isNotEmpty() && !song.search.contains(token)) { matches = false; break; }
            if (!matches) continue;
            filteredSongs.add(song); const int id = filteredSongs.size();
            songChoice.addItem(song.title, id); if (song.id == wanted) selected = id;
        }
        songChoice.setTextWhenNothingSelected(filteredSongs.isEmpty() ? "No matching songs" : "Choose a song");
        songChoice.setSelectedId(selected, juce::dontSendNotification);
        previewSong();
    }
    void previewSong() {
        const int index = songChoice.getSelectedItemIndex();
        const bool available = index >= 0 && index < filteredSongs.size();
        songLoad.setEnabled(available);
        songSource.setEnabled(available && filteredSongs[index].sourceURL.isNotEmpty());
        tempoSource.setEnabled(available && filteredSongs[index].tempoURL.isNotEmpty());
        songInfo.setText(available ? juce::String::fromUTF8(presets[filteredSongs[index].scale].label) + " / "
            + juce::String(filteredSongs[index].bpm) + " BPM / " + filteredSongs[index].meter : "Browse, then Load to play.", juce::dontSendNotification);
        songInfo.setTooltip(songInfo.getText());
    }
    void openSongSource(bool tempo) {
        const int index = songChoice.getSelectedItemIndex();
        if (index >= 0 && index < filteredSongs.size()) {
            const auto url = tempo ? filteredSongs[index].tempoURL : filteredSongs[index].sourceURL;
            if (url.isNotEmpty()) juce::URL(url).launchInDefaultBrowser();
        }
    }
    void refreshLibrary() {
        displayedSongRevision = plugin.songRevision();
        filterSongs();
        std::optional<tihulu::scale::SongBank> active;
        for (const auto& song : plugin.songBanks()) if (song.id == plugin.loadedSongID()) { active = song; break; }
        songClear.setEnabled(active.has_value());
        const auto tempo = active && active->tempoKind == "recording" ? "Recording: "
            : active && active->tempoKind == "score" ? "Score: "
            : active && active->tempoKind == "source" ? "Source: " : "Practice: ";
        loadedInfo.setText(active ? active->title + " / " + tempo + juce::String(active->bpm) + " BPM" : "Hold a loaded chord pad to play its exact tuning.", juce::dontSendNotification);
        loadedInfo.setTooltip(loadedInfo.getText());
        for (size_t pad = 0; pad < pads.size(); ++pad) {
            pads[pad].setEnabled(active.has_value());
            pads[pad].setButtonText(active ? juce::String(static_cast<int>(pad) + 1) + "  " + active->chords[pad].label : juce::String(static_cast<int>(pad) + 1));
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
