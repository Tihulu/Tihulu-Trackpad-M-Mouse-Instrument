// SPDX-License-Identifier: AGPL-3.0-only
#include "MacHardware.h"
#import <AppKit/AppKit.h>
#import <IOKit/hid/IOHIDManager.h>
#include <algorithm>

#if TIHULU_TOUCH_BAR
@interface TihuluDAWKeyStrip : NSView
@property(nonatomic, copy) void (^edge)(NSInteger, BOOL);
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
- (NSSize)intrinsicContentSize { return NSMakeSize(420, 30); }
- (void)drawRect:(NSRect)dirty {
    [super drawRect:dirty];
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
        after = @(std::clamp(static_cast<int>(8 * (p.x - NSMinX(self.bounds)) / NSWidth(self.bounds)), 0, 7));
    if (before == after || [before isEqualToNumber:after]) return;
    if (before && self.edge) self.edge(before.integerValue, NO);
    [self.keys removeObjectForKey:token];
    if (after && self.edge) { self.keys[token] = after; self.edge(after.integerValue, YES); }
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

@interface TihuluDAWTouchResponder : NSButton<NSTouchBarDelegate>
@property(nonatomic, copy) void (^edge)(NSInteger, BOOL);
@property(nonatomic, copy) void (^lost)(void);
@property(nonatomic, weak) TihuluDAWKeyStrip* strip;
@end

@implementation TihuluDAWTouchResponder
- (BOOL)acceptsFirstResponder { return YES; }
- (void)selectPhysical:(id)sender {
    (void)sender;
    [self.window makeFirstResponder:self];
    self.touchBar = [self makeTouchBar];
}
- (NSTouchBar*)makeTouchBar {
    NSTouchBar* bar = [[NSTouchBar alloc] init];
    bar.delegate = self;
    bar.defaultItemIdentifiers = @[@"com.tihulu.daw.touch.keys"];
    return bar;
}
- (NSTouchBarItem*)touchBar:(NSTouchBar*)bar makeItemForIdentifier:(NSTouchBarItemIdentifier)ident {
    (void)bar;
    if (![ident isEqualToString:@"com.tihulu.daw.touch.keys"]) return nil;
    NSCustomTouchBarItem* item = [[NSCustomTouchBarItem alloc] initWithIdentifier:ident];
    TihuluDAWKeyStrip* keys = [[TihuluDAWKeyStrip alloc] initWithFrame:NSMakeRect(0, 0, 420, 30)];
    keys.edge = self.edge;
    self.strip = keys;
    item.view = keys;
    return item;
}
- (void)lostWindow:(NSNotification*)n { (void)n; [self.strip releaseKeys]; }
- (BOOL)resignFirstResponder { [self.strip releaseKeys]; return [super resignFirstResponder]; }
- (void)viewWillMoveToWindow:(NSWindow*)window {
    if (self.window != window) {
        [self.strip releaseKeys];
        [[NSNotificationCenter defaultCenter] removeObserver:self name:NSWindowDidResignKeyNotification object:self.window];
        if (window)
            [[NSNotificationCenter defaultCenter] addObserver:self selector:@selector(lostWindow:) name:NSWindowDidResignKeyNotification object:window];
    }
    [super viewWillMoveToWindow:window];
}
@end

void* tihulu::makeTouchResponder(std::function<void(int, bool)> key, std::function<void()> lost) {
    auto* button = [[TihuluDAWTouchResponder alloc] initWithFrame:NSMakeRect(0, 0, 190, 30)];
    button.title = @"Use physical Touch Bar";
    button.bezelStyle = NSBezelStyleRounded;
    button.edge = ^(NSInteger note, BOOL down) { key(static_cast<int>(note), down == YES); };
    button.lost = ^{ lost(); };
    button.target = button;
    button.action = @selector(selectPhysical:);
    return (__bridge_retained void*)button;
}
void tihulu::removeTouchResponder(void* view) {
    if (!view) return;
    TihuluDAWTouchResponder* button = (__bridge_transfer TihuluDAWTouchResponder*)view;
    [button.strip releaseKeys];
    button.strip.edge = nil;
    button.edge = nil;
    button.lost = nil;
    button.touchBar = nil;
}
#else
namespace {
// Same read-only Apple sensor collection and feature report decoder as the native
// Mac app's LidAngleHID.swift. Signature from Sam Gold's LidAngleSensor
// (Apache-2.0), acknowledged in the repository's studio/ATTRIBUTION.md.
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
    IOHIDManagerSetDeviceMatching(manager, (__bridge CFDictionaryRef)match);
    NSSet* devices = CFBridgingRelease(IOHIDManagerCopyDevices(manager));
    std::unique_ptr<AppleLid> result;
    status = "No compatible lid sensor. Use the angle slider or a MIDI input.";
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
