// SPDX-License-Identifier: AGPL-3.0-only
#include "MacHardware.h"
#import <AppKit/AppKit.h>
#import <IOKit/hid/IOHIDManager.h>
#include <algorithm>

#if TIHULU_TOUCH_BAR
@interface TihuluDAWKeyStrip : NSView
@property(nonatomic, copy) void (^edge)(NSInteger, BOOL);
@property(nonatomic) BOOL pedal;
@property(nonatomic, strong) NSMutableDictionary<id<NSCopying>, NSNumber*>* keys;
- (void)releaseKeys;
@end

@implementation TihuluDAWKeyStrip
- (instancetype)initWithFrame:(NSRect)frame {
    if ((self = [super initWithFrame:frame])) {
        self.allowedTouchTypes = NSTouchTypeMaskDirect;
        self.keys = [NSMutableDictionary dictionary];
        [self setAccessibilityLabel:@"Tihulu Touch Bar piano"];
    }
    return self;
}
- (NSSize)intrinsicContentSize { return NSMakeSize(self.pedal ? 54 : 316, 30); }
- (void)drawRect:(NSRect)dirty {
    [super drawRect:dirty];
    if (self.pedal) {
        [(self.keys.count ? NSColor.systemGreenColor : NSColor.darkGrayColor) setFill];
        [[NSBezierPath bezierPathWithRoundedRect:self.bounds xRadius:5 yRadius:5] fill];
        NSDictionary* style = @{NSFontAttributeName: [NSFont systemFontOfSize:13],
                                NSForegroundColorAttributeName: NSColor.whiteColor};
        NSSize size = [@"Hold" sizeWithAttributes:style];
        [@"Hold" drawAtPoint:NSMakePoint(NSMidX(self.bounds) - size.width/2, NSMidY(self.bounds) - size.height/2) withAttributes:style];
        return;
    }
    CGFloat width = NSWidth(self.bounds) / 8;
    for (NSInteger i = 0; i < 8; ++i) {
        const NSRect key = NSMakeRect(i * width + 1, 2, MAX(1, width - 2), MAX(1, NSHeight(self.bounds) - 4));
        NSColor* color = [self.keys.allValues containsObject:@(i)] ? NSColor.systemGreenColor : NSColor.whiteColor;
        [color setFill];
        [[NSBezierPath bezierPathWithRoundedRect:key xRadius:3 yRadius:3] fill];
    }
}
- (void)transition:(NSTouch*)touch releasing:(BOOL)release {
    id<NSCopying> token = touch.identity;
    NSNumber* before = self.keys[token];
    NSPoint p = [touch locationInView:self];
    NSNumber* after = nil;
    if (!release && NSPointInRect(p, self.bounds) && NSWidth(self.bounds) > 0)
        after = self.pedal ? @0 : @(std::clamp(static_cast<int>(8 * (p.x - NSMinX(self.bounds)) / NSWidth(self.bounds)), 0, 7));
    if (before == after || [before isEqualToNumber:after]) return;
    [self.keys removeObjectForKey:token];
    if (before && self.edge && (!self.pedal || self.keys.count == 0)) self.edge(before.integerValue, NO);
    if (after && self.edge) {
        BOOL first = self.keys.count == 0;
        self.keys[token] = after;
        if (!self.pedal || first) self.edge(after.integerValue, YES);
    }
    self.needsDisplay = YES;
}
- (void)touchesBeganWithEvent:(NSEvent*)e {
    for (NSTouch* t in [e touchesMatchingPhase:NSTouchPhaseBegan inView:self])
        if (t.type == NSTouchTypeDirect) [self transition:t releasing:NO];
}
- (void)touchesMovedWithEvent:(NSEvent*)e {
    for (NSTouch* t in [e touchesMatchingPhase:NSTouchPhaseMoved inView:self])
        if (self.keys[t.identity]) [self transition:t releasing:NO];
}
- (void)touchesEndedWithEvent:(NSEvent*)e {
    for (NSTouch* t in [e touchesMatchingPhase:NSTouchPhaseEnded inView:self]) [self transition:t releasing:YES];
}
- (void)touchesCancelledWithEvent:(NSEvent*)e {
    for (NSTouch* t in [e touchesMatchingPhase:NSTouchPhaseCancelled inView:self]) [self transition:t releasing:YES];
}
- (void)releaseKeys {
    for (NSNumber* key in self.keys.allValues) if (self.edge) self.edge(key.integerValue, NO);
    [self.keys removeAllObjects];
    self.needsDisplay = YES;
}
- (void)viewWillMoveToWindow:(NSWindow*)window {
    if (window != self.window) [self releaseKeys];
    [super viewWillMoveToWindow:window];
}
@end

static NSString* const pageID = @"com.tihulu.daw.touch.page";
static NSString* const keysID = @"com.tihulu.daw.touch.keys";
static NSString* const ribbonID = @"com.tihulu.daw.touch.ribbon";
static NSString* const holdID = @"com.tihulu.daw.touch.hold";
static NSString* const latchID = @"com.tihulu.daw.touch.latch";

@interface TihuluDAWTouchResponder : NSButton<NSTouchBarDelegate>
@property(nonatomic, copy) void (^edge)(NSInteger, BOOL);
@property(nonatomic, copy) void (^position)(float);
@property(nonatomic, copy) void (^sustain)(BOOL, BOOL);
@property(nonatomic, copy) void (^cleanup)(void);
@property(nonatomic) BOOL enabledForPerformance, controlsPage, latched;
@property(nonatomic, weak) TihuluDAWKeyStrip* keys;
@property(nonatomic, weak) TihuluDAWKeyStrip* holdStrip;
@property(nonatomic, weak) NSButton* latchButton;
@property(nonatomic, weak) NSSliderTouchBarItem* ribbon;
@end

@implementation TihuluDAWTouchResponder
- (BOOL)acceptsFirstResponder { return YES; }
- (void)releasePage {
    [self.keys releaseKeys];
    [self.holdStrip releaseKeys];
    if (self.cleanup) self.cleanup();
    self.latched = NO;
    self.latchButton.title = @"Latch";
}
- (void)selectPhysical:(id)sender {
    (void)sender;
    [self releasePage];
    self.enabledForPerformance = YES;
    if ([self.window makeFirstResponder:self]) self.touchBar = [self makeTouchBar];
    else self.enabledForPerformance = NO;
}
- (void)switchPage:(id)sender {
    (void)sender;
    [self releasePage];
    self.controlsPage = !self.controlsPage;
    self.touchBar = [self makeTouchBar];
}
- (void)slide:(id)sender {
    (void)sender;
    if (self.enabledForPerformance && self.controlsPage && self.position)
        self.position((float)self.ribbon.slider.doubleValue);
}
- (void)toggleLatch:(id)sender {
    (void)sender;
    if (!self.enabledForPerformance || !self.controlsPage) return;
    self.latched = !self.latched;
    self.latchButton.title = self.latched ? @"Latched" : @"Latch";
    if (self.sustain) self.sustain(YES, self.latched);
}
- (NSTouchBar*)makeTouchBar {
    if (!self.enabledForPerformance) return nil;
    NSTouchBar* bar = [[NSTouchBar alloc] init];
    bar.delegate = self;
    bar.defaultItemIdentifiers = self.controlsPage ? @[pageID, ribbonID, holdID, latchID] : @[pageID, keysID];
    return bar;
}
- (NSTouchBarItem*)touchBar:(NSTouchBar*)bar makeItemForIdentifier:(NSTouchBarItemIdentifier)ident {
    (void)bar;
    __weak TihuluDAWTouchResponder* weakSelf = self;
    if ([ident isEqualToString:ribbonID]) {
        NSSliderTouchBarItem* item = [[NSSliderTouchBarItem alloc] initWithIdentifier:ident];
        item.label = @"Ribbon"; item.slider.minValue = 0; item.slider.maxValue = 1;
        item.slider.continuous = YES; item.slider.doubleValue = 0;
        if (@available(macOS 10.15, *)) { item.minimumSliderWidth = 84; item.maximumSliderWidth = 175; }
        item.target = self; item.action = @selector(slide:);
        self.ribbon = item;
        return item;
    }
    NSCustomTouchBarItem* item = [[NSCustomTouchBarItem alloc] initWithIdentifier:ident];
    if ([ident isEqualToString:pageID]) {
        item.view = [NSButton buttonWithTitle:(self.controlsPage ? @"Keys" : @"Controls") target:self action:@selector(switchPage:)];
    } else if ([ident isEqualToString:latchID]) {
        NSButton* button = [NSButton buttonWithTitle:@"Latch" target:self action:@selector(toggleLatch:)];
        self.latchButton = button;
        item.view = button;
    } else if ([ident isEqualToString:keysID] || [ident isEqualToString:holdID]) {
        BOOL pedal = [ident isEqualToString:holdID];
        TihuluDAWKeyStrip* strip = [[TihuluDAWKeyStrip alloc] initWithFrame:NSMakeRect(0, 0, pedal ? 54 : 316, 30)];
        strip.pedal = pedal;
        if (pedal) { self.holdStrip = strip; [strip setAccessibilityLabel:@"Hold sustain"]; }
        else self.keys = strip;
        strip.edge = ^(NSInteger index, BOOL down) {
            TihuluDAWTouchResponder* owner = weakSelf;
            if (pedal) { if (owner.sustain) owner.sustain(NO, down); }
            else if (owner.edge) owner.edge(index, down);
        };
        item.view = strip;
    } else return nil;
    return item;
}
- (void)lostWindow:(NSNotification*)n { (void)n; [self releasePage]; }
- (BOOL)resignFirstResponder {
    if (![super resignFirstResponder]) return NO;
    [self releasePage];
    self.enabledForPerformance = NO;
    self.touchBar = nil;
    return YES;
}
- (void)viewWillMoveToWindow:(NSWindow*)window {
    if (self.window != window) {
        [self releasePage];
        [[NSNotificationCenter defaultCenter] removeObserver:self name:NSWindowDidResignKeyNotification object:self.window];
        if (window)
            [[NSNotificationCenter defaultCenter] addObserver:self selector:@selector(lostWindow:) name:NSWindowDidResignKeyNotification object:window];
    }
    [super viewWillMoveToWindow:window];
}
@end

void* tihulu::makeTouchResponder(TouchActions actions) {
    auto* button = [[TihuluDAWTouchResponder alloc] initWithFrame:NSMakeRect(0, 0, 190, 30)];
    button.title = @"Use physical Touch Bar";
    button.bezelStyle = NSBezelStyleRounded;
    button.edge = ^(NSInteger note, BOOL down) { actions.key(static_cast<int>(note), down == YES); };
    button.position = ^(float position) { actions.position(position); };
    button.sustain = ^(BOOL latch, BOOL down) { actions.sustain(latch == YES, down == YES); };
    button.cleanup = ^{ actions.release(); };
    button.target = button;
    button.action = @selector(selectPhysical:);
    return (__bridge_retained void*)button;
}
void tihulu::releaseTouchResponder(void* view) {
    [(__bridge TihuluDAWTouchResponder*)view releasePage];
}
void tihulu::removeTouchResponder(void* view) {
    if (!view) return;
    TihuluDAWTouchResponder* button = (__bridge_transfer TihuluDAWTouchResponder*)view;
    [button releasePage];
    button.edge = nil; button.position = nil; button.sustain = nil; button.cleanup = nil;
    button.enabledForPerformance = NO;
    button.touchBar = nil;
}
#else
namespace {
// Same read-only Apple sensor collection and feature report decoder as the native
// Mac app's LidAngleHID.swift. Signature from Sam Gold's LidAngleSensor
// (Apache-2.0), acknowledged in the repository's studio/docs/MULTISURFACE_TOUCHBAR_TILT.md.
class AppleLid final : public tihulu::LidReader {
public:
    explicit AppleLid(IOHIDDeviceRef opened) : device(opened) { CFRetain(device); }
    ~AppleLid() override { IOHIDDeviceClose(device, kIOHIDOptionsTypeNone); CFRelease(device); }
    std::optional<int> degrees() override {
        uint8_t data[8] {};
        CFIndex length = sizeof(data);
        if (IOHIDDeviceGetReport(device, kIOHIDReportTypeFeature, 1, data, &length) != kIOReturnSuccess
            || length < 3 || length > static_cast<CFIndex>(sizeof(data))) return {};
        const int value = data[1] | (data[2] << 8);
        return value >= 5 && value <= 175 ? std::optional<int>(value) : std::nullopt;
    }
private:
    IOHIDDeviceRef device;
};
}

std::unique_ptr<tihulu::LidReader> tihulu::LidReader::open(std::string& status) {
    auto manager = IOHIDManagerCreate(kCFAllocatorDefault, kIOHIDOptionsTypeNone);
    if (!manager) { status = "Unable to enumerate lid sensors."; return {}; }
    NSDictionary* match = @{ @kIOHIDVendorIDKey: @0x05ac, @kIOHIDProductIDKey: @0x8104,
        @kIOHIDDeviceUsagePageKey: @0x20, @kIOHIDDeviceUsageKey: @0x8a };
    // Matching synchronously drains the initial IOKit iterator. Opening only the
    // selected device avoids manager-wide access or asynchronous scheduling.
    IOHIDManagerSetDeviceMatching(manager, (__bridge CFDictionaryRef)match);
    NSSet* devices = CFBridgingRelease(IOHIDManagerCopyDevices(manager));
    std::unique_ptr<AppleLid> result;
    status = "No compatible lid sensor. Use Manual angle, Position or MIDI input.";
    for (id item in devices) {
        auto device = (__bridge IOHIDDeviceRef)item;
        if (!IOHIDDeviceConformsTo(device, 0x20, 0x8a)) continue;
        if (IOHIDDeviceOpen(device, kIOHIDOptionsTypeNone) != kIOReturnSuccess) {
            status = "The DAW could not open this sensor. Try the Mac app MIDI route.";
            continue;
        }
        auto candidate = std::make_unique<AppleLid>(device);
        if (candidate->degrees()) { result = std::move(candidate); status = "Live lid sensor"; break; }
        status = "The sensor did not return a playable angle (5–175 degrees).";
    }
    CFRelease(manager);
    return result;
}
#endif
