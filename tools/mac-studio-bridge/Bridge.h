// SPDX-License-Identifier: AGPL-3.0-or-later
#import <AppKit/AppKit.h>
typedef void (^StudioEvent)(NSDictionary *event);

@interface StudioHardware : NSObject
- (instancetype)initWithEvents:(StudioEvent)events;
- (void)start;
- (void)stop;
- (NSDictionary *)devices;
- (void)pulse:(NSString *)pattern;
- (void)observePointer:(NSEvent *)event;
- (void)tone:(NSDictionary *)command;
- (void)setHapticGain:(double)value;
- (void)mute;
@end

@interface StudioMIDI : NSObject
- (instancetype)initWithEvents:(StudioEvent)events;
- (void)publishPorts;
- (void)selectInput:(NSString *)identifier;
- (void)send:(NSArray *)bytes to:(NSString *)identifier;
- (void)panic;
@end

@interface StudioStrip : NSView
@property(nonatomic,copy) NSArray<NSDictionary *> *items;
@property(nonatomic,copy) StudioEvent events;
@property(nonatomic) BOOL capturing;
- (void)releaseTouches;
- (void)applyState:(NSDictionary *)state;
@end
