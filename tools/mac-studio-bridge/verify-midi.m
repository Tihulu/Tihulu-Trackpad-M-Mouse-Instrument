// SPDX-License-Identifier: AGPL-3.0-or-later
// CoreMIDI loopback rehearsal. The test creates its own source and never selects a physical destination.
#import "Bridge.h"
#import "MIDIWire.h"
#import <CoreMIDI/CoreMIDI.h>

static BOOL waitFor(BOOL (^condition)(void)) {
    NSDate *end=[NSDate dateWithTimeIntervalSinceNow:5];
    while (!condition() && end.timeIntervalSinceNow>0) {
        [NSRunLoop.mainRunLoop runUntilDate:[NSDate dateWithTimeIntervalSinceNow:.015]];
    }
    return condition();
}
static BOOL contains(NSArray *events, uint8_t a, uint8_t b, uint8_t c) {
    return [events containsObject:@[@(a),@(b),@(c)]];
}
static void deliver(MIDIEndpointRef source,const uint8_t bytes[3]) {
    MIDIPacketList list; MIDIPacket *packet=MIDIPacketListInit(&list);
    if (MIDIPacketListAdd(&list,sizeof list,packet,0,3,bytes)) MIDIReceived(source,&list);
}
static int verify(void) {
    MIDIClientRef test=0; MIDIEndpointRef keyboard=0; MIDIPortRef monitor=0;
    if (MIDIClientCreateWithBlock(CFSTR("Mac Studio test harness"),&test,NULL)!=noErr) return 1;
    if (MIDISourceCreate(test,CFSTR("Isolated Mac Studio test keyboard"),&keyboard)!=noErr) return 2;
    NSMutableSet *previous=[NSMutableSet set];
    for(ItemCount i=0;i<MIDIGetNumberOfSources();i++) [previous addObject:@(MIDIGetSource(i))];
    NSMutableArray *received=[NSMutableArray array], *played=[NSMutableArray array];
    __block NSDictionary *ports=nil;
    StudioMIDI *studio=[[StudioMIDI alloc] initWithEvents:^(NSDictionary *e){
        if ([e[@"type"] isEqual:@"ports"]) ports=e;
        if ([e[@"type"] isEqual:@"midiIn"]) [received addObject:e[@"bytes"]];
    }];
    [studio publishPorts];
    if (![[ports[@"outputs"] valueForKey:@"id"] containsObject:@"tihulu-virtual-source"]) return 3;
    __block MIDIEndpointRef instrument=0;
    if (!waitFor(^BOOL{
        for (ItemCount i=0;i<MIDIGetNumberOfSources();i++) {
            MIDIEndpointRef ep=MIDIGetSource(i); if ([previous containsObject:@(ep)]) continue;
            CFStringRef cf=NULL;
            if (MIDIObjectGetStringProperty(ep,kMIDIPropertyName,&cf)==noErr && cf) {
                NSString *name=CFBridgingRelease(cf);
                if ([name isEqual:@"Tihulu Mac Studio"]) { instrument=ep; return YES; }
            }
        }
        return NO;
    })) return 4;
    __block StudioWire decoder={0};
    if (MIDIInputPortCreateWithBlock(test,CFSTR("DAW test input"),&monitor,^(const MIDIPacketList *packets,void *ref){
        const MIDIPacket *p=&packets->packet[0];
        for (UInt32 i=0;i<packets->numPackets;i++,p=MIDIPacketNext(p)) {
            for (UInt16 j=0;j<p->length;j++) {
                uint8_t b[3];
                if (studioRead(&decoder,p->data[j],b)!=3) continue;
                NSArray *bytes=@[@(b[0]),@(b[1]),@(b[2])];
                dispatch_async(dispatch_get_main_queue(),^{[played addObject:bytes];});
            }
        }
    })!=noErr || MIDIPortConnectSource(monitor,instrument,NULL)!=noErr) return 5;
    [studio send:@[@0x94,@60,@103] to:@"tihulu-virtual-source"];
    if (!waitFor(^BOOL{return contains(played,0x94,60,103);})) return 6;
    [studio panic];
    if (!waitFor(^BOOL{return contains(played,0x84,60,0) && contains(played,0xb4,64,0);})) return 7;
    SInt32 uid=0;
    if (MIDIObjectGetIntegerProperty(keyboard,kMIDIPropertyUniqueID,&uid)!=noErr) return 8;
    [studio selectInput:[NSString stringWithFormat:@"%d",(int)uid]];
    deliver(keyboard,(const uint8_t[]){0x92,65,88}); deliver(keyboard,(const uint8_t[]){0x82,65,0});
    if (!waitFor(^BOOL{return contains(received,0x92,65,88) && contains(received,0x82,65,0);})) return 9;
    [studio selectInput:@""];
    deliver(keyboard,(const uint8_t[]){0x91,71,42});
    [NSRunLoop.mainRunLoop runUntilDate:[NSDate dateWithTimeIntervalSinceNow:.15]];
    if (contains(received,0x91,71,42)) return 10;
    MIDIClientDispose(test);
    return 0;
}
int main(void) {
    @autoreleasepool {
        int result=verify();
        if (result) fprintf(stderr,"Virtual CoreMIDI regression failed at checkpoint %d.\n",result);
        else puts("Actual CoreMIDI virtual DAW route, owned note/pedal cleanup, external keyboard and disconnection passed.");
        return result;
    }
}
