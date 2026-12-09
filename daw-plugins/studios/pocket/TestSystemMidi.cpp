// SPDX-License-Identifier: AGPL-3.0-only
#include <juce_audio_devices/juce_audio_devices.h>
#include <juce_audio_processors/juce_audio_processors.h>
#include "../StudioSession.h"
#include "PocketBluetoothSetup.h"
#include <functional>
#include <iostream>
#include <stdexcept>
#include <thread>

namespace {
void require(bool ok, const char* message) {
    if (!ok) throw std::runtime_error(message);
}

struct Editor {
    juce::String origin, base;
    juce::var boot;
    explicit Editor(const juce::String& entry)
        : origin(juce::URL(entry).getOrigin()), base(entry.upToLastOccurrenceOf("/mobile-studio/", false, false) + "/") {
        require(base.startsWith("http://127.0.0.1:"), "Missing plug-in editor listener");
        const auto script = request(base + "boot.js", {});
        boot = juce::JSON::parse(script.fromFirstOccurrenceOf("=", false, false).dropLastCharacters(1));
        require(boot["client"].toString().isNotEmpty(), "Missing editor lease");
    }
    juce::String request(const juce::String& url, const juce::String& data, int expected = 200) const {
        const juce::URL address(url);
        const auto packet = juce::JSON::parse(data);
        const auto action = data.isEmpty() ? "GET " + url.fromLastOccurrenceOf("/", false, false)
            : "POST " + packet["systemMidi"]["op"].toString();
        const auto started = juce::Time::getMillisecondCounterHiRes();
        std::cout << "HTTP " << action << std::endl;
        juce::StreamingSocket socket;
        require(socket.connect(address.getDomain(),address.getPort(),3000),"Could not reach loopback listener");
        const auto method = data.isEmpty() ? "GET " : "POST ";
        auto request = method + url.substring(origin.length()) + " HTTP/1.1\r\nHost: " + origin.fromFirstOccurrenceOf("://",false,false)
            + "\r\nOrigin: " + origin + "\r\nConnection: close\r\nContent-Type: application/json\r\nContent-Length: "
            + juce::String(static_cast<int>(data.getNumBytesAsUTF8())) + "\r\n\r\n" + data;
        auto* bytes = request.toRawUTF8();
        size_t remaining = request.getNumBytesAsUTF8();
        while (remaining) {
            const int sent = socket.write(bytes,static_cast<int>(remaining));
            require(sent > 0,"Loopback request write failed");
            bytes += sent; remaining -= static_cast<size_t>(sent);
        }
        juce::MemoryOutputStream body;
        std::array<char,4096> chunk;
        while (socket.waitUntilReady(true,3500) == 1) {
            const int n = socket.read(chunk.data(),static_cast<int>(chunk.size()),false);
            if (n <= 0) break;
            body.write(chunk.data(),static_cast<size_t>(n));
        }
        const auto response = body.toUTF8();
        if (!response.startsWith("HTTP/1.1 " + juce::String(expected) + " "))
            throw std::runtime_error(("Unexpected loopback response to " + action
                + " after " + juce::String(juce::Time::getMillisecondCounterHiRes() - started, 0)
                + " ms; received " + juce::String(static_cast<juce::int64>(body.getDataSize()))
                + " bytes; " + response.upToFirstOccurrenceOf("\r\n",false,false)).toStdString());
        return response.fromFirstOccurrenceOf("\r\n\r\n",false,false);
    }
    juce::var post(juce::var fields, int expected = 200) const {
        fields.getDynamicObject()->setProperty("client", boot["client"]);
        fields.getDynamicObject()->setProperty("revision", boot["revision"]);
        return juce::JSON::parse(request(base + "event", juce::JSON::toString(fields, true), expected));
    }
    juce::var system(const char* op, const juce::String& token = {}, const juce::var& messages = {},
                     const juce::String& input = {}, const juce::String& output = {}, int expected = 200) const {
        auto body = juce::var(new juce::DynamicObject());
        auto* p = body.getDynamicObject();
        p->setProperty("op",op); p->setProperty("input",input); p->setProperty("output",output); p->setProperty("token",token);
        if (!messages.isVoid()) p->setProperty("messages",messages);
        auto fields = juce::var(new juce::DynamicObject());
        fields.getDynamicObject()->setProperty("systemMidi",body);
        return post(fields,expected);
    }
};

#if JUCE_MAC
struct Synth : juce::MidiInputCallback {
    juce::CriticalSection lock;
    juce::Array<juce::var> heard;
    void handleIncomingMidiMessage(juce::MidiInput*, const juce::MidiMessage& msg) override {
        const auto* data = msg.getRawData();
        if (msg.getRawDataSize() != 3 || data[0] >= 0xf0) return;
        const juce::ScopedLock guard(lock);
        heard.add(juce::var(juce::Array<juce::var>{int(data[0]), int(data[1]), int(data[2])}));
    }
    bool has(const char* value, const std::function<void()>& keepAlive = {}) {
        const auto message = juce::JSON::parse(value);
        const auto deadline = juce::Time::getMillisecondCounterHiRes() + 1500.0;
        auto nextHeartbeat = juce::Time::getMillisecondCounterHiRes();
        for (;;) {
            { const juce::ScopedLock guard(lock); if (heard.contains(message)) return true; }
            const auto now = juce::Time::getMillisecondCounterHiRes();
            if (now >= deadline) return false;
            if (keepAlive && now >= nextHeartbeat) {
                keepAlive();
                nextHeartbeat = juce::Time::getMillisecondCounterHiRes() + 250.0;
            }
            juce::Thread::sleep(10);
        }
    }
};

struct VirtualDevices {
    Synth synth;
    juce::String suffix = juce::Uuid().toString().substring(0,8);
    std::unique_ptr<juce::MidiOutput> keyboard = juce::MidiOutput::createNewDevice("Tihulu Test Keys " + suffix);
    std::unique_ptr<juce::MidiInput> speaker = juce::MidiInput::createNewDevice("Tihulu Test Synth " + suffix, &synth);
    VirtualDevices() {
        require(keyboard && speaker, "CoreMIDI could not create virtual source and destination");
        speaker->start();
    }
};

void coreMidi(Editor& editor, juce::AudioProcessor& plugin, VirtualDevices& endpoints) {
    auto& synth = endpoints.synth;
    const auto& suffix = endpoints.suffix;
    juce::String input, output;
    const auto find = [&] (const juce::var& list, const juce::String& name) {
        if (const auto* devices = list.getArray()) for (const auto& device : *devices)
            if (device["name"].toString().contains(name)) return device["id"].toString();
        return juce::String();
    };
    for (int retry = 0; retry < 150 && (input.isEmpty() || output.isEmpty()); ++retry) {
        auto devices = editor.system("list");
        input = find(devices["inputs"],"Tihulu Test Keys " + suffix);
        output = find(devices["outputs"],"Tihulu Test Synth " + suffix);
        if (input.isEmpty() || output.isEmpty()) juce::Thread::sleep(10);
    }
    if (input.isEmpty() || output.isEmpty())
        std::cout << "Available CoreMIDI endpoints " << juce::JSON::toString(editor.system("list"), true) << std::endl;
    require(input.isNotEmpty() && output.isNotEmpty(), "Virtual CoreMIDI endpoints missing from Pocket picker");
    std::cout << "Selected CoreMIDI source " << input << " and destination " << output << std::endl;
    const auto token = editor.system("open",{}, {},input,output)["token"].toString();
    require(token.isNotEmpty(), "Could not open both selected CoreMIDI endpoints");
    editor.system("exchange",token,juce::JSON::parse("[[145,68,88],[237,128,64]]"),{},{},400);
    // Keep the same live lease as the browser while observing the rejected batch.
    // On a busy runner, 150 separate sleeps can otherwise outlast its 8 s lease.
    require(!synth.has("[145,68,88]", [&] { editor.system("exchange",token); }),
            "Malformed batch partially played on the synth");
    const auto batch = juce::JSON::parse("[[145,68,91],[177,64,127],[225,33,73]]");
    editor.system("exchange",token,batch);
    require(synth.has("[145,68,91]") && synth.has("[177,64,127]") && synth.has("[225,33,73]"),
            "Pocket part note, pedal or bend did not arrive on the selected CoreMIDI destination");
    endpoints.keyboard->sendMessageNow(juce::MidiMessage::noteOn(3,63,juce::uint8(105)));
    bool sawKeyboard = false;
    for (int retry = 0; retry < 150 && !sawKeyboard; ++retry) {
        auto incoming = editor.system("exchange",token)["messages"];
        if (const auto* messages = incoming.getArray()) for (const auto& bytes : *messages)
            if (bytes == juce::JSON::parse("[146,63,105]")) sawKeyboard = true;
        if (!sawKeyboard) { juce::Thread::sleep(10); continue; }
        auto fields = juce::var(new juce::DynamicObject());
        fields.getDynamicObject()->setProperty("midi",incoming);
        require(bool(editor.post(fields)["ok"]), "DAW output rejected incoming keyboard notes");
    }
    juce::MidiBuffer rendered;
    juce::AudioBuffer<float> audio(2,128); audio.clear();
    plugin.processBlock(audio,rendered);
    bool dawReceived = false;
    for (const auto event : rendered)
        if (event.numBytes == 3 && event.data[0] == 146 && event.data[1] == 63 && event.data[2] == 105)
            dawReceived = true;
    require(sawKeyboard && dawReceived, "Native keyboard failed to reach the DAW track");
    editor.system("close",token);
    require(synth.has("[129,68,0]") && synth.has("[177,64,0]") && synth.has("[225,0,64]"),
            "Disconnect left a held note, sustain or pitch bend on the external synth");
    editor.system("exchange",token,batch,{},{},409);
    std::cout << "CoreMIDI virtual keyboard -> Pocket -> DAW and Pocket -> virtual synth, including disconnect release.\n";
}
#endif
}

int main(int argc, char** argv) {
    try {
        require(argc == 2, "Pass the packaged editor archive");
       #if JUCE_MAC
        [NSApplication sharedApplication];
        [NSApp setActivationPolicy:NSApplicationActivationPolicyAccessory];
       #endif
        juce::ScopedJuceInitialiser_GUI gui;
       #if JUCE_MAC
        [NSApp finishLaunching];
       #endif
        std::unique_ptr<juce::AudioProcessor> plugin(createPluginFilter());
        plugin->prepareToPlay(48000,128);
        auto& session = dynamic_cast<StudioSession&>(*plugin);
        const auto address = session.openStudioForArchive(juce::File::getCurrentWorkingDirectory().getChildFile(argv[1]));
       #if JUCE_MAC
        VirtualDevices endpoints;
       #endif
        std::exception_ptr failure;
        std::atomic<bool> finished {false};
        juce::WaitableEvent dispatchReady;
        // Start HTTP traffic only after JUCE has serviced a main-thread callback.
        juce::MessageManager::callAsync([&] { dispatchReady.signal(); });
        std::thread browser([&] {
            if (!dispatchReady.wait(5000)) {
                failure = std::make_exception_ptr(std::runtime_error("Main-thread MIDI dispatch did not start"));
                finished = true;
               #if !JUCE_MAC
                juce::MessageManager::getInstance()->stopDispatchLoop();
               #endif
                return;
            }
            try {
                Editor editor(address);
                require(bool(editor.boot["pocketBluetoothSetup"]) == pocketBluetooth::available(),
                        "System pairing action does not match the host's available Bluetooth setup");
                const auto devices = editor.system("list");
                require(bool(devices["ok"]) && devices["inputs"].isArray() && devices["outputs"].isArray(),
                        "System ports did not reach the device picker");
                editor.system("open",{},{},{},{},400);
                editor.system("exchange","unknown",{},{},{},409);
               #if JUCE_MAC
                coreMidi(editor,*plugin,endpoints);
               #endif
            } catch (...) { failure = std::current_exception(); }
            finished = true;
           #if !JUCE_MAC
            juce::MessageManager::getInstance()->stopDispatchLoop();
           #endif
        });
       #if JUCE_MAC
        while (!finished.load()) {
            @autoreleasepool {
                [[NSRunLoop mainRunLoop] runUntilDate:[NSDate dateWithTimeIntervalSinceNow:0.01]];
            }
        }
       #else
        juce::MessageManager::getInstance()->runDispatchLoop();
       #endif
        browser.join();
        if (failure) std::rethrow_exception(failure);
        session.stopStudio();
        plugin->releaseResources();
        std::cout << "PASS Pocket system MIDI editor and session checks\n";
        return 0;
    } catch (const std::exception& e) { std::cerr << "FAIL " << e.what() << '\n'; return 1; }
}
