// SPDX-License-Identifier: AGPL-3.0-only
#include <juce_audio_processors/juce_audio_processors.h>
#include "../studios/StudioSession.h"
#include <array>
#include <iostream>
#include <stdexcept>
#include <vector>

namespace {
void require(bool condition, const juce::String& reason)
{
    if (!condition) throw std::runtime_error(reason.toStdString());
}

struct Client
{
    juce::URL entry;
    juce::String base;
    juce::var boot;

    explicit Client(const juce::String& url) : entry(url)
    {
        require(entry.getDomain() == "127.0.0.1" && entry.getPort() > 0, "No loopback editor");
        const auto path = url.substring(entry.getOrigin().length());
        base = path.upToLastOccurrenceOf("/", false, false).upToLastOccurrenceOf("/", false, false) + "/";
        const auto page = request("GET", path);
        require(page.contains("boot.js") && page.contains("bridge.js"), "Actual bundled editor lacks its bridge");
        const auto body = request("GET", base + "boot.js");
        boot = juce::JSON::parse(body.fromFirstOccurrenceOf("=", false, false).dropLastCharacters(1));
        require(boot["client"].toString().isNotEmpty(), "Editor bootstrap failed");
    }

    juce::String request(const juce::String& method, const juce::String& path, const juce::String& body = {}, int expectedCode = 200) const
    {
        juce::StreamingSocket socket;
        require(socket.connect(entry.getDomain(), entry.getPort(), 3000), "Could not contact editor listener");
        const auto origin = entry.getOrigin();
        auto message = method + " " + path + " HTTP/1.1\r\nHost: " + entry.getDomain() + ":" + juce::String(entry.getPort())
                     + "\r\nOrigin: " + origin + "\r\nConnection: close\r\nContent-Type: application/json\r\nContent-Length: "
                     + juce::String(static_cast<int>(body.getNumBytesAsUTF8())) + "\r\n\r\n" + body;
        const auto* ptr = message.toRawUTF8();
        int size = static_cast<int>(message.getNumBytesAsUTF8());
        while (size > 0)
        {
            const int sent = socket.write(ptr, size);
            require(sent > 0, "Editor request write failed");
            ptr += sent;
            size -= sent;
        }
        juce::MemoryOutputStream response;
        std::array<char, 8192> buffer {};
        while (socket.waitUntilReady(true, 3000) == 1)
        {
            const auto got = socket.read(buffer.data(), static_cast<int>(buffer.size()), false);
            if (got <= 0) break;
            response.write(buffer.data(), static_cast<size_t>(got));
        }
        const auto text = response.toUTF8();
        require(text.startsWith("HTTP/1.1 " + juce::String(expectedCode) + " "), "Unexpected editor response " + text.upToFirstOccurrenceOf("\r\n", false, false));
        return text.fromFirstOccurrenceOf("\r\n\r\n", false, false);
    }

    juce::var post(const juce::String& fields, int expectedCode = 200) const
    {
        auto packet = juce::JSON::parse(fields);
        packet.getDynamicObject()->setProperty("client", boot["client"]);
        packet.getDynamicObject()->setProperty("revision", boot["revision"]);
        return juce::JSON::parse(request("POST", base + "event", juce::JSON::toString(packet, true), expectedCode));
    }
};

using Events = std::vector<std::vector<juce::uint8>>;
Events render(juce::AudioProcessor& fx, bool withHostNote = false)
{
    juce::AudioBuffer<float> audio(2, 512);
    audio.clear();
    audio.setSample(0, 42, 0.375f);
    juce::MidiBuffer midi;
    if (withHostNote) midi.addEvent(juce::MidiMessage::noteOn(13, 76, juce::uint8(100)), 197);
    fx.processBlock(audio, midi);
    require(audio.getSample(0, 42) == 0.375f, "HTTP controller changed the DAW audio");
    Events result;
    for (const auto e : midi)
    {
        require(e.samplePosition == (e.data[0] == 0x9c ? 197 : 0), "MIDI sample position changed");
        result.emplace_back(e.data, e.data + e.numBytes);
    }
    return result;
}

#if TIHULU_TEST_GAMEPAD_RETURN
void run(const juce::File& archive)
{
    std::unique_ptr<juce::AudioProcessor> fx(createPluginFilter());
    fx->prepareToPlay(48000, 512);
    auto& session = dynamic_cast<StudioSession&>(*fx);
    Client editor(session.openStudioForArchive(archive));
    require(bool(editor.boot["gamepadRumble"]), "Missing Gamepad FX return capability");
    const auto poll = R"({"rumbleChannels":[10,2]})";
    auto attack = [&](bool bypass = false) {
        juce::AudioBuffer<float> audio(2, 512);
        audio.clear();
        juce::MidiBuffer midi;
        midi.addEvent(juce::MidiMessage::noteOn(10,36,juce::uint8(26)), 23);
        midi.addEvent(juce::MidiMessage::noteOn(2,41,juce::uint8(114)), 118);
        midi.addEvent(juce::MidiMessage::noteOn(1,63,juce::uint8(99)), 130);
        midi.addEvent(juce::MidiMessage::noteOff(10,36), 240);
        midi.addEvent(juce::MidiMessage::controllerEvent(10,21,91), 310);
        if (bypass) fx->processBlockBypassed(audio,midi); else fx->processBlock(audio,midi);
        std::vector<int> offsets;
        for (auto event : midi) offsets.push_back(event.samplePosition);
        require(offsets == std::vector<int>{23,118,130,240,310}, "Host track input or timing changed");
    };
    attack();
    require(editor.post(poll)["rumbleNotes"].size() == 0, "Notes before opt-in replayed");
    attack();
    const auto reply = juce::JSON::toString(editor.post(poll)["rumbleNotes"],true).removeCharacters(" ");
    require(reply == "[[153,36,26],[145,41,114]]", "Return velocity, channel or attack filter changed: " + reply);
    require(editor.post(poll)["rumbleNotes"].size() == 0, "Host notes were replayed");
    editor.post(R"({"midi":[[153,42,99]]})");
    render(*fx);
    require(editor.post(poll)["rumbleNotes"].size() == 0, "Local editor note echoed into return");
    editor.post(R"({"rumbleChannels":[17,2]})",400);
    editor.post(R"({"midi":[[137,42,0]]})");
    render(*fx);
    attack(true);
    require(editor.post(poll)["rumbleNotes"].size() == 0, "Bypassed track vibrated");
    attack();
    editor.post(R"({"op":"panic"})");
    require(editor.post(poll)["rumbleNotes"].size() == 0, "Pending vibration survived panic");
    editor.post(R"({"rumbleChannels":[0,0]})");
    attack();
    require(editor.post(poll)["rumbleNotes"].size() == 0, "Disabled track retained notes");
    session.stopStudio();
    fx->releaseResources();
}
#else
void run(const juce::File& archive)
{
    std::unique_ptr<juce::AudioProcessor> fx(createPluginFilter());
    fx->prepareToPlay(48000, 512);
    juce::AudioProcessor::TrackProperties track;
    track.name = "Vintage Mellotron";
    fx->updateTrackProperties(track);
    auto& session = dynamic_cast<StudioSession&>(*fx);
    Client browser(session.openStudioForArchive(archive));
    require(browser.boot["hostContext"]["trackName"].toString() == "Vintage Mellotron",
            "AU/VST3 track context did not reach the editor bootstrap");
    require(browser.boot["hostContext"]["programs"].size() == 0, "An unopened instrument program was invented");
    track.name = "Solo Flute";
    fx->updateTrackProperties(track);
    require(browser.post(R"({"midi":[]})")["hostContext"]["trackName"].toString() == "Solo Flute",
            "The editor heartbeat missed the changed track context");
    track.name.reset();
    fx->updateTrackProperties(track);
    require(browser.post(R"({"midi":[]})")["hostContext"]["trackName"].toString() == "Solo Flute",
            "A partial host property update cleared its track name");

    const auto hostInput = [&fx](const Events& input) {
        juce::MidiBuffer hostMidi;
        for (const auto& bytes : input) hostMidi.addEvent(bytes.data(), static_cast<int>(bytes.size()), 91);
        juce::AudioBuffer<float> audio(2, 512);
        audio.clear();
        fx->processBlock(audio, hostMidi);
        Events output;
        for (const auto event : hostMidi) {
            require(event.samplePosition == 91, "Host program observation changed MIDI timing");
            output.emplace_back(event.data, event.data + event.numBytes);
        }
        require(output == input, "Host program observation changed MIDI messages");
    };
    hostInput({{0xc2,73}, {0xcf,127}});
    auto programs = browser.post(R"({"midi":[]})")["hostContext"]["programs"];
    require(programs.size() == 2 && static_cast<int>(programs[0]["channel"]) == 3
            && static_cast<int>(programs[0]["program"]) == 73 && programs[0]["bankMSB"].isVoid()
            && static_cast<int>(programs[1]["channel"]) == 16 && static_cast<int>(programs[1]["program"]) == 127,
            "Program context lost its MIDI channel or invented an unknown bank");
    hostInput({{0xb2,0,5}, {0xb2,32,2}});
    programs = browser.post(R"({"midi":[]})")["hostContext"]["programs"];
    require(programs[0]["bankMSB"].isVoid(), "Bank selection applied before its program change");
    hostInput({{0xc2,74}});
    programs = browser.post(R"({"midi":[]})")["hostContext"]["programs"];
    require(static_cast<int>(programs[0]["program"]) == 74 && static_cast<int>(programs[0]["bankMSB"]) == 5
            && static_cast<int>(programs[0]["bankLSB"]) == 2, "Program context lost its applied bank");
    track.name = "";
    fx->updateTrackProperties(track);
    require(browser.post(R"({"midi":[]})")["hostContext"]["trackName"].toString().isEmpty(),
            "The editor retained a removed host track name");
    require(render(*fx).empty(), "Opening editor started the instrument");
    browser.post(R"({"seq":1,"midi":[[145,70,100],[224,255,64]],"storage":{"bad":"value"}})", 400);
    require(render(*fx).empty(), "A malformed batch partially played");
    browser.post(R"({"seq":3,"op":"panic"})");
    browser.post(R"({"seq":2,"midi":[[145,70,100]]})");
    require(render(*fx).empty(), "A late HTTP request played a note after panic");
    browser.post(R"({"seq":4,"midi":[[177,101,0],[177,100,0],[177,6,2],[225,64,67],[145,60,95],[226,40,60],[146,67,99]],"storage":{"hand.preset":"Hicaz 7"}})");
    require(render(*fx, true) == Events{{0xb1,101,0},{0xb1,100,0},{0xb1,6,2},{0xe1,64,67},
        {0x91,60,95},{0xe2,40,60},{0x92,67,99},{0x9c,76,100}}, "HTTP chord or host input lost tuning or ordering");
    // The Pocket panel can play beside a tuned chord on a different MIDI channel.
    // Exercise both data bytes of pitch bend, a custom CC and a latched pedal.
    browser.post(R"({"seq":5,"midi":[[233,37,106],[185,74,95],[185,77,34],[185,102,88],[185,64,127]]})");
    require(render(*fx) == Events{{0xe9,37,106},{0xb9,74,95},{0xb9,77,34},{0xb9,102,88},{0xb9,64,127}},
            "Panel controls lost their value, order or destination channel");
    browser.post(R"({"seq":6,"midi":[[185,103,54],[185,104,97],[185,116,88]]})");
    require(render(*fx) == Events{{0xb9,103,54},{0xb9,104,97},{0xb9,116,88}},
            "String and synth controls did not reach the track");
    browser.post(R"({"seq":7,"midi":[[185,103,0]]})");
    require(render(*fx) == Events{{0xb9,103,0}}, "Individual reset changed another control or released a note");
    juce::MemoryBlock state;
    fx->getStateInformation(state);
    require(state.getSize() > 0, "No DAW state");
    std::unique_ptr<juce::AudioProcessor> second(createPluginFilter());
    second->prepareToPlay(48000, 512);
    auto& secondSession = dynamic_cast<StudioSession&>(*second);
    auto secondUrl = secondSession.openStudioForArchive(archive);
    Client other(secondUrl);
    require(other.boot["storage"]["hand.preset"].isVoid() && render(*second).empty(), "Independent instances shared notes or presets");
    require(other.boot["hostContext"]["programs"].size() == 0
            && other.boot["hostContext"]["trackName"].toString().isEmpty(), "Independent instances shared host metadata");
    second->setStateInformation(state.getData(), static_cast<int>(state.getSize()));
    require(static_cast<bool>(other.post(R"({"midi":[]})")["reload"]), "Open editor missed a project recall");
    Client restored(secondUrl);
    require(restored.boot["storage"]["hand.preset"].toString() == "Hicaz 7" && render(*second).empty(),
            "DAW recall lost the preset or replayed a note");
    fx->setStateInformation(state.getData(), static_cast<int>(state.getSize()));
    Client recalled(session.openStudioForArchive(archive));
    require(recalled.boot["hostContext"]["programs"].size() == 0, "A recalled preset retained a previous host program");
    // The browser's previous lease was revoked by recall, so the new lease owns cleanup.
    recalled.post(R"({"op":"close"})");
    require(render(*fx) == Events{{0x81,60,0},{0xe1,0,64},{0x82,67,0},{0xe2,0,64},{0xb9,64,0},{0xe9,0,64}},
            "Closing the browser did not release its notes, bends and latched pedal");
    secondSession.stopStudio();
    session.stopStudio();
    second->releaseResources();
    fx->releaseResources();
}
#endif
}

int main(int argc, char** argv)
{
    try
    {
        require(argc == 2, "Pass the packaged editor ZIP");
        juce::ScopedJuceInitialiser_GUI init;
        run(juce::File::getCurrentWorkingDirectory().getChildFile(argv[1]));
       #if TIHULU_TEST_GAMEPAD_RETURN
        std::cout << "PASS Gamepad FX DAW returns: velocity, channel filtering, single delivery, passthrough, bypass and panic\n";
       #else
        std::cout << "PASS native HTTP editor to processor: microtonal MIDI, track passthrough, project recall, isolation and disconnect\n";
       #endif
    }
    catch (const std::exception& e)
    {
        std::cerr << "FAIL " << e.what() << '\n';
        return 1;
    }
}
