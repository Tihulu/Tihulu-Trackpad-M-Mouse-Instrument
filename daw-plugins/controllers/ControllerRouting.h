// SPDX-License-Identifier: AGPL-3.0-only
#pragma once

#include <array>
#include <algorithm>
#include <cstdint>

// Port-local ownership. Hardware MIDI received from the host and editor controls
// can hold the same note or pedal; releasing one owner keeps the other sounding.
namespace tihulu {
struct Wire {
    int status, data1, data2;
};

enum class Release { all, strip, gestures };

constexpr std::array<int, 6> controllerNumbers { 1, 11, 74, 4, 64, 128 }; // 128 = pitch wheel
constexpr std::array<int, 8> keyOffsets { 0, 2, 4, 5, 7, 9, 11, 12 };

class ControllerRouting {
    struct Key {
        unsigned host = 0, screen = 0, strip = 0;
        bool hasLocal() const { return screen > 0 || strip > 0; }
    };
    struct Channel {
        std::array<Key, 128> notes {};
        std::array<int, 6> hostControls { 0, 127, 0, 0, 0, 8192 };
    };
    std::array<Channel, 16> channels {};
    int channel = 0, target = 0, root = 60, ownedValue = -1, stripValue = -1;
    unsigned pedals = 0;

    int effective(int t) const {
        const int upstream = channels[channel].hostControls[t];
        const int slider = stripValue >= 0 ? stripValue : ownedValue;
        if (t == 4)
            return std::max({upstream, pedals != 0 ? 127 : 0, target == t ? ownedValue : -1, target == t ? stripValue : -1});
        return t == target && slider >= 0 ? slider : upstream;
    }

    template<class Send> void sendControl(int t, int value, const Send& send) const {
        if (t == 5) send(Wire { 0xe0 | channel, value & 127, (value >> 7) & 127 });
        else send(Wire { 0xb0 | channel, controllerNumbers[t], value });
    }

public:
    template<class Send> void release(const Send& send, Release scope = Release::all) {
        const bool stripOnly = scope == Release::strip;
        auto& notes = channels[channel].notes;
        for (int n = 0; n < 128; ++n) {
            auto& key = notes[n];
            const bool sounding = key.hasLocal();
            key.strip = 0;
            if (!stripOnly) key.screen = 0;
            if (sounding && !key.hasLocal() && key.host == 0) send(Wire {0x80 | channel, n, 0});
        }
        const int old = effective(target), pedal = effective(4);
        stripValue = -1;
        if (stripOnly) pedals &= 3u; // screen hold/latch own bits 0/1
        else pedals = 0;
        if (scope == Release::all) ownedValue = -1;
        if (effective(target) != old) sendControl(target, effective(target), send);
        if (target != 4 && effective(4) != pedal) sendControl(4, effective(4), send);
    }

    // Called after owned events are released when starting a fresh host stream.
    void resetUpstream() { channels = {}; }

    template<class Send> void configure(int ch, int t, int bottom, const Send& send) {
        if (ch == channel && target == t && root == bottom) return;
        release(send);
        channel = std::clamp(ch, 0, 15);
        target = std::clamp(t, 0, 5);
        root = std::clamp(bottom, 0, 115);
    }

    template<class Send> void key(int index, bool down, const Send& send, bool strip = false) {
        if (index < 0 || index >= static_cast<int>(keyOffsets.size())) return;
        const int number = root + keyOffsets[index];
        auto& note = channels[channel].notes[number];
        auto& owner = strip ? note.strip : note.screen;
        if (down) {
            if (!note.hasLocal() && note.host == 0) send(Wire {0x90 | channel, number, 96});
            ++owner;
        } else if (owner > 0 && --owner == 0 && !note.hasLocal() && note.host == 0) {
            send(Wire {0x80 | channel, number, 0});
        }
    }

    template<class Send> void pedal(unsigned owner, bool down, const Send& send) {
        int old = effective(4);
        if (down) pedals |= owner; else pedals &= ~owner;
        if (effective(4) != old) sendControl(4, effective(4), send);
    }

    template<class Send> void position(float position, const Send& send, bool strip = false) {
        const int old = effective(target);
        const int newValue = target == 4 ? (position >= 0.5f ? 127 : 0)
            : static_cast<int>(std::clamp(position, 0.0f, 1.0f) * (target == 5 ? 16383.0f : 127.0f) + 0.5f);
        // A deliberate first movement must transmit its value even if the local
        // fallback happens to match it. Another MIDI receiver may start at any value.
        auto& owner = strip ? stripValue : ownedValue;
        const bool first = owner < 0 && (strip || stripValue < 0);
        owner = newValue;
        if (first || effective(target) != old) sendControl(target, effective(target), send);
    }

    // Return true to forward the original host bytes with their original sample offset.
    bool host(const uint8_t* data, int size) {
        if (size != 3 || data[0] < 0x80 || data[0] >= 0xf0 || data[1] >= 128 || data[2] >= 128) return true;
        const int ch = data[0] & 15, type = data[0] & 0xf0;
        auto& state = channels[ch];
        if (type == 0x90 || type == 0x80) {
            auto& note = state.notes[data[1]];
            if (type == 0x90 && data[2] != 0) ++note.host;
            else if (note.host > 0) --note.host;
            return !note.hasLocal();
        }
        if (type == 0xb0 && (data[1] == 120 || data[1] == 123)) {
            state.notes = {};
            return true;
        }
        if (type == 0xb0 && data[1] == 121) {
            state.hostControls = Channel{}.hostControls;
            if (ch == channel) { ownedValue = stripValue = -1; pedals = 0; }
            return true;
        }
        for (int t = 0; t < 6; ++t) {
            if ((t == 5 && type == 0xe0) || (type == 0xb0 && data[1] == controllerNumbers[t])) {
                int value = t == 5 ? (data[1] | (data[2] << 7)) : data[2];
                state.hostControls[t] = value;
                if (ch != channel) return true;
                if (t == 4) return effective(4) == value;
                return target != t || (ownedValue < 0 && stripValue < 0);
            }
        }
        return true;
    }
};
}
