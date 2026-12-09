// SPDX-License-Identifier: AGPL-3.0-only
#include "X11TestEnvironment.h"
#include <X11/Xlib.h>
#include <stdexcept>
#include <string>

namespace tihulu::test {
X11TestEnvironment::X11TestEnvironment() : display(nullptr, XCloseDisplay) {
    if (XInitThreads() == 0)
        throw std::runtime_error("Failed to initialize the X11 editor test environment");
    display.reset(XOpenDisplay(nullptr));
    if (!display)
        throw std::runtime_error("Cannot open DISPLAY for the native editor test (use xvfb-run)");

    // JUCE 8.0.14 looks these names up with only_if_exists=True, but uses
    // WM_PROTOCOLS, WM_STATE and _NET_WM_STATE without checking for None.
    // A DAW/desktop normally creates them; a fresh Xvfb has no window manager.
    // Define names only, without inventing state/support properties, changing
    // focus/visibility, or suppressing X errors from the real editor peer.
    for (const auto* name : {"WM_PROTOCOLS", "WM_TAKE_FOCUS", "WM_DELETE_WINDOW",
                             "WM_CHANGE_STATE", "WM_STATE", "_NET_WM_STATE",
                             "_NET_WM_STATE_HIDDEN"}) {
        if (XInternAtom(display.get(), name, False) == None)
            throw std::runtime_error(std::string("Cannot register X11 editor test atom: ") + name);
    }
    XSync(display.get(), False);
}
}
