// SPDX-License-Identifier: AGPL-3.0-or-later
#import "Bridge.h"

@implementation StudioStrip {
    NSMutableDictionary<id<NSCopying>,NSMutableDictionary *> *_fingers;
    NSUInteger _nextOwner;
}
- (instancetype)initWithFrame:(NSRect)frame {
    if ((self=[super initWithFrame:frame])) {
        _fingers=[NSMutableDictionary dictionary]; NSMutableArray *items=[NSMutableArray array];
        for (int i=0;i<8;i++) [items addObject:@{@"label":[@(i+1) stringValue],@"weight":@1}];
        _items=items;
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
- (void)setItems:(NSArray<NSDictionary *> *)items {
    if ([_items isEqualToArray:items]) return;
    [self releaseTouches]; _items=[items copy]; [self setNeedsDisplay:YES];
}
- (NSRect)boxForSlot:(NSUInteger)slot {
    double total=0,start=0;
    for (NSUInteger i=0;i<_items.count;i++) {
        double weight=[_items[i][@"weight"] doubleValue];
        if (i<slot) start+=weight;
        total+=weight;
    }
    return NSMakeRect(start/total*NSWidth(self.bounds),0,[_items[slot][@"weight"] doubleValue]/total*NSWidth(self.bounds),NSHeight(self.bounds));
}
- (void)releaseTouches {
    if (_events) for (NSDictionary *finger in _fingers.allValues) {
        NSMutableDictionary *end=[finger mutableCopy]; end[@"down"]=@NO; end[@"cancelled"]=@YES; _events(end);
    }
    [_fingers removeAllObjects]; [self setNeedsDisplay:YES];
}
- (void)updateEvent:(NSEvent *)event phase:(NSTouchPhase)phase {
    if (!_capturing || !_items.count || NSWidth(self.bounds)<1) return;
    for (NSTouch *touch in [event touchesMatchingPhase:phase inView:self]) {
        id<NSCopying> ident=touch.identity;
        NSPoint p=[touch locationInView:self];
        if (!isfinite(p.x) || !isfinite(p.y)) continue;
        NSMutableDictionary *finger=_fingers[ident];
        if (phase==NSTouchPhaseBegan && !finger) {
            NSUInteger slot=0;
            while (slot+1<_items.count && p.x>=NSMaxX([self boxForSlot:slot])) slot++;
            finger=[@{@"type":@"touchbar",@"index":@(slot),@"owner":[NSString stringWithFormat:@"bar-%lu",(unsigned long)++_nextOwner]} mutableCopy];
            _fingers[ident]=finger;
        }
        if (!finger) continue;
        NSRect box=[self boxForSlot:[finger[@"index"] unsignedIntegerValue]];
        BOOL down=phase==NSTouchPhaseBegan || phase==NSTouchPhaseMoved;
        finger[@"width"]=@(NSWidth(box));
        finger[@"down"]=@(down); finger[@"cancelled"]=@NO;
        finger[@"value"]=@(MAX(0,MIN(1,(p.x-NSMinX(box))/MAX(1,NSWidth(box)))));
        finger[@"y"]=@(MAX(0,MIN(1,1.0-(p.y-NSMinY(box))/MAX(1,NSHeight(box)))));
        if (_events) _events([finger copy]);
        if (!down) [_fingers removeObjectForKey:ident];
    }
    [self setNeedsDisplay:YES];
}
- (void)touchesBeganWithEvent:(NSEvent *)e { [self updateEvent:e phase:NSTouchPhaseBegan]; }
- (void)touchesMovedWithEvent:(NSEvent *)e { [self updateEvent:e phase:NSTouchPhaseMoved]; }
- (void)touchesEndedWithEvent:(NSEvent *)e { [self updateEvent:e phase:NSTouchPhaseEnded]; }
- (void)touchesCancelledWithEvent:(NSEvent *)e { [self releaseTouches]; }
- (void)drawLabel:(NSString *)s inBox:(NSRect)box color:(NSColor *)color {
    NSDictionary *attrs=@{NSFontAttributeName:[NSFont systemFontOfSize:10 weight:NSFontWeightMedium],NSForegroundColorAttributeName:color};
    NSSize size=[s sizeWithAttributes:attrs]; [NSGraphicsContext saveGraphicsState]; NSRectClip(box);
    [s drawAtPoint:NSMakePoint(NSMidX(box)-size.width/2,NSMidY(box)-size.height/2) withAttributes:attrs];
    [NSGraphicsContext restoreGraphicsState];
}
- (void)drawRect:(NSRect)rect {
    [NSColor.blackColor setFill]; NSRectFill(rect);
    for (NSUInteger i=0;i<_items.count;i++) {
        NSDictionary *item=_items[i]; NSRect box=NSInsetRect([self boxForSlot:i],1,1);
        BOOL held=[[_fingers.allValues valueForKey:@"index"] containsObject:@(i)];
        BOOL keys=[item[@"kind"] isEqual:@"keys"];
        NSArray *names=item[@"labels"], *black=item[@"black"];
        [((keys || held)?(keys?NSColor.whiteColor:NSColor.systemTealColor):NSColor.darkGrayColor) setFill];
        [[NSBezierPath bezierPathWithRoundedRect:box xRadius:3 yRadius:3] fill];
        BOOL keyboard=keys && names.count && names.count==black.count;
        if (keyboard || ([item[@"kind"] isEqual:@"chords"] && names.count)) {
            NSUInteger whites=0; for (NSUInteger j=0;j<names.count;j++) if (!keyboard || ![black[j] boolValue]) whites++;
            BOOL startBlack=keyboard && [black.firstObject boolValue], endBlack=keyboard && [black.lastObject boolValue];
            double w=NSWidth(box)/MAX(1,whites+(startBlack?.5:0)+(endBlack?.5:0));
            for (int pass=0;pass<2;pass++) {
                double before=startBlack?.5:0;
                for (NSUInteger j=0;j<names.count;j++) {
                    BOOL accidental=keyboard && [black[j] boolValue];
                    if (accidental==(pass==1)) {
                        NSRect key=NSMakeRect(NSMinX(box)+before*w,NSMinY(box),w,NSHeight(box));
                        if (accidental) { key.origin.x-=w*.30; key.size.width=w*.60; key.size.height*=.62; key.origin.y=NSMaxY(box)-key.size.height; }
                        key=NSIntersectionRect(NSInsetRect(key,.5,0),box);
                        if (accidental) { [NSColor.blackColor setFill]; NSRectFill(key); }
                        else { [NSColor.grayColor setStroke]; [NSBezierPath strokeRect:key]; }
                        if (keyboard && !accidental) key.size.height*=.40;
                        [self drawLabel:names[j] inBox:key color:(keyboard && !accidental)?NSColor.blackColor:NSColor.whiteColor];
                    }
                    if (!accidental) before++;
                }
            }
        } else [self drawLabel:item[@"label"] inBox:box color:NSColor.whiteColor];
        if (held) { [NSColor.systemTealColor setFill]; NSRectFill(NSMakeRect(box.origin.x,0,box.size.width,2)); }
    }
}
@end
