// SPDX-License-Identifier: AGPL-3.0-or-later
#import "Bridge.h"

@implementation StudioStrip {
    NSMutableDictionary<id<NSCopying>,NSNumber *> *_slots;
}
- (instancetype)initWithFrame:(NSRect)frame {
    if ((self=[super initWithFrame:frame])) {
        _slots=[NSMutableDictionary dictionary]; _labels=@[@"1",@"2",@"3",@"4",@"5",@"6",@"7",@"8"];
        self.allowedTouchTypes=NSTouchTypeMaskDirect;
    }
    return self;
}
- (NSSize)intrinsicContentSize { return NSMakeSize(NSViewNoIntrinsicMetric,30); }
- (void)viewDidMoveToWindow {
    [super viewDidMoveToWindow];
    if (!self.window) [self releaseTouches];
    if (_events) _events(@{@"type":@"touchbarPresence",@"available":@(self.window!=nil)});
}
- (void)setLabels:(NSArray<NSString *> *)labels {
    [self releaseTouches]; _labels=[labels copy]; [self setNeedsDisplay:YES];
}
- (void)releaseTouches {
    if (_events) for (NSNumber *slot in _slots.allValues)
        _events(@{@"type":@"touchbar",@"index":slot,@"down":@NO,@"value":@0});
    [_slots removeAllObjects]; [self setNeedsDisplay:YES];
}
- (void)updateEvent:(NSEvent *)event phase:(NSTouchPhase)phase {
    if (!_capturing || !_labels.count || NSWidth(self.bounds)<1) return;
    for (NSTouch *touch in [event touchesMatchingPhase:phase inView:self]) {
        id<NSCopying> ident=touch.identity;
        CGFloat x=([touch locationInView:self].x-NSMinX(self.bounds))/NSWidth(self.bounds)*_labels.count;
        if (!isfinite(x)) continue;
        NSNumber *slot=_slots[ident];
        if (phase==NSTouchPhaseBegan && !slot) {
            slot=@((NSInteger)floor(MAX(0,MIN(_labels.count-0.0001,x))));
            if ([_slots.allValues containsObject:slot]) continue;
            _slots[ident]=slot;
        }
        if (!slot) continue;
        BOOL down=phase==NSTouchPhaseBegan || phase==NSTouchPhaseMoved;
        CGFloat value=MAX(0,MIN(1,x-slot.integerValue));
        if (_events) _events(@{@"type":@"touchbar",@"index":slot,@"down":@(down),@"value":@(value)});
        if (!down) [_slots removeObjectForKey:ident];
    }
    [self setNeedsDisplay:YES];
}
- (void)touchesBeganWithEvent:(NSEvent *)e { [self updateEvent:e phase:NSTouchPhaseBegan]; }
- (void)touchesMovedWithEvent:(NSEvent *)e { [self updateEvent:e phase:NSTouchPhaseMoved]; }
- (void)touchesEndedWithEvent:(NSEvent *)e { [self updateEvent:e phase:NSTouchPhaseEnded]; }
- (void)touchesCancelledWithEvent:(NSEvent *)e { [self releaseTouches]; }
- (void)drawRect:(NSRect)rect {
    [NSColor.blackColor setFill]; NSRectFill(rect);
    NSUInteger n=_labels.count; if (!n) return;
    CGFloat step=NSWidth(self.bounds)/n;
    NSDictionary *attrs=@{NSFontAttributeName:[NSFont systemFontOfSize:12 weight:NSFontWeightMedium],
                          NSForegroundColorAttributeName:NSColor.whiteColor};
    for (NSUInteger i=0;i<n;i++) {
        NSRect box=NSInsetRect(NSMakeRect(i*step,0,step,NSHeight(self.bounds)),1,1);
        [([_slots.allValues containsObject:@(i)]?NSColor.systemTealColor:NSColor.darkGrayColor) setFill];
        [[NSBezierPath bezierPathWithRoundedRect:box xRadius:4 yRadius:4] fill];
        NSString *label=_labels[i]; NSSize size=[label sizeWithAttributes:attrs];
        [NSGraphicsContext saveGraphicsState]; NSRectClip(box);
        [label drawAtPoint:NSMakePoint(NSMidX(box)-size.width/2,NSMidY(box)-size.height/2) withAttributes:attrs];
        [NSGraphicsContext restoreGraphicsState];
    }
}
@end
