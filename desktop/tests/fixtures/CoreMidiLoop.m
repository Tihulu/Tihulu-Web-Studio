// SPDX-License-Identifier: AGPL-3.0-or-later
#import <CoreMIDI/CoreMIDI.h>
#import <Foundation/Foundation.h>
#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>
#include "MIDIWire.h"

// Two uniquely named, private-to-this-test virtual endpoints. No external
// hardware or IAC configuration is needed, and no existing endpoint is used.
int main(void) {
    @autoreleasepool {
        NSString *prefix = [NSString stringWithFormat:@"Tihulu CI %d", getpid()];
        NSString *input = [prefix stringByAppendingString:@" Return"];
        NSString *output = [prefix stringByAppendingString:@" Send"];
        MIDIClientRef client = 0;
        MIDIEndpointRef source = 0, destination = 0;
        OSStatus status = MIDIClientCreate((__bridge CFStringRef)prefix, NULL, NULL, &client);
        if (status == noErr)
            status = MIDISourceCreate(client, (__bridge CFStringRef)input, &source);
        __block StudioWire parser = {0};
        if (status == noErr)
            status = MIDIDestinationCreateWithBlock(client, (__bridge CFStringRef)output, &destination,
                ^(const MIDIPacketList *list, void *connection) {
                    const MIDIPacket *packet = &list->packet[0];
                    for (UInt32 i = 0; i < list->numPackets; i++, packet = MIDIPacketNext(packet)) {
                        for (UInt16 j = 0; j < packet->length; j++) {
                            UInt8 bytes[3];
                            unsigned count = studioRead(&parser, packet->data[j], bytes);
                            if (!count) continue;
                            MIDIPacketList reply;
                            MIDIPacket *first = MIDIPacketListInit(&reply);
                            if (MIDIPacketListAdd(&reply, sizeof(reply), first, 0, count, bytes))
                                MIDIReceived(source, &reply);
                        }
                    }
                });
        if (status != noErr) {
            fprintf(stderr, "Could not create CoreMIDI test endpoints (OSStatus %d)\n", (int)status);
            if (client) MIDIClientDispose(client);
            return 1;
        }
        NSDictionary *ports = @{@"input":input,@"output":output};
        NSData *json = [NSJSONSerialization dataWithJSONObject:ports options:0 error:NULL];
        fwrite(json.bytes,1,json.length,stdout); putchar('\n'); fflush(stdout);
        dispatch_async(dispatch_get_global_queue(QOS_CLASS_UTILITY,0), ^{
            while (getchar() != EOF) {}
            dispatch_async(dispatch_get_main_queue(), ^{
                MIDIEndpointDispose(destination);
                MIDIEndpointDispose(source);
                MIDIClientDispose(client);
                exit(0);
            });
        });
        dispatch_main();
    }
    return 0;
}
