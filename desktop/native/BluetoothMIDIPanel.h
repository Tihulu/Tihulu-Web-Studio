// SPDX-License-Identifier: AGPL-3.0-or-later
#import <AppKit/AppKit.h>
#import <CoreAudioKit/CoreAudioKit.h>
#include <stdio.h>
#include <string.h>

// This entry point only displays the system's MIDI Bluetooth configuration.
// The musician chooses the peer and whether to connect or advertise.
static int runDesktopBluetoothMIDI(void) {
    NSApplication *app = NSApplication.sharedApplication;
    [app setActivationPolicy:NSApplicationActivationPolicyAccessory];
    [app finishLaunching];
    __attribute__((objc_precise_lifetime)) CABTLEMIDIWindowController *panel = [CABTLEMIDIWindowController new];
    NSWindow *window = panel.window;
    if (!window) return 1;
    id closed = [NSNotificationCenter.defaultCenter addObserverForName:NSWindowWillCloseNotification
        object:window queue:NSOperationQueue.mainQueue usingBlock:^(NSNotification *note) { [app terminate:nil]; }];
    NSFileHandle *input = NSFileHandle.fileHandleWithStandardInput;
    input.readabilityHandler = ^(NSFileHandle *handle) {
        NSData *bytes = handle.availableData;
        if (bytes.length == 0) handle.readabilityHandler = nil;
        dispatch_async(dispatch_get_main_queue(), ^{
            if (bytes.length == 0) [app terminate:nil];
            else { [app activateIgnoringOtherApps:YES]; [window makeKeyAndOrderFront:nil]; }
        });
    };
    [panel showWindow:nil];
    [app activateIgnoringOtherApps:YES];
    [window makeKeyAndOrderFront:nil];
    puts("bluetooth-midi-panel-ready"); fflush(stdout);
    [app run];
    input.readabilityHandler = nil;
    [NSNotificationCenter.defaultCenter removeObserver:closed];
    return 0;
}
