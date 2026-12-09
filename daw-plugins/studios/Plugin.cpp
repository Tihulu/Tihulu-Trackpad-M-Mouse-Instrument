// SPDX-License-Identifier: AGPL-3.0-only
#include <juce_audio_processors/juce_audio_processors.h>
#include <juce_gui_extra/juce_gui_extra.h>
#if JUCE_MAC && defined(TIHULU_NATIVE_GAMEPAD_VIEW)
#include "gamepad/MacGamepadView.h"
#endif
#include "StudioServer.h"
#include "StudioSession.h"
#include "SongSourceLinks.h"
#include "StudioMidi.h"
#if TIHULU_GAMEPAD_RUMBLE
#include "gamepad/HostRumble.h"
#endif
#if TIHULU_POCKET_NATIVE_MIDI
#include "pocket/PocketSystemMidi.h"
#include "pocket/PocketDeviceRequests.h"
#include "pocket/PocketBluetoothSetup.h"
#endif
#include <array>
#include <atomic>

namespace {
class StudioProcessor final : public juce::AudioProcessor, public StudioSession, private juce::AsyncUpdater {
    static_assert(std::atomic<juce::uint64>::is_always_lock_free, "Host program snapshots must stay lock-free on the audio thread");
    static BusesProperties buses() {
        if (juce::PluginHostType::getPluginLoadedAs() == wrapperType_AudioUnit) return {};
        return BusesProperties().withInput("Input", juce::AudioChannelSet::stereo(), true)
            .withOutput("Output", juce::AudioChannelSet::stereo(), true);
    }
    juce::AudioParameterBool* test;
    StudioMidi midi;
   #if TIHULU_GAMEPAD_RUMBLE
    HostRumble hostRumble;
   #endif
#if TIHULU_POCKET_NATIVE_MIDI
    PocketSystemMidi systemMidi;
    PocketDeviceRequests deviceRequests;
#endif
    std::atomic<bool> running {false};
    juce::CriticalSection mutex;
    juce::var storage = studio::object();
    juce::String client, url;
    juce::String trackName;
    std::array<std::atomic<juce::uint64>, 16> hostPrograms;
    std::atomic<juce::uint32> hostProgramGeneration {1};
    juce::uint32 renderProgramGeneration = 0;
    std::array<juce::uint32, 16> pendingBanks {};
    int revision = 1;
    juce::uint32 lastSeen = 0;
    juce::int64 received = 0, lastSequence = 0;
    bool expired = false;
    std::unique_ptr<studio::Server> server;
    juce::var hostContext() {
        const juce::ScopedLock lock(mutex);
        auto context = studio::object();
        context.getDynamicObject()->setProperty("trackName", trackName);
        juce::Array<juce::var> programs;
        const auto generation = hostProgramGeneration.load(std::memory_order_relaxed);
        for (size_t channel = 0; channel < hostPrograms.size(); ++channel) {
            // Each atomic packs one coherent program and its selected bank.
            const auto snapshot = hostPrograms[channel].load(std::memory_order_relaxed);
            const auto code = static_cast<juce::uint32>(snapshot);
            if ((snapshot >> 32) != generation || (code & 255) == 0) continue;
            auto program = studio::object();
            auto* fields = program.getDynamicObject();
            fields->setProperty("channel", static_cast<int>(channel) + 1);
            fields->setProperty("program", static_cast<int>(code & 255) - 1);
            const auto bank = [](juce::uint32 value) -> juce::var {
                return value == 0 ? juce::var() : juce::var(static_cast<int>(value) - 1);
            };
            fields->setProperty("bankMSB", bank((code >> 8) & 255));
            fields->setProperty("bankLSB", bank((code >> 16) & 255));
            programs.add(program);
        }
        context.getDynamicObject()->setProperty("programs", programs);
        return context;
    }
    studio::Reply accepted() {
        auto result = studio::object();
        result.getDynamicObject()->setProperty("ok", true);
        result.getDynamicObject()->setProperty("hostContext", hostContext());
        return {200, studio::json(result)};
    }
    void observeHostPrograms(const juce::MidiBuffer& events) {
        // This runs on the render thread. Inspect channel bytes without allocating,
        // acquiring a lock or changing the host's messages or sample positions.
        const auto generation = hostProgramGeneration.load(std::memory_order_relaxed);
        if (renderProgramGeneration != generation) {
            pendingBanks.fill(0);
            renderProgramGeneration = generation;
        }
        for (const auto event : events) {
            if (event.numBytes < 2) continue;
            const auto status = event.data[0] & 0xf0;
            const auto channel = static_cast<size_t>(event.data[0] & 15);
            if (status == 0xb0 && event.numBytes == 3) {
                if (event.data[1] == 0)
                    pendingBanks[channel] = (pendingBanks[channel] & 0xff0000) | (static_cast<juce::uint32>(event.data[2] + 1) << 8);
                else if (event.data[1] == 32)
                    pendingBanks[channel] = (pendingBanks[channel] & 0x00ff00) | (static_cast<juce::uint32>(event.data[2] + 1) << 16);
            } else if (status == 0xc0 && event.numBytes == 2) {
                // A bank-select message becomes active with the next program change.
                const auto snapshot = (static_cast<juce::uint64>(generation) << 32) | pendingBanks[channel] | (event.data[1] + 1u);
                hostPrograms[channel].store(snapshot, std::memory_order_relaxed);
            }
        }
    }
    static bool validStorage(const juce::var& value) {
        const auto* obj = value.getDynamicObject();
        if (obj == nullptr || obj->getProperties().size() > 2048) return false;
        for (const auto& prop : obj->getProperties()) if (!prop.value.isString()) return false;
        return studio::json(value).getNumBytesAsUTF8() <= 4 * 1024 * 1024;
    }
    juce::var boot() {
        const juce::ScopedLock lock(mutex);
#if TIHULU_POCKET_NATIVE_MIDI
        systemMidi.close();
#endif
        midi.invalidate();
       #if TIHULU_GAMEPAD_RUMBLE
        hostRumble.setChannels(0,0);
       #endif
        client = juce::Uuid().toString();
        lastSequence = 0;
        lastSeen = juce::Time::getMillisecondCounter();
        expired = false;
        auto data = studio::object();
        data.getDynamicObject()->setProperty("client", client);
        data.getDynamicObject()->setProperty("revision", revision);
        data.getDynamicObject()->setProperty("storage", storage);
#if TIHULU_POCKET_NATIVE_MIDI
        data.getDynamicObject()->setProperty("pocketBluetoothSetup", pocketBluetooth::available());
#endif
       #if TIHULU_GAMEPAD_RUMBLE
        data.getDynamicObject()->setProperty("gamepadRumble", true);
       #endif
        data.getDynamicObject()->setProperty("hostContext", hostContext());
        return data;
    }
    void tick() {
        const juce::ScopedLock lock(mutex);
#if TIHULU_POCKET_NATIVE_MIDI
        systemMidi.expireInactive();
#endif
        if (client.isNotEmpty() && !expired && juce::Time::getMillisecondCounter() - lastSeen > 8000u) {
            expired = true;
           #if TIHULU_GAMEPAD_RUMBLE
            hostRumble.setChannels(0,0);
           #endif
            midi.invalidate();
        }
    }
    studio::Reply event(const juce::var& message) {
#if TIHULU_POCKET_NATIVE_MIDI
        if (message.hasProperty("systemMidi") && !juce::MessageManager::existsAndIsCurrentThread()) {
            const auto request = message["systemMidi"];
            const auto op = request["op"].toString();
            if (op == "list" || op == "open" || op == "pairBluetooth" || (op == "exchange" && bool(request["check"])))
                return deviceRequests.run([this, message] { return event(message); });
        }
#endif
        const juce::ScopedLock lock(mutex);
        if (client.isEmpty() || message.getProperty("client", {}).toString() != client) return {409, "{}"};
        if (static_cast<int>(message.getProperty("revision", 0)) != revision) return {200, "{\"reload\":true}"};
#if TIHULU_POCKET_NATIVE_MIDI
        if (message.hasProperty("systemMidi")) {
            const auto request = message["systemMidi"];
            if (request["op"].toString() == "pairBluetooth")
                return {200, pocketBluetooth::open() ? "{\"ok\":true}" : "{\"ok\":false}"};
            return systemMidi.handle(request);
        }
#endif
        const auto seq = message.getProperty("seq", {});
        if (!seq.isVoid() && ((!seq.isInt() && !seq.isInt64()) || static_cast<juce::int64>(seq) < 1)) return {400, "{}"};
        if (!seq.isVoid() && static_cast<juce::int64>(seq) <= lastSequence) return accepted();
        const auto op = message.getProperty("op", {}).toString();
        if (op.isNotEmpty() && op != "panic" && op != "close") return {400, "{}"};
        const auto next = message.getProperty("storage", {});
        if (message.hasProperty("storage") && !validStorage(next)) return {400, "{}"};
        struct Input { juce::uint8 bytes[3] {}; int length = 0; };
        std::array<Input, 128> inputs;
        int count = 0;
        if (message.hasProperty("midi")) {
            auto* batch = message["midi"].getArray();
            if (batch == nullptr || batch->size() > static_cast<int>(inputs.size())) return {400, "{}"};
            for (const auto& item : *batch) {
                auto* bytes = item.getArray();
                if (bytes == nullptr || bytes->size() < 2 || bytes->size() > 3) return {400, "{}"};
                const int group = static_cast<int>(bytes->getReference(0)) >> 4;
                if (group < 8 || group > 14 || bytes->size() != (group == 12 || group == 13 ? 2 : 3)) return {400, "{}"};
                auto& input = inputs[static_cast<size_t>(count++)];
                input.length = bytes->size();
                for (int i = 0; i < input.length; ++i) {
                    const auto& value = bytes->getReference(i);
                    const int number = static_cast<int>(value);
                    if (!value.isInt() || number < 0 || number > (i == 0 ? 239 : 127)) return {400, "{}"};
                    input.bytes[i] = static_cast<juce::uint8>(number);
                }
            }
        }
       #if TIHULU_GAMEPAD_RUMBLE
        int drum = 0, bass = 0;
        const bool pollRumble = message.hasProperty("rumbleChannels");
        if (pollRumble) {
            const auto* pair = message["rumbleChannels"].getArray();
            if (!pair || pair->size() != 2 || !(*pair)[0].isInt() || !(*pair)[1].isInt()) return {400, "{}"};
            drum = static_cast<int>((*pair)[0]); bass = static_cast<int>((*pair)[1]);
            if (drum < 0 || drum > 16 || bass < 0 || bass > 16 || ((drum == 0) != (bass == 0))) return {400, "{}"};
        }
       #endif
        if (!seq.isVoid()) lastSequence = static_cast<juce::int64>(seq);
        lastSeen = juce::Time::getMillisecondCounter();
        expired = false;
        if (!next.isVoid()) {
            storage = next;
            triggerAsyncUpdate();
        }
        if (op == "panic" || op == "close") {
#if TIHULU_POCKET_NATIVE_MIDI
            if (op == "close") systemMidi.close();
            else systemMidi.resetOutput();
#endif
            midi.invalidate();
           #if TIHULU_GAMEPAD_RUMBLE
            hostRumble.setChannels(0,0);
           #endif
            if (op == "close") client.clear();
        } else if (running.load()) {
            for (int i = 0; i < count; ++i)
                if (midi.submit(inputs[i].bytes, inputs[i].length)) ++received;
        }
       #if TIHULU_GAMEPAD_RUMBLE
        if (pollRumble && op.isEmpty()) {
            hostRumble.setChannels(drum,bass);
            juce::Array<juce::var> notes;
            hostRumble.drain(juce::Time::getMillisecondCounter(), [&](const HostRumble::Attack& note) {
                notes.add(juce::var(juce::Array<juce::var>{int(note.status),int(note.note),int(note.velocity)}));
            });
            auto reply = studio::object();
            reply.getDynamicObject()->setProperty("ok", true);
            reply.getDynamicObject()->setProperty("rumbleNotes", juce::var(notes));
            reply.getDynamicObject()->setProperty("hostContext", hostContext());
            return {200, studio::json(reply)};
        }
       #endif
        return accepted();
    }
    juce::String document() {
        auto doc = studio::object();
        const juce::ScopedLock lock(mutex);
        doc.getDynamicObject()->setProperty("version", 1);
        doc.getDynamicObject()->setProperty("studio", TIHULU_STUDIO_PATH);
        doc.getDynamicObject()->setProperty("storage", storage);
        return studio::json(doc);
    }
    bool restore(const juce::String& text) {
        auto data = juce::JSON::parse(text);
        if (data.getProperty("studio", {}).toString() != TIHULU_STUDIO_PATH || static_cast<int>(data.getProperty("version", 0)) != 1
            || !validStorage(data["storage"])) return false;
        const juce::ScopedLock lock(mutex);
        storage = data["storage"];
        ++revision;
       #if TIHULU_GAMEPAD_RUMBLE
        hostRumble.setChannels(0,0);
       #endif
#if TIHULU_POCKET_NATIVE_MIDI
        systemMidi.close();
#endif
        hostProgramGeneration.fetch_add(1, std::memory_order_relaxed);
        midi.invalidate();
        return true;
    }
    void handleAsyncUpdate() override { updateHostDisplay(ChangeDetails{}.withNonParameterStateChanged(true)); }
public:
    StudioProcessor() : AudioProcessor(buses()) {
        for (auto& program : hostPrograms) program.store(0, std::memory_order_relaxed);
        addParameter(test = new juce::AudioParameterBool(juce::ParameterID("testNote", 1), "Test note", false));
    }
    ~StudioProcessor() override { stopStudio(); cancelPendingUpdate(); }
    juce::String openStudio() { return openStudioForArchive(studio::resourceArchive()); }
    juce::String openStudioForArchive(const juce::File& editorArchive) override {
        if (server) return url;
        server = std::make_unique<studio::Server>(editorArchive, TIHULU_STUDIO_PATH,
            [this] { return boot(); }, [this](const juce::var& msg) { return event(msg); }, [this] { tick(); });
        url = server->start();
        if (url.isEmpty()) server.reset();
        return url;
    }
    void stopStudio() override {
        server.reset();
#if TIHULU_POCKET_NATIVE_MIDI
        deviceRequests.cancel();
#endif
        const juce::ScopedLock lock(mutex);
        client.clear();
        url.clear();
       #if TIHULU_GAMEPAD_RUMBLE
        hostRumble.setChannels(0,0);
       #endif
#if TIHULU_POCKET_NATIVE_MIDI
        systemMidi.close();
#endif
        midi.invalidate();
    }
    juce::String status() {
        const juce::ScopedLock lock(mutex);
        if (!server) return "Studio closed";
        if (client.isEmpty()) return "Waiting for studio editor";
        if (expired) return "Editor idle";
        return "Studio connected  ·  " + juce::String(received) + " MIDI";
    }
    void setTestNote(bool active) {
        test->beginChangeGesture();
        test->setValueNotifyingHost(active ? 1.f : 0.f);
        test->endChangeGesture();
    }
    bool savePreset(const juce::File& file) { return file.replaceWithText(document()); }
    bool loadPreset(const juce::File& file) {
        if (file.getSize() > 5 * 1024 * 1024 || !restore(file.loadFileAsString())) return false;
        triggerAsyncUpdate();
        return true;
    }
    const juce::String getName() const override { return JucePlugin_Name; }
    void updateTrackProperties(const TrackProperties& properties) override {
        if (!properties.name.has_value()) return;
        const juce::ScopedLock lock(mutex);
        // AU ContextName and VST3 track properties identify the host's track.
        // Their text is evidence for a profile suggestion, not a parameter API.
        trackName = properties.name->substring(0, 160).trim();
    }
    bool acceptsMidi() const override { return true; }
    bool producesMidi() const override { return true; }
    bool isMidiEffect() const override { return wrapperType == wrapperType_AudioUnit; }
    bool hasEditor() const override { return true; }
    juce::AudioProcessorEditor* createEditor() override;
    double getTailLengthSeconds() const override { return 0.; }
    int getNumPrograms() override { return 1; }
    int getCurrentProgram() override { return 0; }
    void setCurrentProgram(int) override {}
    const juce::String getProgramName(int) override { return {}; }
    void changeProgramName(int, const juce::String&) override {}
    bool isBusesLayoutSupported(const BusesLayout& layout) const override {
        if (layout.inputBuses.isEmpty() && layout.outputBuses.isEmpty()) return true;
        return layout.getMainInputChannelSet() == layout.getMainOutputChannelSet()
            && (layout.getMainOutputChannelSet() == juce::AudioChannelSet::mono() || layout.getMainOutputChannelSet() == juce::AudioChannelSet::stereo());
    }
    void prepareToPlay(double, int) override { midi.reset(); running.store(true); }
    void releaseResources() override {
        running.store(false); midi.invalidate();
       #if TIHULU_GAMEPAD_RUMBLE
        hostRumble.invalidate();
       #endif
    }
    void processBlock(juce::AudioBuffer<float>& buffer, juce::MidiBuffer& events) override {
        observeHostPrograms(events);
       #if TIHULU_GAMEPAD_RUMBLE
        const auto route = hostRumble.current();
        if ((route & 0xffffu) && buffer.getNumSamples() > 0) {
            const auto now = juce::Time::getMillisecondCounter();
            for (const auto event : events) hostRumble.push(route, now, event.data, event.numBytes);
        }
       #endif
        midi.process(events, buffer.getNumSamples(), test->get(), false);
    }
    void processBlockBypassed(juce::AudioBuffer<float>& buffer, juce::MidiBuffer& events) override {
        observeHostPrograms(events);
       #if TIHULU_GAMEPAD_RUMBLE
        hostRumble.invalidate();
       #endif
        midi.process(events, buffer.getNumSamples(), false, true);
    }
    void getStateInformation(juce::MemoryBlock& block) override {
        auto s = document(); block.replaceAll(s.toRawUTF8(), s.getNumBytesAsUTF8());
    }
    void setStateInformation(const void* bytes, int size) override {
        if (size > 0 && size <= 5 * 1024 * 1024) restore(juce::String::fromUTF8(static_cast<const char*>(bytes), size));
    }
};

#include "StudioEditor.h"
juce::AudioProcessorEditor* StudioProcessor::createEditor() { return new StudioEditor(*this); }
}
juce::AudioProcessor* JUCE_CALLTYPE createPluginFilter() { return new StudioProcessor(); }
