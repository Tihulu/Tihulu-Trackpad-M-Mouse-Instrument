// SPDX-License-Identifier: AGPL-3.0-only
#include "DictationField.h"

namespace tihulu::voice {
struct DictationField::Impl { juce::TextEditor editor; };

DictationField::DictationField() : impl(std::make_unique<Impl>()) {
    auto& editor = impl->editor;
    editor.setInputRestrictions(maxTextLength);
    editor.setMultiLine(true, true);
    editor.setReturnKeyStartsNewLine(true);
    editor.setTextToShowWhenEmpty("Type or paste lyrics…", juce::Colours::grey);
    editor.onTextChange = [this] { if (onChange) onChange(); };
    setAccessibleName("Lyrics and plain text");
    addAndMakeVisible(editor);
}
DictationField::~DictationField() = default;
void DictationField::resized() { impl->editor.setBounds(getLocalBounds()); }
void DictationField::setText(const juce::String& text) { impl->editor.setText(text.substring(0, maxTextLength), false); }
juce::String DictationField::getText() const { return impl->editor.getText(); }
bool DictationField::focusForInput() {
    if (!isShowing()) return false;
    impl->editor.grabKeyboardFocus();
    return impl->editor.hasKeyboardFocus(true);
}
void DictationField::setAccessibleName(const juce::String& name) { impl->editor.setTitle(name); }
}
