// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include <juce_core/juce_core.h>

class StudioSession {
public:
    virtual ~StudioSession() = default;
    virtual juce::String openStudioForArchive(const juce::File& editorArchive) = 0;
    virtual void stopStudio() = 0;
};
