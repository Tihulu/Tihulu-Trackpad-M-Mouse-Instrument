// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include <juce_core/juce_core.h>
#include "ScaleCatalogue.h"
#include <array>
#include <cmath>
#include <optional>

namespace tihulu::scale {
struct SongChord {
    juce::String label;
    std::array<double, 8> pitches{};
    int count = 0;
};
struct SongBank {
    juce::String id, title, scaleID, meter, tempoKind, sourceURL, tempoURL, search;
    int scale = 0, tonic = 60, bpm = 90;
    std::array<SongChord, 5> chords;
};
inline juce::String songSearch(juce::String text) {
    text = text.toLowerCase();
    for (auto pair : std::initializer_list<std::pair<juce::juce_wchar, juce::juce_wchar>>{
             {0xe7,'c'}, {0x131,'i'}, {0x11f,'g'}, {0xf6,'o'}, {0x15f,'s'}, {0xfc,'u'},
             {0xe2,'a'}, {0xee,'i'}, {0xfb,'u'}, {0xe9,'e'}, {0xe8,'e'}, {0x259,'e'}, {0x18f,'e'}, {0x130,'i'},
             {0xc7,'c'}, {0xd6,'o'}, {0xdc,'u'}, {0x15e,'s'}, {0x11e,'g'},
             {0xe1,'a'}, {0xe0,'a'}, {0xe3,'a'}, {0xe4,'a'}, {0xf3,'o'}, {0xf2,'o'}, {0xf1,'n'}})
        text = text.replaceCharacter(pair.first, pair.second);
    return text;
}
inline std::optional<SongBank> songBank(const juce::var& value) {
    if (!value.isObject()) return {};
    SongBank song;
    song.id = value["id"].toString(); song.title = value["title"].toString();
    song.scaleID = value["scaleId"].toString(); song.meter = value["meter"].toString();
    song.tempoKind = value["tempoKind"].toString();
    if (song.id.isEmpty() || song.id.length() > 160 || song.title.isEmpty() || song.title.length() > 240) return {};
    const auto number = [&](const char* key, int low, int high) -> std::optional<int> {
        const auto n = value[key];
        if (!(n.isInt() || n.isInt64() || n.isDouble())) return {};
        const auto raw = static_cast<double>(n);
        if (!std::isfinite(raw) || raw != std::floor(raw) || raw < low || raw > high) return {};
        return static_cast<int>(raw);
    };
    const auto tonic = number("tonicMidi", 0, 127), bpm = number("bpm", 1, 400);
    if (!tonic || !bpm) return {};
    song.tonic = *tonic; song.bpm = *bpm;
    bool found = false;
    for (int i = 0; i < static_cast<int>(std::size(presets)); ++i)
        if (song.scaleID == juce::String::fromUTF8(presets[i].id)) { song.scale = i; found = true; break; }
    if (!found) return {};
    const auto link = [](const juce::var& source) {
        auto url = source["url"].toString();
        if (url.startsWith("./")) url = "https://tihulu.github.io/Tihulu-Trackpad-M-Mouse-Instrument/camera/" + url.substring(2);
        return url.startsWith("https://") && url.length() <= 2048 ? url : juce::String{};
    };
    song.sourceURL = link(value["source"]); song.tempoURL = link(value["tempoSource"]);
    auto* chords = value["chords"].getArray();
    if (chords == nullptr || chords->size() != 5) return {};
    for (int i = 0; i < 5; ++i) {
        const auto& chord = chords->getReference(i);
        auto& target = song.chords[static_cast<size_t>(i)];
        target.label = chord["label"].toString();
        auto* notes = chord["notes"].getArray();
        if (target.label.isEmpty() || target.label.length() > 100 || notes == nullptr || notes->isEmpty() || notes->size() > 8) return {};
        for (const auto& note : *notes) {
            const auto key = note["midi"], cents = note["cents"];
            if (!(key.isInt() || key.isInt64()) || !(cents.isDouble() || cents.isInt() || cents.isInt64())) return {};
            const auto originalMidi = static_cast<juce::int64>(key);
            if (originalMidi < 0 || originalMidi > 127) return {};
            const auto midi = static_cast<int>(originalMidi); const auto offset = static_cast<double>(cents);
            const double pitch = midi + offset / 100.0;
            if (midi < 0 || midi > 127 || !std::isfinite(offset) || std::abs(offset) > 1200 || pitch < 0 || pitch > 127) return {};
            target.pitches[static_cast<size_t>(target.count++)] = pitch;
        }
    }
    auto searchable = song.title + " " + song.scaleID + " " + juce::String::fromUTF8(presets[song.scale].label);
    for (const char* key : {"titleTR", "artist", "composer", "country", "tradition", "category", "aliases"}) {
        const auto field = value[key];
        if (const auto* values = field.getArray()) for (const auto& alias : *values) searchable += " " + alias.toString();
        else searchable += " " + field.toString();
    }
    song.search = songSearch(searchable);
    return song;
}
}

// Testable, non-render-thread operations shared by the native editor and host checks.
class ScaleSongSession {
public:
    virtual ~ScaleSongSession() = default;
    virtual juce::Array<tihulu::scale::SongBank> songBanks() const = 0;
    virtual bool loadSong(const juce::String&) = 0;
    virtual juce::String loadedSongID() const = 0;
    virtual void holdSongPad(int, bool) = 0;
    virtual unsigned songRevision() const = 0;
};
