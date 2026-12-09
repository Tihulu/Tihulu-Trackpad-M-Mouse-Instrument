// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include <juce_core/juce_core.h>
#if JUCE_MAC
#include <juce_audio_utils/juce_audio_utils.h>
#endif

namespace pocketBluetooth {
#if JUCE_LINUX
struct SettingsApp { const char* path; const char* panel; };
inline const SettingsApp* linuxSettings() {
    static constexpr SettingsApp apps[] {
        {"/usr/bin/blueman-manager", ""},
        {"/usr/bin/gnome-control-center", "bluetooth"},
        {"/usr/bin/cosmic-settings", "bluetooth"},
        {"/usr/bin/systemsettings", "kcm_bluetooth"}
    };
    for (const auto& app : apps)
        if (juce::File(app.path).existsAsFile()) return &app;
    return nullptr;
}
#endif
inline bool available() {
   #if JUCE_MAC
    return juce::BluetoothMidiDevicePairingDialogue::isAvailable();
   #elif JUCE_WINDOWS
    return true;
   #elif JUCE_LINUX
    return linuxSettings() != nullptr;
   #else
    return false;
   #endif
}
inline bool open() {
   #if JUCE_MAC
    return juce::BluetoothMidiDevicePairingDialogue::open();
   #elif JUCE_WINDOWS
    return juce::Process::openDocument("ms-settings:bluetooth", {});
   #elif JUCE_LINUX
    if (const auto* app = linuxSettings())
        return juce::File(app->path).startAsProcess(app->panel);
    return false;
   #else
    return false;
   #endif
}
}
