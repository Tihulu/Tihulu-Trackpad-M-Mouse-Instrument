// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include <juce_gui_extra/juce_gui_extra.h>
#include <memory>

namespace tihulu {
std::unique_ptr<juce::WebBrowserComponent> makeMacGamepadView(
    const juce::String& editorURL, const juce::WebBrowserComponent::Options& options = {});
}
