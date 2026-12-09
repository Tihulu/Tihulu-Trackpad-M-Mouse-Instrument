// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include <algorithm>
#include <array>
#include <cmath>

namespace tihulu::scale {
struct PanelControl {
    const char* action;
    const char* parameter;
    const char* label;
    int cc, initial;
};
// Match the shared MIDI panel's action names and raw MIDI values. Only controls
// implemented by this audio instrument appear in its native editor.
inline constexpr PanelControl panelControls[] = {
    {"pitch", "panelPitch", "Pitch bend", -1, 0},
    {"modulation", "panelModulation", "Modulation", 1, 0},
    {"expression", "panelExpression", "Expression", 11, 127},
    {"volume", "panelVolume", "Volume", 7, 127},
    {"pan", "panelPan", "Pan", 10, 64},
    {"brightness", "panelBrightness", "Filter cutoff", 74, 104},
    {"resonance", "panelResonance", "Resonance", 71, 0},
    {"attack", "panelAttack", "Attack", 73, 64},
    {"decay", "panelDecay", "Decay", 75, 64},
    {"release", "panelRelease", "Release", 72, 64},
    {"vibratoRate", "panelVibratoRate", "Vibrato rate", 76, 64},
    {"vibratoDepth", "panelVibratoDepth", "Vibrato depth", 77, 0},
};
struct PanelSettings {
    int pitch = 0, low = 0, high = 127;
    std::array<int, 128> cc{};
    PanelSettings() { for (const auto& c : panelControls) if (c.cc >= 0) cc[static_cast<size_t>(c.cc)] = c.initial; }
    bool operator==(const PanelSettings& other) const {
        return pitch == other.pitch && low == other.low && high == other.high && cc == other.cc;
    }
    void constrain() {
        pitch = std::clamp(pitch, -8192, 8191);
        low = std::clamp(low, 0, 127); high = std::clamp(high, 0, 127);
        // A crossed pair from host automation represents an empty range.
        // Do not widen it by swapping endpoints and admit unintended notes.
        for (auto& value : cc) value = std::clamp(value, 0, 127);
    }
    bool contains(double note) const { return std::isfinite(note) && note >= low - 1e-8 && note <= high + 1e-8; }
    double bend() const { return pitch / (pitch < 0 ? 8192.0 : 8191.0); }
};
}
