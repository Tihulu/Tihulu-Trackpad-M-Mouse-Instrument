// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include <functional>
#include <memory>
#include <optional>
#include <string>

namespace tihulu {
class LidReader {
public:
    virtual ~LidReader() = default;
    virtual std::optional<int> degrees() = 0;
    static std::unique_ptr<LidReader> open(std::string& status);
};

// The native button becomes first responder inside the editor window. It supplies
// this window's contextual Touch Bar without replacing NSApp or the DAW's bar.
struct TouchActions {
    std::function<void(int, bool)> key;
    std::function<void(float)> position;
    std::function<void(bool, bool)> sustain; // latch (false = hold), pressed
    std::function<void()> release;
};
void* makeTouchResponder(TouchActions);
void releaseTouchResponder(void* view);
void removeTouchResponder(void* view);
}
