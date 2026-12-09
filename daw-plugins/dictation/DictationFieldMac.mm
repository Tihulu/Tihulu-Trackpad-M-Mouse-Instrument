// SPDX-License-Identifier: AGPL-3.0-only
#include "DictationField.h"
#include <juce_gui_extra/juce_gui_extra.h>
#import <AppKit/AppKit.h>

@interface TihuluDAWLyricsObserver : NSObject<NSTextViewDelegate>
@property(nonatomic, copy) void (^changed)(void);
@end
@implementation TihuluDAWLyricsObserver
- (BOOL)textView:(NSTextView*)view shouldChangeTextInRange:(NSRange)range
       replacementString:(NSString*)replacement {
    if (!replacement) return YES;
    NSString* current = view.string;
    if (range.location > current.length || range.length > current.length - range.location)
        return NO;
    // Count Unicode scalar values, as JUCE String::length does. Emoji and
    // other surrogate pairs count as one rather than two UTF-16 code units.
    constexpr auto encoding = NSUTF32LittleEndianStringEncoding;
    const auto remaining = ([current lengthOfBytesUsingEncoding:encoding] -
        [[current substringWithRange:range] lengthOfBytesUsingEncoding:encoding]) / 4;
    const auto added = [replacement lengthOfBytesUsingEncoding:encoding] / 4;
    return remaining + added <= tihulu::voice::DictationField::maxTextLength;
}
- (void)textDidChange:(NSNotification*)notification {
    (void)notification;
    if (self.changed) self.changed();
}
@end

namespace tihulu::voice {

struct DictationField::Impl {
    juce::NSViewComponent container;
    NSScrollView* scroll;
    NSTextView* editor;
    TihuluDAWLyricsObserver* observer;
};

DictationField::DictationField() : impl(std::make_unique<Impl>()) {
    auto& view = *impl;
    view.scroll = [[NSScrollView alloc] initWithFrame:NSMakeRect(0, 0, 300, 60)];
    view.scroll.hasVerticalScroller = YES;
    view.scroll.autohidesScrollers = YES;
    view.scroll.borderType = NSBezelBorder;
    view.editor = [[NSTextView alloc] initWithFrame:view.scroll.bounds];
    view.editor.richText = NO;
    view.editor.importsGraphics = NO;
    view.editor.editable = YES;
    view.editor.selectable = YES;
    view.editor.allowsUndo = YES;
    view.editor.horizontallyResizable = NO;
    view.editor.verticallyResizable = YES;
    view.editor.minSize = NSMakeSize(0, 0);
    view.editor.maxSize = NSMakeSize(CGFLOAT_MAX, CGFLOAT_MAX);
    view.editor.autoresizingMask = NSViewWidthSizable;
    view.editor.textContainer.widthTracksTextView = YES;
    view.editor.textContainer.containerSize = NSMakeSize(view.scroll.contentSize.width, CGFLOAT_MAX);
    view.editor.font = [NSFont systemFontOfSize:15];
    view.editor.textColor = NSColor.textColor;
    view.editor.backgroundColor = NSColor.textBackgroundColor;
    view.editor.textContainerInset = NSMakeSize(4, 4);
    view.observer = [TihuluDAWLyricsObserver new];
    view.observer.changed = ^{ if (onChange) onChange(); };
    view.editor.delegate = view.observer;
    view.scroll.documentView = view.editor;
    view.container.setView((__bridge void*)view.scroll);
    setAccessibleName("Lyrics and plain text");
    addAndMakeVisible(view.container);
}

DictationField::~DictationField() {
    impl->editor.delegate = nil;
    impl->observer.changed = nil;
    impl->container.setView(nullptr);
}

void DictationField::resized() { impl->container.setBounds(getLocalBounds()); }
void DictationField::setText(const juce::String& text) {
    // Programmatic assignment does not send the textDidChange editing notification.
    const auto limited = text.substring(0, maxTextLength);
    impl->editor.string = [[NSString alloc] initWithBytes:limited.toRawUTF8()
        length:limited.getNumBytesAsUTF8() encoding:NSUTF8StringEncoding];
}

juce::String DictationField::getText() const {
    return juce::String::fromUTF8(impl->editor.string.UTF8String);
}

bool DictationField::focusForInput() {
    NSWindow* window = impl->editor.window;
    return window != nil && [window makeFirstResponder:impl->editor];
}

void DictationField::setAccessibleName(const juce::String& name) {
    [impl->editor setAccessibilityLabel:[NSString stringWithUTF8String:name.toRawUTF8()]];
}
} // namespace tihulu::voice
