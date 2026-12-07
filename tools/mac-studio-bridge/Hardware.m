// SPDX-License-Identifier: AGPL-3.0-or-later
// The MT ABI and 96-byte contact layout follow HapticTrackpadDriver.swift from NoSpeakerMac.
#import "Bridge.h"
#import <IOKit/hid/IOHIDManager.h>
#import <IOKit/IOKitLib.h>
#import <dlfcn.h>
#import <math.h>

typedef int (*MTCallback)(void *,const void *,int,double,int);
typedef void (*MTRegister)(void *,MTCallback);
typedef void (*MTRun)(void *,int);
static __weak StudioHardware *listener;

static IOHIDDeviceRef findLid(void) CF_RETURNS_RETAINED;
static IOHIDDeviceRef findLid(void) {
    IOHIDManagerRef m=IOHIDManagerCreate(kCFAllocatorDefault,0);
    if (!m) return NULL;
    NSDictionary *criteria=@{@kIOHIDVendorIDKey:@0x05ac,@kIOHIDProductIDKey:@0x8104,
        @kIOHIDDeviceUsagePageKey:@0x20,@kIOHIDDeviceUsageKey:@0x8a};
    IOHIDManagerSetDeviceMatching(m,(__bridge CFDictionaryRef)criteria);
    NSSet *set=CFBridgingRelease(IOHIDManagerCopyDevices(m));
    IOHIDDeviceRef device=(__bridge IOHIDDeviceRef)set.anyObject;
    if (device) CFRetain(device);
    CFRelease(m); return device;
}
static BOOL soleMouseHID(void) {
    IOHIDManagerRef m=IOHIDManagerCreate(kCFAllocatorDefault,0);
    if (!m) return NO;
    IOHIDManagerSetDeviceMatching(m,(__bridge CFDictionaryRef)@{@kIOHIDVendorIDKey:@0x05ac});
    NSSet *set=CFBridgingRelease(IOHIDManagerCopyDevices(m)); BOOL mouse=NO,otherPad=NO;
    for (id obj in set) {
        IOHIDDeviceRef hid=(__bridge IOHIDDeviceRef)obj;
        id product=(__bridge id)IOHIDDeviceGetProperty(hid,CFSTR(kIOHIDProductKey));
        if (![product isKindOfClass:[NSString class]]) continue;
        NSString *name=[product lowercaseString];
        if ([name containsString:@"magic mouse"] || [name isEqual:@"apple wireless mouse"]) mouse=YES;
        if ([name containsString:@"magic trackpad"] || [name isEqual:@"apple wireless trackpad"]) otherPad=YES;
    }
    CFRelease(m); return mouse&&!otherPad;
}

@protocol TihuluRender
- (void)clear;
- (void)update:(NSDictionary *)command;
- (NSDictionary *)frameWithGain:(double)value;
@end
@interface StudioHardware()
- (void)readDevice:(void *)device data:(const void *)data count:(int)count;
@end
static int touches(void *device,const void *data,int count,double timestamp,int frame) {
    @autoreleasepool { [listener readDevice:device data:data count:count]; } return 0;
}

@implementation StudioHardware {
    StudioEvent _emit;
    void *_framework;
    CFArrayRef (*_list)(void);
    int (*_deviceID)(void *,uint64_t *);
    bool (*_builtIn)(void *);
    CFTypeRef (*_actuator)(uint64_t);
    MTRegister _register,_unregister;
    MTRun _start,_stop;
    int (*_motorOpen)(CFTypeRef), (*_motorClose)(CFTypeRef);
    CFTypeRef (*_makeWave)(CFDictionaryRef,int);
    int (*_playWave)(CFTypeRef,CFTypeRef,uint32_t,float,float);
    CFTypeRef _motor;
    id<TihuluRender> _mixer;
    BOOL _rendererFailed;
    double _gain,_lastFrame,_lastLidReceipt;
    NSMutableDictionary *_observations,*_times;
    NSString *_clicked;
    NSNumber *_clickID,*_pressure;
    BOOL _buttonHeld;
    CFArrayRef _inventory;
    NSMutableDictionary<NSValue *,NSString *> *_routes;
    NSSet<NSNumber *> *_identities;
    NSMutableArray *_frames;
    NSTimer *_timer;
    NSUInteger _ticks,_epoch;
    BOOL _active,_haptics,_lidOK,_lidBusy;
    NSInteger _lastDegrees;
    CFTimeInterval _lastPulse;
    IOHIDDeviceRef _lid;
    dispatch_queue_t _lidQueue;
}
- (instancetype)initWithEvents:(StudioEvent)events {
    if (!(self=[super init])) return nil;
    _emit=[events copy]; _frames=[NSMutableArray array]; _routes=[NSMutableDictionary dictionary];
    _gain=.35; _observations=[NSMutableDictionary dictionary]; _times=[NSMutableDictionary dictionary];
    NSString *library=[NSBundle.mainBundle.privateFrameworksPath stringByAppendingPathComponent:@"TihuluStudioHaptics.dylib"];
    if (library && dlopen(library.fileSystemRepresentation,RTLD_LOCAL|RTLD_NOW))
        _mixer=[NSClassFromString(@"TihuluMacStudioHapticMixer") new];
    _lidQueue=dispatch_queue_create("studio.lid",DISPATCH_QUEUE_SERIAL);
    _framework=dlopen("/System/Library/PrivateFrameworks/MultitouchSupport.framework/MultitouchSupport",RTLD_LOCAL|RTLD_NOW);
    if (_framework) {
        _list=dlsym(_framework,"MTDeviceCreateList"); _deviceID=dlsym(_framework,"MTDeviceGetDeviceID");
        _builtIn=dlsym(_framework,"MTDeviceIsBuiltIn"); _actuator=dlsym(_framework,"MTActuatorCreateFromDeviceID");
        _register=dlsym(_framework,"MTRegisterContactFrameCallback"); _unregister=dlsym(_framework,"MTUnregisterContactFrameCallback");
        _motorOpen=dlsym(_framework,"MTActuatorOpen"); _motorClose=dlsym(_framework,"MTActuatorClose");
        _makeWave=dlsym(_framework,"MTActuationCreateFromDictionary"); _playWave=dlsym(_framework,"MTActuationActuate");
        _start=dlsym(_framework,"MTDeviceStart"); _stop=dlsym(_framework,"MTDeviceStop");
    }
    return self;
}
- (NSDictionary *)devices {
    NSArray *values; @synchronized(self) { values=_routes.allValues; }
    return @{@"type":@"devices",@"trackpad":@([values containsObject:@"trackpad"]),@"mouse":@([values containsObject:@"mouse"]),
             @"haptics":@(_haptics),@"musicalHaptics":@(_motor && _mixer && !_rendererFailed),@"lid":@(_lidOK)};
}
- (void)releaseSurfaces {
    NSDictionary *old;
    @synchronized(self) { old=[_routes copy]; [_routes removeAllObjects]; [_frames removeAllObjects]; }
    for (NSValue *v in old) {
        _unregister(v.pointerValue,touches); _stop(v.pointerValue,0);
        _emit(@{@"type":@"contacts",@"source":old[v],@"contacts":@[]});
    }
    [self mute];
    if (_motor) { _motorClose(_motor); CFRelease(_motor); _motor=NULL; }
    if (_clicked) [self releaseButton];
    [_observations removeAllObjects]; [_times removeAllObjects]; _buttonHeld=NO;
    if (_inventory) CFRelease(_inventory); _inventory=NULL; _identities=nil; _haptics=NO;
}
- (void)refresh {
    if (!(_list && _register && _unregister && _start && _stop && _deviceID && _builtIn)) return;
    // The array retains private device handles. Never send Objective-C messages to the handles themselves.
    CFArrayRef devices=_list();
    if (!devices) { [self releaseSurfaces]; _emit(self.devices); return; }
    CFIndex count=CFArrayGetCount(devices);
    if (count<0 || count>64) { CFRelease(devices); [self releaseSurfaces]; _emit(self.devices); return; }
    NSMutableSet *ids=[NSMutableSet set]; NSMutableArray<NSValue *> *external=[NSMutableArray array], *pads=[NSMutableArray array];
    for (CFIndex i=0;i<count;i++) {
        void *ptr=(void *)CFArrayGetValueAtIndex(devices,i); uint64_t uid=0;
        if (!ptr || _deviceID(ptr,&uid)!=0 || [ids containsObject:@(uid)]) {
            CFRelease(devices); [self releaseSurfaces]; _emit(self.devices); return;
        }
        [ids addObject:@(uid)]; [(_builtIn(ptr)?pads:external) addObject:[NSValue valueWithPointer:ptr]];
    }
    if ([_identities isEqual:ids]) { CFRelease(devices); return; }
    [self releaseSurfaces];
    _identities=[ids copy]; _inventory=devices;
    NSMutableDictionary *found=[NSMutableDictionary dictionary];
    if (pads.count==1) found[pads.firstObject]=@"trackpad";
    if (external.count==1) {
        void *ptr=external.firstObject.pointerValue;
        if (soleMouseHID()) found[[NSValue valueWithPointer:ptr]]=@"mouse";
        else if (!pads.count && _actuator) {
            uint64_t uid=0;
            if (_deviceID(ptr,&uid)==0) { CFTypeRef motor=_actuator(uid); if (motor) { CFRelease(motor); found[[NSValue valueWithPointer:ptr]]=@"trackpad"; } }
        }
    }
    @synchronized(self) { [_routes addEntriesFromDictionary:found]; }
    for (NSValue *v in found) {
        if ([found[v] isEqual:@"trackpad"] && _actuator) {
            uint64_t uid=0;
            if (_deviceID(v.pointerValue,&uid)==0) { CFTypeRef motor=_actuator(uid); if (motor) {
                _haptics=YES;
                if (_mixer && _motorOpen && _motorClose && _makeWave && _playWave && _motorOpen(motor)==0) _motor=motor;
                else CFRelease(motor);
            } }
        }
        _register(v.pointerValue,touches); _start(v.pointerValue,0);
    }
    _emit(self.devices);
}
- (void)readDevice:(void *)device data:(const void *)data count:(int)count {
    @synchronized(self) {
        NSString *source=_routes[[NSValue valueWithPointer:device]];
        if (!source) return;
        NSMutableArray *contacts=[NSMutableArray array];
        if (count>0 && count<=32 && data) for (int i=0;i<count;i++) {
            const uint8_t *p=(const uint8_t *)data+i*96;
            int32_t ident,state; float x,y,size;
            memcpy(&ident,p+16,4); memcpy(&state,p+20,4); memcpy(&x,p+32,4); memcpy(&y,p+36,4); memcpy(&size,p+48,4);
            if (state<3 || state>4 || !isfinite(x)||!isfinite(y)||x<0||y<0||x>1||y>1) continue;
            NSMutableDictionary *point=[@{@"id":@(ident),@"x":@(x),@"y":@(1-y)} mutableCopy];
            if (isfinite(size)&&size>=0) point[@"size"]=@(size);
            [contacts addObject:point];
        }
        if (_frames.count>=48) {
            [_frames removeAllObjects];
            for (NSString *kind in _routes.allValues) [_frames addObject:@{@"type":@"contacts",@"source":kind,@"contacts":@[]}];
        }
        [_frames addObject:@{@"type":@"contacts",@"source":source,@"contacts":contacts,@"receipt":@(NSProcessInfo.processInfo.systemUptime)}];
    }
}
- (void)releaseButton {
    if (_clicked && _clickID) _emit(@{@"type":@"button",@"source":_clicked,@"id":_clickID,@"down":@NO});
    _clicked=nil; _clickID=nil; _pressure=nil;
}
- (void)forwardFrame:(NSDictionary *)frame {
    NSString *source=frame[@"source"]; NSArray *points=frame[@"contacts"];
    _observations[source]=points; _times[source]=frame[@"receipt"] ?: @(NSProcessInfo.processInfo.systemUptime);
    if (_clicked && [source isEqual:_clicked] && ![[points valueForKey:@"id"] containsObject:_clickID]) [self releaseButton];
    NSUInteger total=0; for (NSArray *list in _observations.allValues) total+=list.count;
    if (_clicked && total!=1) [self releaseButton];
    NSMutableArray *annotated=[NSMutableArray array];
    for (NSDictionary *p in points) {
        NSMutableDictionary *v=[p mutableCopy]; BOOL pressed=[source isEqual:_clicked] && [_clickID isEqual:p[@"id"]];
        v[@"pressed"]=@(pressed);
        if (pressed && _pressure) v[@"pressure"]=_pressure;
        [annotated addObject:v];
    }
    _emit(@{@"type":@"contacts",@"source":source,@"contacts":annotated});
}
- (void)drainFrames { NSArray *batch; @synchronized(self) { batch=[_frames copy]; [_frames removeAllObjects]; }
    for (NSDictionary *frame in batch) [self forwardFrame:frame];
}
- (void)observePointer:(NSEvent *)event {
    if (!_active) return;
    BOOL down=event.type==NSEventTypeLeftMouseDown;
    if (event.type==NSEventTypeLeftMouseUp) { _buttonHeld=NO; [self releaseButton]; return; }
    if (!down && event.type!=NSEventTypePressure && event.type!=NSEventTypeLeftMouseDragged) return;
    [self drainFrames];
    if (down) {
        if (_buttonHeld) return;
        _buttonHeld=YES;
        double now=NSProcessInfo.processInfo.systemUptime;
        if (event.timestamp>now || now-event.timestamp>=.10) return;
        NSString *owner=nil; NSNumber *finger=nil;
        for (NSString *source in _observations) {
            NSArray *points=_observations[source]; if (!points.count) continue;
            double seen=[_times[source] doubleValue];
            if (owner || points.count!=1 || seen>event.timestamp || now-seen>=.35) return;
            owner=source; finger=points.firstObject[@"id"];
        }
        if (!owner) return;
        _clicked=owner; _clickID=finger;
    }
    if (!_clicked || !_clickID) return;
    if ([_clicked isEqual:@"trackpad"] && event.type==NSEventTypePressure && isfinite(event.pressure))
        _pressure=@(fmax(0,fmin(1,event.pressure)));
    NSMutableDictionary *edge=[@{@"type":@"button",@"source":_clicked,@"id":_clickID,@"down":@YES} mutableCopy];
    if (_pressure) edge[@"pressure"]=_pressure;
    _emit(edge);
}
- (void)tone:(NSDictionary *)cmd { if (_active && _motor && !_rendererFailed) [_mixer update:cmd]; }
- (void)mute { [_mixer clear]; }
- (void)setHapticGain:(double)value { if (isfinite(value)) _gain=MAX(0,MIN(1,value)); }
- (void)renderMotor {
    if (!_motor || !_mixer || _rendererFailed) return;
    NSDictionary *render=[_mixer frameWithGain:_gain];
    if (!render) return;
    CFTypeRef wave=_makeWave((__bridge CFDictionaryRef)render[@"shape"],0);
    int result=wave?_playWave(wave,_motor,0,[render[@"level"] floatValue],0):-1;
    if (wave) CFRelease(wave);
    if (result) { _rendererFailed=YES; [self mute]; _emit(self.devices);
        _emit(@{@"type":@"status",@"message":@"The trackpad rejected the haptic frame. Stop and re-enable hardware to retry."}); }
}
- (void)pollLid {
    if (!_lid || _lidBusy) return;
    IOHIDDeviceRef device=_lid; CFRetain(device);
    NSUInteger epoch=_epoch; _lidBusy=YES; double receipt=NSProcessInfo.processInfo.systemUptime;
    dispatch_async(_lidQueue,^{
        uint8_t bytes[8]={0}; CFIndex length=sizeof(bytes);
        IOReturn rc=IOHIDDeviceGetReport(device,kIOHIDReportTypeFeature,1,bytes,&length);
        NSInteger degrees=(length>=3 && length<=8)?bytes[1]+256*bytes[2]:-1;
        BOOL valid=rc==kIOReturnSuccess && degrees>=5 && degrees<=175;
        CFRelease(device);
        dispatch_async(dispatch_get_main_queue(),^{
            if (epoch!=self->_epoch) return;
            self->_lidBusy=NO;
            BOOL fresh=valid && NSProcessInfo.processInfo.systemUptime-receipt<.35;
            if (fresh) self->_lastLidReceipt=receipt;
            if (fresh!=self->_lidOK) { self->_lidOK=fresh; self->_lastDegrees=-1; self->_emit(self.devices); }
            if (fresh) {
                self->_lastDegrees=degrees; self->_emit(@{@"type":@"lid",@"degrees":@(degrees),@"timestamp":@(receipt)});
            }
        });
    });
}
- (void)start {
    if (_active) return;
    _active=YES; _epoch++; _ticks=0; _lastDegrees=-1; _rendererFailed=NO; _lidBusy=NO; listener=self;
    [self refresh]; _lid=findLid();
    if (_lid && IOHIDDeviceOpen(_lid,kIOHIDOptionsTypeNone)!=kIOReturnSuccess) { CFRelease(_lid); _lid=NULL; }
    [self pollLid]; _emit(self.devices);
    __weak StudioHardware *weak=self;
    _timer=[NSTimer timerWithTimeInterval:1.0/120 repeats:YES block:^(NSTimer *timer){ [weak tick]; }];
    [NSRunLoop.mainRunLoop addTimer:_timer forMode:NSRunLoopCommonModes];
}
- (void)tick {
    [self drainFrames];
    double now=NSProcessInfo.processInfo.systemUptime;
    // Retire vanished contacts even if the device disappears without its terminal empty frame.
    for (NSString *source in _observations.allKeys) {
        if ([_observations[source] count] && now-[_times[source] doubleValue]>=.35)
            [self forwardFrame:@{@"source":source,@"contacts":@[],@"receipt":@(now)}];
    }
    if (_lidOK && now-_lastLidReceipt>=.35) { _lidOK=NO; _emit(self.devices); }
    if (now-_lastFrame>=.015) { _lastFrame=now; [self renderMotor]; }
    if (++_ticks%12==0) [self pollLid];
    if (_ticks%144==0) [self refresh];
}
- (void)pulse:(NSString *)pattern {
    CFTimeInterval now=NSProcessInfo.processInfo.systemUptime;
    if (!_active || !_haptics || now-_lastPulse<0.045) return;
    _lastPulse=now;
    NSHapticFeedbackPattern p=[pattern isEqual:@"alignment"]?NSHapticFeedbackPatternAlignment:
        [pattern isEqual:@"levelChange"]?NSHapticFeedbackPatternLevelChange:NSHapticFeedbackPatternGeneric;
    [NSHapticFeedbackManager.defaultPerformer performFeedbackPattern:p performanceTime:NSHapticFeedbackPerformanceTimeNow];
}
- (void)stop {
    if (!_active) return;
    _epoch++; _active=NO; [_timer invalidate]; _timer=nil;
    listener=nil;
    [self releaseSurfaces];
    if (_lid) {
        IOHIDDeviceRef d=_lid; _lid=NULL;
        dispatch_async(_lidQueue,^{IOHIDDeviceClose(d,kIOHIDOptionsTypeNone); CFRelease(d);});
    }
    _lidOK=NO; _emit(self.devices);
}
@end
