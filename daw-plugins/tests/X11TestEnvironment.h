// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include <memory>

struct _XDisplay;

namespace tihulu::test {
// Supply the desktop protocol names expected by JUCE on a bare Xvfb server.
// Keep this alive longer than ScopedJuceInitialiser_GUI: Xvfb normally resets
// its atom table when the last client disconnects.
class X11TestEnvironment final {
public:
    X11TestEnvironment();
    X11TestEnvironment(const X11TestEnvironment&) = delete;
    X11TestEnvironment& operator=(const X11TestEnvironment&) = delete;
private:
    std::unique_ptr<_XDisplay, int (*)(_XDisplay*)> display;
};
}
