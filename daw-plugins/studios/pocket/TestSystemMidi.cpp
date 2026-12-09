// SPDX-License-Identifier: AGPL-3.0-only
#include <juce_audio_devices/juce_audio_devices.h>
#include <juce_audio_processors/juce_audio_processors.h>
#include "../StudioSession.h"
#include <iostream>
#include <stdexcept>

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
        int status = 0;
        auto options = juce::URL::InputStreamOptions(juce::URL::ParameterHandling::inAddress)
            .withConnectionTimeoutMs(3000).withStatusCode(&status)
            .withExtraHeaders("Origin: " + origin + "\r\nContent-Type: application/json\r\n");
        auto address = juce::URL(url);
        if (data.isNotEmpty()) address = address.withPOSTData(data);
        auto stream = address.createInputStream(options);
        if (status != expected) throw std::runtime_error("Unexpected loopback HTTP status " + std::to_string(status) + " (expected " + std::to_string(expected) + ") on " + url.fromLastOccurrenceOf("/", false, false).toStdString());
        return stream ? stream->readEntireStreamAsString() : juce::String{};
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
    bool has(const char* value) {
        const auto message = juce::JSON::parse(value);
        for (int attempt = 0; attempt < 150; ++attempt) {
            { const juce::ScopedLock guard(lock); if (heard.contains(message)) return true; }
            juce::Thread::sleep(10);
        }
        return false;
    }
};

void coreMidi(Editor& editor, juce::AudioProcessor& plugin) {
    Synth synth;
    const auto suffix = juce::Uuid().toString().substring(0,8);
    auto keyboard = juce::MidiOutput::createNewDevice("Tihulu Test Keys " + suffix);
    auto speaker = juce::MidiInput::createNewDevice("Tihulu Test Synth " + suffix, &synth);
    require(keyboard && speaker, "CoreMIDI could not create virtual source and destination");
    speaker->start();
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
    require(input.isNotEmpty() && output.isNotEmpty(), "Virtual CoreMIDI endpoints missing from Pocket picker");
    const auto token = editor.system("open",{}, {},input,output)["token"].toString();
    require(token.isNotEmpty(), "Could not open both selected CoreMIDI endpoints");
    editor.system("exchange",token,juce::JSON::parse("[[145,68,88],[237,128,64]]"),{},{},400);
    require(!synth.has("[145,68,88]"), "Malformed batch partially played on the synth");
    keyboard->sendMessageNow(juce::MidiMessage::noteOn(3,63,juce::uint8(105)));
    const auto batch = juce::JSON::parse("[[145,68,91],[177,64,127],[225,33,73]]");
    editor.system("exchange",token,batch);
    require(synth.has("[145,68,91]") && synth.has("[177,64,127]") && synth.has("[225,33,73]"),
            "Pocket part note, pedal or bend did not arrive on the selected CoreMIDI destination");
    bool sawKeyboard = false;
    for (int retry = 0; retry < 150 && !sawKeyboard; ++retry) {
        // A poll can already have drained the first event in the outgoing exchange.
        if (retry == 0) keyboard->sendMessageNow(juce::MidiMessage::noteOn(3,63,juce::uint8(105)));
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
    speaker->stop();
    std::cout << "CoreMIDI virtual keyboard -> Pocket -> DAW and Pocket -> virtual synth, including disconnect release.\n";
}
#endif
}

int main(int argc, char** argv) {
    try {
        require(argc == 2, "Pass the packaged editor archive");
        juce::ScopedJuceInitialiser_GUI gui;
        std::unique_ptr<juce::AudioProcessor> plugin(createPluginFilter());
        plugin->prepareToPlay(48000,128);
        auto& session = dynamic_cast<StudioSession&>(*plugin);
        Editor editor(session.openStudioForArchive(juce::File::getCurrentWorkingDirectory().getChildFile(argv[1])));
        const auto devices = editor.system("list");
        require(bool(devices["ok"]) && devices["inputs"].isArray() && devices["outputs"].isArray(),
                "System ports did not reach the device picker");
        editor.system("open",{},{},{},{},400);
        editor.system("exchange","unknown",{},{},{},409);
       #if JUCE_MAC
        coreMidi(editor,*plugin);
       #endif
        session.stopStudio();
        plugin->releaseResources();
        std::cout << "PASS Pocket system MIDI editor and session checks\n";
        return 0;
    } catch (const std::exception& e) { std::cerr << "FAIL " << e.what() << '\n'; return 1; }
}
