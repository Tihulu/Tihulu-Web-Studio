// SPDX-License-Identifier: AGPL-3.0-or-later
// This file is compiled only in a temporary CI directory. No hardware access.
#import "Bridge.h"
#import <CoreMIDI/CoreMIDI.h>
#import "MIDIWire.h"
#include <stdio.h>
#include <string.h>
#include <unistd.h>

#ifdef TEST_HARDWARE
// Link the exact shipped stdio host and MIDI engine against this dummy class
// for tests of the armed state. No Hardware.m, motor renderer or HID input.
@implementation StudioHardware
- (instancetype)initWithEvents:(StudioEvent)events { return [super init]; }
- (NSDictionary *)devices { return @{@"type":@"devices",@"testDouble":@YES}; }
- (void)start {}
- (void)startSurfacesOnly {}
- (void)stop {}
- (void)pulse:(NSString *)pattern {}
- (void)observePointer:(NSEvent *)event {}
- (void)tone:(NSDictionary *)command {}
- (void)setHapticGain:(double)value {}
- (void)mute {}
@end
#else
// Separate peer. Never connect to physical endpoints or ambiguous names.
static MIDIEndpointRef findVirtual(BOOL source,NSString *name) {
    MIDIEndpointRef match=0;
    ItemCount length=source?MIDIGetNumberOfSources():MIDIGetNumberOfDestinations();
    for (ItemCount i=0;i<length;i++) {
        MIDIEndpointRef endpoint=source?MIDIGetSource(i):MIDIGetDestination(i);
        MIDIEntityRef owner=0;
        MIDIEndpointGetEntity(endpoint,&owner);
        if (owner) continue;
        CFStringRef label=NULL;
        if (MIDIObjectGetStringProperty(endpoint,kMIDIPropertyName,&label)!=noErr || !label) continue;
        NSString *value=CFBridgingRelease(label);
        if (![value isEqual:name]) continue;
        if (match) return 0;
        match=endpoint;
    }
    return match;
}
int main(void) {
    @autoreleasepool {
        setvbuf(stdout,NULL,_IONBF,0);
        MIDIClientRef client=0;
        MIDIPortRef input=0,output=0;
        if (MIDIClientCreate(CFSTR("Surface test client"),NULL,NULL,&client)!=noErr) return 1;
        MIDIEndpointRef source=0,destination=0;
        for (int i=0; i<60 && !(source && destination); i++) {
            CFRunLoopRunInMode(kCFRunLoopDefaultMode,.05,false);
            source=findVirtual(YES,@"Tihulu Mac Studio");
            destination=findVirtual(NO,@"Tihulu Haptic In");
        }
        if (!source || !destination) return 2;
        __block StudioWire parser={0};
        if (MIDIInputPortCreateWithBlock(client,CFSTR("Test receiver"),&input,^(const MIDIPacketList *packets,void *unused){
            const MIDIPacket *p=&packets->packet[0];
            for (UInt32 i=0;i<packets->numPackets;i++,p=MIDIPacketNext(p)) {
                for (UInt16 j=0;j<p->length;j++) {
                    uint8_t bytes[3];
                    if (studioRead(&parser,p->data[j],bytes)==3)
                        printf("{\"type\":\"out\",\"bytes\":[%u,%u,%u]}\n",bytes[0],bytes[1],bytes[2]);
                }
            }
        })!=noErr || MIDIPortConnectSource(input,source,NULL)!=noErr) return 3;
        if (MIDIOutputPortCreate(client,CFSTR("Test sender"),&output)!=noErr) return 4;
        puts("{\"type\":\"peer\"}");
        char line[64];
        while (fgets(line,sizeof line,stdin)) {
            if (strcmp(line,"send\n")) return 5;
            MIDIPacketList list;
            const uint8_t bytes[]={0x93,65,59, 0x83,65,0};
            if (!MIDIPacketListAdd(&list,sizeof list,MIDIPacketListInit(&list),0,sizeof bytes,bytes) ||
                MIDISend(output,destination,&list)!=noErr) return 6;
            puts("{\"type\":\"sent\"}");
        }
        MIDIClientDispose(client);
    }
    return 0;
}
#endif
