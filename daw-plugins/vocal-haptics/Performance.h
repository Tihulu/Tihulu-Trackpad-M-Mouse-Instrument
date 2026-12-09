// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include "../dictation/VoiceText.h"
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>

namespace tihulu::vocal {
using voice::Phrase;
using voice::Syllable;
enum class Mode { words, notes, together };

// Compact trivially copyable cue for publication to the physical-output thread.
struct Cue {
    double note = 60;
    unsigned velocity = 0, vowel = 9, accent = 0, attack = 0;
    bool onset = false;
    std::uint32_t pack() const {
        if (velocity == 0) return 0;
        const auto key = std::uint32_t(std::lround(std::clamp(note, 0.0, 127.9375) * 16));
        return key | (vowel << 11) | (velocity << 15) | (accent << 22) | (attack << 29)
               | (std::uint32_t(onset) << 31);
    }
    static Cue unpack(std::uint32_t word) {
        return {double(word & 2047) / 16, (word >> 15) & 127u, (word >> 11) & 15u,
                (word >> 22) & 127u, (word >> 29) & 3u, bool(word >> 31)};
    }
};

struct Frame {
    double carrier, overtone, mix, level, durationMs;
    static Frame from(Cue cue) {
        double hz = 440 * std::exp2((cue.note - 69) / 12);
        // Keep the pitch class audible to Studio's admitted actuator range.
        while (hz < 98) hz *= 2;
        while (hz > 3951) hz *= 0.5;
        constexpr double ratios[] = {2, 3, 1.5, 4, 1.25, 2.5, 1.5, 3.5, 2};
        const bool vocal = cue.vowel < std::size(ratios);
        double harmonic = vocal ? hz * ratios[cue.vowel] : hz;
        while (harmonic > 3951) harmonic *= 0.5;
        const double accent = cue.accent / 127.0;
        const double level = 0.54 * (cue.velocity / 127.0) * (vocal ? (0.50 + 0.50 * accent) : 1.0);
        const double mix = vocal ? (0.12 + 0.045 * (cue.vowel % 5) + (cue.onset ? 0.035 * cue.attack : 0)) : 0;
        return {hz, harmonic, mix, cue.onset ? level * 1.22 : level,
                vocal && cue.onset ? 17.0 + 4.0 * cue.attack : 30.0};
    }
};

class Performance {
public:
    void prepare(double newRate) {
        rate = std::isfinite(newRate) && newRate >= 8000 ? std::min(newRate, 768000.0) : 48000.0;
        stop();
    }
    void stop() {
        keys = {};
        pedals = {};
        bends = {};
        expression.fill(127);
        expressionOwner = -1;
        activeKey = -1;
        serial = 0;
        preview = false;
        sounding = false;
        cursor = -1;
        remaining = elapsed = 0;
        singer.reset(rate);
    }
    void configure(Mode nextMode, int nextChannel, int syllableMs) {
        if (mode != nextMode || channel != nextChannel) stop();
        mode = nextMode;
        channel = nextChannel;
        step = std::max(1, int(rate * std::clamp(syllableMs, 100, 1200) / 1000));
    }
    void setPhrase(const Phrase& next) {
        stop();
        phrase = next;
    }
    void playText() {
        if (mode == Mode::notes || phrase.count == 0) return;
        // An explicitly started reading runs once, even without a MIDI event.
        preview = true;
        cursor = -1;
        nextSyllable();
    }
    void midi(const std::uint8_t* data, int bytes) {
        if (bytes < 1) return;
        if (data[0] == 0xff) { stop(); return; }
        if (bytes < 3 || data[0] < 0x80 || data[0] >= 0xf0 || data[1] > 127 || data[2] > 127) return;
        const int ch = data[0] & 15;
        if (mode == Mode::words || (channel && channel != ch + 1)) return;
        const int command = data[0] & 0xf0, key = ch * 128 + data[1];
        if (command == 0x90 && data[2]) {
            auto& k = keys[size_t(key)];
            if (k.held < 255) ++k.held;
            k.order = ++serial;
            k.velocity = data[2];
            activeKey = key;
            preview = false;
            if (mode == Mode::together && phrase.count) {
                if (cursor + 1 >= int(phrase.count)) cursor = -1;
                nextSyllable();
            } else {
                cursor = -1;
                articulate();
            }
        } else if (command == 0x80 || command == 0x90) {
            auto& k = keys[size_t(key)];
            if (k.held) --k.held;
            if (!k.held && !pedals[size_t(ch)]) {
                k = {};
                if (activeKey == key) selectHeld();
            }
        } else if (command == 0xe0) {
            bends[size_t(ch)] = (int(data[1]) + 128 * int(data[2]) - 8192) / 4096.0;
            if (activeKey >= 0 && activeKey / 128 == ch) singer.pitch(pitch());
        } else if (command == 0xb0) {
            if (data[1] == 11) {
                expression[size_t(ch)] = data[2];
            } else if (data[1] == 64) {
                pedals[size_t(ch)] = data[2] >= 64;
                if (!pedals[size_t(ch)]) clearReleased(ch);
            } else if (data[1] == 120 || data[1] == 123) {
                for (int i = ch * 128; i < (ch + 1) * 128; ++i) keys[size_t(i)] = {};
                pedals[size_t(ch)] = false;
                if (activeKey >= 0 && activeKey / 128 == ch) selectHeld();
            } else if (data[1] == 121) {
                pedals[size_t(ch)] = false;
                bends[size_t(ch)] = 0;
                expression[size_t(ch)] = 127;
                clearReleased(ch);
                if (activeKey >= 0 && activeKey / 128 == ch) singer.pitch(pitch());
            }
        }
    }
    float sample() {
        const float output = singer.sample() * (currentExpression() / 127.0f);
        if (sounding) {
            if (elapsed < step) ++elapsed;
            if (remaining > 0 && --remaining == 0) {
                if (cursor >= 0 && cursor + 1 < int(phrase.count)) nextSyllable();
                else if (preview) { preview = sounding = false; singer.stop(); }
            }
        }
        return output;
    }
    Cue cue() const {
        if (!sounding) return {};
        const bool vocal = cursor >= 0 && mode != Mode::notes;
        const Syllable s = vocal ? phrase.syllables[size_t(cursor)] : Syllable{};
        const unsigned velocity = (sourceVelocity() * currentExpression() + 63u) / 127u;
        return {pitch(), velocity, vocal ? unsigned(s.vowel) : 9u,
                vocal ? unsigned(s.accent) : 0u, vocal ? unsigned(s.attack) : 0u,
                elapsed < int(rate * 0.045)};
    }
    int expressionChannel() const { return expressionOwner; }
    unsigned attacks() const { return onsetCount; }
    int syllable() const { return sounding ? cursor : -1; }
private:
    struct Key { std::uint32_t order = 0; std::uint8_t held = 0, velocity = 0; };
    std::array<Key, 16 * 128> keys {};
    std::array<bool, 16> pedals {};
    std::array<double, 16> bends {};
    std::array<std::uint8_t, 16> expression {};
    // Retain channel ownership through the audible release tail.
    int expressionOwner = -1;
    Phrase phrase {};
    voice::Singer singer;
    Mode mode = Mode::together;
    int channel = 0, cursor = -1, activeKey = -1, remaining = 0, elapsed = 0, step = 12000;
    unsigned serial = 0, onsetCount = 0;
    double rate = 48000;
    bool sounding = false, preview = false;

    unsigned currentExpression() const { return expressionOwner < 0 ? 127u : expression[size_t(expressionOwner)]; }
    unsigned sourceVelocity() const { return preview || activeKey < 0 ? 96u : keys[size_t(activeKey)].velocity; }
    double pitch() const {
        if (!preview && activeKey >= 0) return (activeKey % 128) + bends[size_t(activeKey / 128)];
        if (cursor < 0) return 55;
        const auto& s = phrase.syllables[size_t(cursor)];
        return 55.0 + (int(s.vowel) % 4) + (s.accent >= 96 ? 1 : 0);
    }
    void articulate() {
        const auto s = cursor < 0 ? Syllable{} : phrase.syllables[size_t(cursor)];
        expressionOwner = preview || activeKey < 0 ? -1 : activeKey / 128;
        singer.start(s, pitch(), sourceVelocity() / 127.0f);
        elapsed = 0;
        remaining = cursor < 0 ? 0 : step;
        sounding = true;
        ++onsetCount;
    }
    void nextSyllable() { ++cursor; articulate(); }
    void selectHeld() {
        std::uint32_t newest = 0;
        activeKey = -1;
        for (size_t i = 0; i < keys.size(); ++i)
            if (keys[i].order > newest) { newest = keys[i].order; activeKey = int(i); }
        if (preview) return;
        if (activeKey >= 0) {
            expressionOwner = activeKey / 128;
            singer.pitch(pitch());
        } else { sounding = false; singer.stop(); }
    }
    void clearReleased(int ch) {
        for (int i = ch * 128; i < (ch + 1) * 128; ++i)
            if (!keys[size_t(i)].held) keys[size_t(i)] = {};
        if (activeKey >= 0 && !keys[size_t(activeKey)].order) selectHeld();
    }
};
}
