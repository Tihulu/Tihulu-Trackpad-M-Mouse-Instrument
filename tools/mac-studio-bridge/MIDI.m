// SPDX-License-Identifier: AGPL-3.0-or-later
#import "Bridge.h"
#import "MIDIWire.h"
#import <CoreMIDI/CoreMIDI.h>

static NSString *const VirtualSource = @"tihulu-virtual-source";
static NSString *endpointID(MIDIEndpointRef ep) {
    SInt32 id = 0;
    if (!ep || MIDIObjectGetIntegerProperty(ep,kMIDIPropertyUniqueID,&id) != noErr) return nil;
    return [NSString stringWithFormat:@"%d", (int)id];
}
static NSString *endpointName(MIDIEndpointRef ep) {
    CFStringRef name=NULL;
    if (MIDIObjectGetStringProperty(ep,kMIDIPropertyDisplayName,&name) != noErr || !name) return endpointID(ep);
    return CFBridgingRelease(name);
}
static NSArray *listPorts(BOOL sources, MIDIEndpointRef own) {
    NSMutableArray *rows=[NSMutableArray array];
    ItemCount count=sources?MIDIGetNumberOfSources():MIDIGetNumberOfDestinations();
    for (ItemCount i=0;i<count;i++) {
        MIDIEndpointRef ep=sources?MIDIGetSource(i):MIDIGetDestination(i);
        NSString *uid=endpointID(ep);
        if (uid && ep!=own) [rows addObject:@{@"id":uid,@"name":endpointName(ep) ?: uid}];
    }
    return rows;
}

@implementation StudioMIDI {
    StudioEvent _emit;
    MIDIClientRef _client;
    MIDIPortRef _input, _output;
    MIDIEndpointRef _source, _selected;
    NSString *_selectedID;
    NSMutableDictionary<NSString *,NSMutableIndexSet *> *_channels;
    StudioWire _parser;
    NSDictionary<NSString *,NSNumber *> *_outputRefs;
    NSMutableDictionary<NSString *,NSMutableIndexSet *> *_held;
    BOOL _drainPending;
    NSMutableArray<NSArray *> *_inbox;
}
- (instancetype)initWithEvents:(StudioEvent)events {
    if (!(self=[super init])) return nil;
    _emit=[events copy]; _channels=[NSMutableDictionary dictionary]; _inbox=[NSMutableArray array]; _held=[NSMutableDictionary dictionary];
    __weak StudioMIDI *weak=self;
    if (MIDIClientCreateWithBlock(CFSTR("Tihulu Mac Studio"),&_client,^(const MIDINotification *note){
        if (note->messageID==kMIDIMsgSetupChanged || note->messageID==kMIDIMsgObjectAdded || note->messageID==kMIDIMsgObjectRemoved)
            dispatch_async(dispatch_get_main_queue(),^{[weak publishPorts];});
    })==noErr) {
        MIDIOutputPortCreate(_client,CFSTR("Studio output"),&_output);
        MIDISourceCreate(_client,CFSTR("Tihulu Mac Studio"),&_source);
        MIDIInputPortCreateWithBlock(_client,CFSTR("Studio input"),&_input,^(const MIDIPacketList *list,void *connection){
            [weak receive:list from:(MIDIEndpointRef)(uintptr_t)connection];
        });
    }
    return self;
}
- (void)receive:(const MIDIPacketList *)packets from:(MIDIEndpointRef)endpoint {
    // Bound queued work even when a controller floods the input. On overflow, reset held voices.
    @synchronized(self) {
        if (endpoint!=_selected || !endpoint) return;
        const MIDIPacket *p=&packets->packet[0];
        for (UInt32 i=0;i<packets->numPackets;i++,p=MIDIPacketNext(p)) {
            for (unsigned j=0;j<p->length;j++) {
                uint8_t bytes[3]; unsigned n=studioRead(&_parser,p->data[j],bytes);
                if (!n) continue;
                if (_inbox.count>=256) { [_inbox removeAllObjects]; [_inbox addObject:@[]]; }
                [_inbox addObject:n==2?@[@(bytes[0]),@(bytes[1])]:@[@(bytes[0]),@(bytes[1]),@(bytes[2])]];
            }
        }
        if (_drainPending || !_inbox.count) return;
        _drainPending=YES;
    }
    dispatch_async(dispatch_get_main_queue(),^{
        NSArray *batch; NSString *port;
        @synchronized(self) { batch=[self->_inbox copy]; port=self->_selectedID;
            [self->_inbox removeAllObjects]; self->_drainPending=NO; }
        if (port) for (NSArray *bytes in batch) self->_emit(bytes.count?@{@"type":@"midiIn",@"bytes":bytes,@"port":port}:@{@"type":@"inputReset"});
    });
}
- (void)publishPorts {
    NSArray *inputs=listPorts(YES,_source);
    if (_selected && ![[inputs valueForKey:@"id"] containsObject:endpointID(_selected) ?: @""]) {
        [self selectInput:@""]; _emit(@{@"type":@"inputReset"});
    }
    NSMutableArray *outputs=[NSMutableArray array]; NSMutableDictionary *refs=[NSMutableDictionary dictionary];
    if (_output) for (ItemCount i=0;i<MIDIGetNumberOfDestinations();i++) {
        MIDIEndpointRef ep=MIDIGetDestination(i); NSString *uid=endpointID(ep);
        if (!uid) continue;
        refs[uid]=@(ep); [outputs addObject:@{@"id":uid,@"name":endpointName(ep) ?: uid}];
    }
    _outputRefs=refs;
    if (_source) [outputs insertObject:@{@"id":VirtualSource,@"name":@"Tihulu Mac Studio"} atIndex:0];
    _emit(@{@"type":@"ports",@"inputs":inputs,@"outputs":outputs});
}
- (void)selectInput:(NSString *)identifier {
    if (_selected && [endpointID(_selected) isEqual:identifier]) return;
    MIDIEndpointRef prior;
    @synchronized(self) { prior=_selected; _selected=0; _selectedID=nil; _parser=(StudioWire){0}; [_inbox removeAllObjects]; }
    if (_input && prior) MIDIPortDisconnectSource(_input,prior);
    if (!identifier.length || !_input) return;
    for (ItemCount i=0;i<MIDIGetNumberOfSources();i++) {
        MIDIEndpointRef ep=MIDIGetSource(i);
        if (ep==_source || ![endpointID(ep) isEqual:identifier]) continue;
        @synchronized(self) { _selected=ep; _selectedID=[identifier copy]; }
        if (MIDIPortConnectSource(_input,ep,(void *)(uintptr_t)ep)!=noErr) {
            @synchronized(self) { _selected=0; _selectedID=nil; }
            _emit(@{@"type":@"status",@"message":@"CoreMIDI could not open this input."});
        }
        return;
    }
}
- (void)write:(const uint8_t *)bytes length:(unsigned)n to:(NSString *)identifier {
    MIDIPacketList list;
    if (!MIDIPacketListAdd(&list,sizeof(list),MIDIPacketListInit(&list),0,n,bytes)) return;
    if ([identifier isEqual:VirtualSource]) { if (_source) MIDIReceived(_source,&list); return; }
    MIDIEndpointRef ep=[_outputRefs[identifier] unsignedIntValue];
    if (_output && ep) MIDISend(_output,ep,&list);
}
- (void)send:(NSArray *)data to:(NSString *)identifier {
    if (data.count<2 || data.count>3 || !identifier.length) return;
    if ([identifier isEqual:VirtualSource] ? !_source : !_outputRefs[identifier]) return;
    uint8_t bytes[3];
    for (NSUInteger i=0;i<data.count;i++) {
        NSNumber *v=data[i];
        if (![v isKindOfClass:[NSNumber class]] || v.doubleValue!=v.integerValue ||
            v.integerValue<0 || v.integerValue>(i?127:239)) return;
        bytes[i]=v.unsignedCharValue;
    }
    if (studioLength(bytes[0])!=data.count) return;
    NSMutableIndexSet *used=_channels[identifier];
    if (!used) _channels[identifier]=used=[NSMutableIndexSet indexSet];
    [used addIndex:bytes[0]&15];
    uint8_t family=bytes[0]&0xf0;
    if (family==0x90 || family==0x80) {
        NSUInteger key=((bytes[0]&15)<<7)|bytes[1];
        NSMutableIndexSet *held=_held[identifier];
        if (!held) _held[identifier]=held=[NSMutableIndexSet indexSet];
        if (family==0x90 && bytes[2]) [held addIndex:key]; else [held removeIndex:key];
    }
    [self write:bytes length:(unsigned)data.count to:identifier];
}
- (void)panic {
    for (NSString *port in _held) [_held[port] enumerateIndexesUsingBlock:^(NSUInteger key, BOOL *stop){
        uint8_t off[]={0x80|(key>>7),key&127,0}; [self write:off length:3 to:port];
    }];
    [_held removeAllObjects];
    for (NSString *port in _channels) [_channels[port] enumerateIndexesUsingBlock:^(NSUInteger ch, BOOL *stop){
        uint8_t cc[]={0xb0|ch,64,0}; [self write:cc length:3 to:port];
        cc[1]=123; [self write:cc length:3 to:port]; cc[1]=120; [self write:cc length:3 to:port];
        cc[1]=1; [self write:cc length:3 to:port];
        uint8_t bend[]={0xe0|ch,0,64}; [self write:bend length:3 to:port];
    }];
    [_channels removeAllObjects];
}
- (void)dealloc { if(_client) MIDIClientDispose(_client); }
@end
