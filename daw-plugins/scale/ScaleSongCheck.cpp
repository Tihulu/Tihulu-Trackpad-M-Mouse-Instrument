// SPDX-License-Identifier: AGPL-3.0-only
#include <juce_audio_processors/juce_audio_processors.h>
#include "SongLibrary.h"
#include "SongCatalogue.h"
#include "../studios/StudioSession.h"
#include "../studios/SongSourceLinks.h"
#include <iostream>
#include <stdexcept>
#if JUCE_LINUX
#include "../tests/X11TestEnvironment.h"
#endif

namespace {
void require(bool ok, const char* message) { if (!ok) throw std::runtime_error(message); }
struct Client {
    juce::URL entry;
    juce::String base;
    juce::var boot;
    explicit Client(juce::String url) : entry(url) {
        require(entry.getDomain() == "127.0.0.1" && entry.getPort() > 0, "Missing import session");
        auto path = url.substring(entry.getOrigin().length());
        base = path.upToLastOccurrenceOf("/", false, false).upToLastOccurrenceOf("/", false, false) + "/";
        require(request("GET", path).contains("../bridge.js"), "Packaged importer lost its project bridge");
        const auto script = request("GET", base + "boot.js");
        boot = juce::JSON::parse(script.fromFirstOccurrenceOf("=", false, false).dropLastCharacters(1));
        require(boot["client"].toString().isNotEmpty(), "Missing session client");
    }
    juce::String request(juce::String method, juce::String path, juce::String body = {}, int status = 200) {
        juce::StreamingSocket socket;
        require(socket.connect(entry.getDomain(), entry.getPort(), 3000), "Cannot reach import session");
        const auto packet = method + " " + path + " HTTP/1.1\r\nHost: " + entry.getDomain() + ":" + juce::String(entry.getPort())
            + "\r\nOrigin: " + entry.getOrigin() + "\r\nContent-Type: application/json\r\nContent-Length: "
            + juce::String(static_cast<int>(body.getNumBytesAsUTF8())) + "\r\nConnection: close\r\n\r\n" + body;
        const char* bytes = packet.toRawUTF8(); int count = static_cast<int>(packet.getNumBytesAsUTF8());
        while (count > 0) { const auto n = socket.write(bytes, count); require(n > 0, "Import write failed"); bytes += n; count -= n; }
        juce::MemoryOutputStream response; std::array<char, 8192> buffer{};
        while (socket.waitUntilReady(true, 3000) == 1) {
            const auto n = socket.read(buffer.data(), static_cast<int>(buffer.size()), false);
            if (n <= 0) break; response.write(buffer.data(), static_cast<size_t>(n));
        }
        const auto text = response.toUTF8();
        require(text.startsWith("HTTP/1.1 " + juce::String(status) + " "), "Unexpected import status");
        return text.fromFirstOccurrenceOf("\r\n\r\n", false, false);
    }
    void save(juce::var storage, int sequence, int status = 200) {
        juce::var packet(new juce::DynamicObject()); auto* obj = packet.getDynamicObject();
        obj->setProperty("client", boot["client"]); obj->setProperty("revision", boot["revision"]);
        obj->setProperty("seq", sequence); obj->setProperty("storage", storage);
        auto result = juce::JSON::parse(request("POST", base + "event", juce::JSON::toString(packet, true), status));
        if (status == 200) require(bool(result["ok"]), "Import was not acknowledged");
    }
};
float render(juce::AudioProcessor& plugin, int blocks = 1, juce::MidiBuffer midi = {}) {
    float peak = 0;
    for (int i = 0; i < blocks; ++i) {
        juce::AudioBuffer<float> audio(2, 512); plugin.processBlock(audio, midi); midi.clear();
        peak = audio.getMagnitude(0, 0, 512);
    }
    return peak;
}
template<class T> T* control(juce::Component& parent, const juce::String& name) {
    for (auto* child : parent.getChildren()) {
        if (auto* typed = dynamic_cast<T*>(child); typed != nullptr
            && (typed->getName() == name || (dynamic_cast<juce::Button*>(typed) != nullptr
                && dynamic_cast<juce::Button*>(typed)->getButtonText() == name))) return typed;
        if (auto* nested = control<T>(*child, name)) return nested;
    }
    return nullptr;
}
void runEditor() {
    struct Check final : juce::Timer {
        std::unique_ptr<juce::AudioProcessor> plugin {createPluginFilter()};
        ScaleSongSession& songs = dynamic_cast<ScaleSongSession&>(*plugin);
        std::unique_ptr<juce::AudioProcessorEditor> editor;
        juce::TextEditor* search = nullptr;
        juce::ComboBox* choice = nullptr;
        juce::TextButton *load = nullptr, *pad = nullptr;
        std::exception_ptr failure;
        int step = 0;
        double deadline = 0;
        Check() {
            plugin->prepareToPlay(48000, 512);
            editor.reset(plugin->createEditorAndMakeActive());
            require(editor != nullptr, "Native song editor is missing");
            editor->addToDesktop(juce::ComponentPeer::windowIsTemporary);
            editor->setVisible(true);
            search = control<juce::TextEditor>(*editor, "Search songs");
            choice = control<juce::ComboBox>(*editor, "Song or chord bank");
            load = control<juce::TextButton>(*editor, "Load song");
            pad = control<juce::TextButton>(*editor, "Song chord pad 1");
            require(search && choice && load && pad, "Native song controls are missing");
            startTimer(60);
        }
        void advance() { ++step; deadline = juce::Time::getMillisecondCounterHiRes() + 3000; }
        bool ready(bool condition, const char* message) {
            if (condition) return true;
            const bool expired = juce::Time::getMillisecondCounterHiRes() >= deadline;
            if (expired)
                std::cerr << "Native song UI phase " << step << ": search=" << search->getText()
                          << ", choices=" << choice->getNumItems() << ", selected=" << choice->getText()
                          << ", loaded=" << songs.loadedSongID() << '\n';
            require(!expired, message);
            return false;
        }
        bool filtered(const char* title) const {
            return choice->getNumItems() == 1
                && tihulu::scale::songSearch(choice->getItemText(0)).contains(title);
        }
        void timerCallback() override {
            try {
                switch (step) {
                    case 0:
                        // Enter text after the native event loop starts. Text
                        // changes and triggerClick are queued JUCE events; a
                        // timer tick does not promise that either has run yet.
                        search->setText("ZOMBIE");
                        advance();
                        break;
                    case 1:
                        if (!ready(filtered("zombie"), "Native search did not filter Zombie")) return;
                        choice->setSelectedItemIndex(0, juce::sendNotificationSync);
                        require(load->isEnabled(), "Native Load stayed disabled after selection");
                        load->triggerClick();
                        advance();
                        break;
                    case 2:
                        if (!ready(songs.loadedSongID() == "cranberries-zombie", "Native Load did not select Zombie")) return;
                        require(pad->isEnabled() && render(*plugin) < 1e-8f, "Loading from native controls replayed a note");
                        pad->setState(juce::Button::buttonDown);
                        require(render(*plugin, 5) > .001f, "Holding the native chord pad produced no audio");
                        pad->setState(juce::Button::buttonNormal);
                        require(render(*plugin, 100) < 1e-5f, "Releasing the native chord pad left a voice");
                        search->setText("GULNIHAL");
                        advance();
                        break;
                    case 3:
                        if (!ready(filtered("gulnihal"), "Native accent-insensitive search lost Gulnihal")) return;
                        choice->setSelectedItemIndex(0, juce::sendNotificationSync);
                        load->triggerClick();
                        advance();
                        break;
                    default:
                        if (!ready(songs.loadedSongID() == "yine-bir-gulnihal", "Native Load lost the makam bank")) return;
                        stopTimer(); juce::MessageManager::getInstance()->stopDispatchLoop();
                }
            } catch (...) {
                failure = std::current_exception(); stopTimer(); juce::MessageManager::getInstance()->stopDispatchLoop();
            }
        }
    } check;
    juce::MessageManager::getInstance()->runDispatchLoop();
    if (check.failure) std::rethrow_exception(check.failure);
    std::cout << "PASS native Scale editor: search, Load and held-pad controls\n";
}
void run(const juce::File& archive) {
    int opened = 0;
    auto request = juce::var(new juce::DynamicObject());
    request.getDynamicObject()->setProperty("token", "current-view");
    const auto source = [&](const char* url, bool expected) {
        request.getDynamicObject()->setProperty("url", url);
        require(studio::songSourceRequest(request, "current-view", true, [&](const juce::String&) { ++opened; }) == expected,
                "Embedded song-source URL policy changed");
    };
    source("https://github.com/Tihulu/Tihulu-Web-Studio/issues/new?title=Song", true);
    source("https://akorlar.com/zombie", true);
    source("https://tabs.ultimate-guitar.com/tab/123", true);
    source("https://songbpm.com/@the-cranberries/zombie", true);
    for (const char* url : {"http://akorlar.com/", "file:///tmp/song", "javascript:alert(1)",
            "https://user:secret@akorlar.com/", "https://akorlar.com:8443/", "https://127.0.0.1/",
            "https://[::1]/", "https://device.local/", "https://app.internal/", "https://-bad.com/"}) source(url, false);
    request.getDynamicObject()->setProperty("url", "https://akorlar.com/zombie");
    const auto open = [&](const juce::String&) { ++opened; };
    require(!studio::songSourceRequest(request, "retired-view", true, open)
        && !studio::songSourceRequest(request, "current-view", false, open) && opened == 4,
        "A stale or inactive embedded document could open a source link");
    std::unique_ptr<juce::AudioProcessor> plugin(createPluginFilter());
    auto& songs = dynamic_cast<ScaleSongSession&>(*plugin);
    const auto all = songs.songBanks();
    require(all.size() == static_cast<int>(tihulu::scale::songCatalogueCount), "Native catalogue dropped a canonical bank");
    bool search = false;
    for (const auto& bank : all) if (bank.id == "yine-bir-gulnihal") search = bank.search.contains("gulnihal");
    require(search, "Accent-insensitive native song search lost Gulnihal");
    require(songs.loadSong("cranberries-zombie"), "Cannot load Zombie");
    for (const auto& bank : all) if (bank.id == "cranberries-zombie") require(bank.bpm == 83 && bank.tempoKind == "recording", "Zombie reference BPM changed");
    plugin->prepareToPlay(48000, 512);
    require(render(*plugin) < 1e-8f, "Loading a bank replayed a note");
    songs.holdSongPad(0, true); songs.holdSongPad(1, true);
    require(render(*plugin, 5) > .001f, "Native song pads produced no audio");
    songs.holdSongPad(0, false); require(render(*plugin, 80) > .0001f, "One pad released its neighbour");
    songs.holdSongPad(1, false); require(render(*plugin, 100) < 1e-5f, "Pad release left a voice");
    juce::MidiBuffer host; host.addEvent(juce::MidiMessage::noteOn(1, 64, juce::uint8(100)), 0);
    require(render(*plugin, 1, host) > .001f, "Host note failed");
    songs.loadSong("yine-bir-gulnihal");
    require(render(*plugin, 2) > .001f, "Loading a bank silenced a DAW-owned note");
    plugin->reset();
    auto& session = dynamic_cast<StudioSession&>(*plugin);
    Client browser(session.openStudioForArchive(archive));
    require(browser.request("GET", browser.base + "shared/song-import-core.mjs").contains("parseSongText"), "Shared importer missing");
    auto raw = juce::JSON::parse(juce::String::fromUTF8(tihulu::scale::songCatalogueJSON));
    auto imported = raw.getArray()->getReference(0).clone(); auto* fields = imported.getDynamicObject();
    fields->setProperty("id", "imported-native-fixture"); fields->setProperty("origin", "imported");
    fields->setProperty("title", "Native import fixture"); fields->setProperty("bpm", 111);
    auto note = juce::var(new juce::DynamicObject()); note.getDynamicObject()->setProperty("midi", 60); note.getDynamicObject()->setProperty("cents", -12.375);
    imported["chords"].getArray()->getReference(0).getDynamicObject()->setProperty("notes", juce::Array<juce::var>{note});
    auto storage = juce::var(new juce::DynamicObject());
    storage.getDynamicObject()->setProperty("tihulu.songImport.v1.imported-native-fixture", juce::JSON::toString(imported, true));
    browser.save(storage, 1);
    require(songs.songBanks().size() == all.size() + 1 && songs.loadSong("imported-native-fixture"), "Import did not reach native library");
    for (const auto& bank : songs.songBanks()) if (bank.id == "imported-native-fixture") {
        require(bank.bpm == 111 && std::abs(bank.chords[0].pitches[0] - 59.87625) < 1e-10, "Import rounded reference BPM or cents");
    }
    auto invalid = storage.clone(); invalid.getDynamicObject()->setProperty("outside-prefix", "{}"); browser.save(invalid, 2, 400);
    auto wide = imported.clone();
    wide["chords"].getArray()->getReference(0)["notes"].getArray()->getReference(0).getDynamicObject()
        ->setProperty("midi", juce::int64(4294967356LL));
    invalid = storage.clone();
    invalid.getDynamicObject()->setProperty("tihulu.songImport.v1.imported-native-fixture", juce::JSON::toString(wide, true));
    browser.save(invalid, 2, 400);
    auto duplicate = imported.clone(); duplicate.getDynamicObject()->setProperty("id", "cranberries-zombie");
    invalid = juce::var(new juce::DynamicObject());
    invalid.getDynamicObject()->setProperty("tihulu.songImport.v1.cranberries-zombie", juce::JSON::toString(duplicate, true));
    browser.save(invalid, 2, 400);
    browser.save(storage, 1, 400);
    songs.holdSongPad(0, true); require(render(*plugin, 2) > .001f, "Imported pad is not playable");
    juce::MemoryBlock state; plugin->getStateInformation(state);
    std::unique_ptr<juce::AudioProcessor> reopened(createPluginFilter());
    reopened->setStateInformation(state.getData(), static_cast<int>(state.getSize())); reopened->prepareToPlay(48000, 512);
    auto& recalled = dynamic_cast<ScaleSongSession&>(*reopened);
    require(recalled.loadedSongID() == "imported-native-fixture" && recalled.songBanks().size() == all.size() + 1, "Project lost imported/selected song");
    require(render(*reopened) < 1e-8f, "Project recall replayed a held pad");
    recalled.holdSongPad(0, true); require(render(*reopened, 2) > .001f, "Recalled exact-pitch bank is silent");
    browser.save(juce::var(new juce::DynamicObject()), 3);
    require(songs.loadedSongID().isEmpty() && render(*plugin, 100) < 1e-5f, "Deleting a held imported bank left a pad voice or selection");
    session.stopStudio();
    std::cout << "PASS native Scale songs: canonical search, Zombie83, owned pads, shared HTTP import, exact cents, validation and silent project recall\n";
}
}
int main(int argc, char** argv) {
    try {
        #if JUCE_LINUX
        tihulu::test::X11TestEnvironment x11;
        #endif
        juce::ScopedJuceInitialiser_GUI juce;
        require(argc == 2, "Pass the song importer ZIP");
        run(juce::File(argv[1])); runEditor(); return 0;
    }
    catch (const std::exception& error) { std::cerr << error.what() << '\n'; return 1; }
}
