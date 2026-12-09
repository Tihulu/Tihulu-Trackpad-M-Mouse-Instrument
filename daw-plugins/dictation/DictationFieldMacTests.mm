// SPDX-License-Identifier: AGPL-3.0-only
#include "DictationField.h"
#include <juce_gui_extra/juce_gui_extra.h>
#import <AppKit/AppKit.h>
#include <cstdlib>
#include <iostream>

static void check(bool accepted, const char* message) {
    if (!accepted) { std::cerr << "FAIL: " << message << '\n'; std::exit(1); }
}

int main() {
    @autoreleasepool {
        juce::ScopedJuceInitialiser_GUI gui;
        tihulu::voice::DictationField field;
        auto* host = dynamic_cast<juce::NSViewComponent*>(field.getChildComponent(0));
        check(host != nullptr, "native text host present");
        auto* scroll = (__bridge NSScrollView*)host->getView();
        NSTextView* text = (NSTextView*)scroll.documentView;
        check([text isKindOfClass:NSTextView.class] && text.editable && !text.richText,
              "native plain-text input enabled");
        int changes = 0;
        field.onChange = [&] { ++changes; };
        const auto initial = juce::String::fromUTF8(u8"Güneş ☀️");
        field.setText(initial);
        check(field.getText() == initial && changes == 0, "Unicode state restore stays quiet");

        // Exercise the NSTextView text-input editing path without starting OS
        // Dictation in CI. The user's microphone and recognition stay untouched.
        auto end = NSMakeRange(text.string.length, 0);
        NSString* addition = @" ve ışık";
        check([text shouldChangeTextInRange:end replacementString:addition], "editable transcript");
        [text.textStorage replaceCharactersInRange:end withString:addition];
        [text didChangeText];
        check(changes == 1 && field.getText() == juce::String::fromUTF8(u8"Güneş ☀️ ve ışık"),
              "native edits update unaltered plain text");

        field.setText(juce::String::repeatedString(juce::String::fromUTF8("🙂"), 4096));
        end = NSMakeRange(text.string.length, 0);
        check(field.getText().length() == 4096, "supplementary characters count once");
        check(![text shouldChangeTextInRange:end replacementString:@"!"], "reject overflow");
        check([text shouldChangeTextInRange:NSMakeRange(0, 2) replacementString:@"ü"],
              "replace at capacity");
    }
}
