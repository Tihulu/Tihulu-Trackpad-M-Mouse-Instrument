// SPDX-License-Identifier: AGPL-3.0-only
#import <AppKit/AppKit.h>
#include "NativeSurface.h"
#include "SwipeGesture.h"

#if TIHULU_TOUCH_HELPER
 #define TouchSurfaceView TihuluDAWMIDIHelperSurface
#else
 #define TouchSurfaceView TihuluDAWInstrumentSurface
#endif

// AppKit sends indirect touches to the view under the pointer when the
// gesture begins. The normalized position belongs to the physical surface.
@interface TouchSurfaceView : NSView
- (instancetype)initForSwipe:(BOOL)swipe actions:(tihulu::touch::NativeActions)actions;
- (void)shutdown;
- (void)clearGesture;
- (void)tickGesture;
@end

@implementation TouchSurfaceView {
    tihulu::touch::NativeActions _actions;
    tihulu::touch::SwipeGesture _gesture;
    BOOL _swipeMode;
    NSMutableDictionary<id<NSCopying>, NSNumber*>* _slots;
}
- (instancetype)initForSwipe:(BOOL)swipe actions:(tihulu::touch::NativeActions)actions {
    if ((self = [super initWithFrame:NSMakeRect(0, 0, 1, 1)])) {
        _actions = std::move(actions);
        _swipeMode = swipe;
        _slots = [NSMutableDictionary dictionary];
        self.allowedTouchTypes = swipe ? 0 : NSTouchTypeMaskIndirect;
        self.wantsRestingTouches = YES;
    }
    return self;
}
- (BOOL)isOpaque { return NO; }
- (BOOL)acceptsFirstMouse:(NSEvent*)event { return YES; }
- (void)clearGesture {
    [_slots removeAllObjects];
    _gesture.disarm(tihulu::touch::SwipeGesture::now());
}
- (void)tickGesture {
    if (_actions.event && _swipeMode)
        _gesture.tick(tihulu::touch::SwipeGesture::now(), _actions.event);
}
- (void)scrollWheel:(NSEvent*)e {
    if (!_swipeMode) { [super scrollWheel:e]; return; }
    if (!_actions.event || !NSApp.active || !self.window.isKeyWindow || !e.hasPreciseScrollingDeltas) return;
    using tihulu::touch::Stroke;
    auto phase = Stroke::unphased;
    if (e.momentumPhase != NSEventPhaseNone) phase = Stroke::momentum;
    else if (e.phase & NSEventPhaseCancelled) phase = Stroke::cancel;
    else if (e.phase & NSEventPhaseEnded) phase = Stroke::end;
    else if (e.phase & NSEventPhaseBegan) phase = Stroke::begin;
    else if (e.phase & NSEventPhaseChanged) phase = Stroke::move;
    else if (e.phase != NSEventPhaseNone) return;
    _gesture.input(phase, static_cast<float>(e.scrollingDeltaX), static_cast<float>(e.scrollingDeltaY),
                   tihulu::touch::SwipeGesture::now(), _actions.event);
}
- (void)cancelPerformance {
    [self clearGesture];
    if (_actions.cancel) _actions.cancel();
}
- (void)deactivated:(NSNotification*)notification { [self cancelPerformance]; }
- (void)viewWillMoveToWindow:(NSWindow*)window {
    [[NSNotificationCenter defaultCenter] removeObserver:self];
    if (self.window) [self cancelPerformance];
    [super viewWillMoveToWindow:window];
    if (window) {
        [[NSNotificationCenter defaultCenter] addObserver:self selector:@selector(deactivated:)
            name:NSWindowDidResignKeyNotification object:window];
        [[NSNotificationCenter defaultCenter] addObserver:self selector:@selector(deactivated:)
            name:NSApplicationDidResignActiveNotification object:nil];
    }
}
- (void)shutdown {
    [[NSNotificationCenter defaultCenter] removeObserver:self];
    [self cancelPerformance];
    _actions = {};
}
- (void)handleEvent:(NSEvent*)event phase:(NSTouchPhase)phase {
    if (_swipeMode || !_actions.event || !NSApp.active || !self.window.isKeyWindow) return;
    for (NSTouch* touch in [event touchesMatchingPhase:phase inView:self]) {
        if (touch.type != NSTouchTypeIndirect) continue;
        auto identity = touch.identity;
        NSNumber* index = _slots[identity];
        if (phase == NSTouchPhaseBegan) {
            if (index) continue;
            for (int i = 0; i < tihulu::touch::Routing::maxContacts; ++i) {
                if (![[_slots allValues] containsObject:@(i)]) {
                    index = @(i); _slots[identity] = index; break;
                }
            }
        }
        if (!index) continue;
        const auto p = touch.normalizedPosition;
        auto action = tihulu::touch::Phase::move;
        if (phase == NSTouchPhaseBegan) action = tihulu::touch::Phase::begin;
        if (phase == NSTouchPhaseEnded || phase == NSTouchPhaseCancelled) {
            action = tihulu::touch::Phase::end;
            [_slots removeObjectForKey:identity];
        }
        _actions.event({action, index.intValue, static_cast<float>(p.x), static_cast<float>(p.y)});
    }
}
- (void)touchesBeganWithEvent:(NSEvent*)e { [self handleEvent:e phase:NSTouchPhaseBegan]; }
- (void)touchesMovedWithEvent:(NSEvent*)e { [self handleEvent:e phase:NSTouchPhaseMoved]; }
- (void)touchesEndedWithEvent:(NSEvent*)e { [self handleEvent:e phase:NSTouchPhaseEnded]; }
- (void)touchesCancelledWithEvent:(NSEvent*)e { [self cancelPerformance]; }
@end

void* tihulu::touch::makeNativeSurface(bool swipe, NativeActions actions) {
    return (__bridge_retained void*)[[TouchSurfaceView alloc] initForSwipe:swipe actions:std::move(actions)];
}
void tihulu::touch::resetNativeSurface(void* view) { [(__bridge TouchSurfaceView*)view clearGesture]; }
void tihulu::touch::tickNativeSurface(void* view) { [(__bridge TouchSurfaceView*)view tickGesture]; }
void tihulu::touch::destroyNativeSurface(void* view) {
    TouchSurfaceView* surface = (__bridge_transfer TouchSurfaceView*)view;
    [surface shutdown];
}
