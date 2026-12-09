// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include <juce_gui_basics/juce_gui_basics.h>
#include <functional>
#include <memory>

namespace tihulu::voice {

// This field accepts the user's keyboard or system text service. It does not
// capture audio or request a new microphone entitlement from the host.
class DictationField final : public juce::Component {
public:
    static constexpr int maxTextLength = 4096;
    DictationField();
    ~DictationField() override;
    void resized() override;
    void setText(const juce::String& text); // Programmatic restore, no onChange.
    juce::String getText() const;
    bool focusForInput();
    void setAccessibleName(const juce::String&);
    std::function<void()> onChange;

private:
    struct Impl;
    std::unique_ptr<Impl> impl;
};

} // namespace tihulu::voice
