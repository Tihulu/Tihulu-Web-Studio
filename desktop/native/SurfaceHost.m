// SPDX-License-Identifier: AGPL-3.0-or-later
// One private stdio session. No window or network listener.
#import "Bridge.h"
#import "SurfaceInput.h"
#import <ApplicationServices/ApplicationServices.h>
#import <CoreMIDI/CoreMIDI.h>
#import <mach-o/dyld.h>
#include <errno.h>
#include <fcntl.h>
#include <limits.h>
#include <signal.h>
#include <stdio.h>
#include <string.h>
#include <unistd.h>

// This helper sits beside the primary executable. Resolve its own signed
// Frameworks folder even if CoreFoundation treats it as a plain command tool.
NSString *SurfaceFrameworks(void) {
    char path[PATH_MAX];
    uint32_t length=sizeof path;
    if (_NSGetExecutablePath(path,&length) != 0) return NSBundle.mainBundle.privateFrameworksPath;
    NSString *executable=[NSFileManager.defaultManager stringWithFileSystemRepresentation:path length:strlen(path)];
    NSString *contents=executable.stringByResolvingSymlinksInPath.stringByDeletingLastPathComponent.stringByDeletingLastPathComponent;
    return [contents stringByAppendingPathComponent:@"Frameworks"];
}

@interface SurfaceHost : NSObject
- (void)begin;
- (void)command:(NSDictionary *)message;
- (void)shutdown;
- (BOOL)shutdownComplete;
- (CGEventRef)filter:(CGEventRef)event type:(CGEventType)type;
@end

static CGEventRef filterClick(CGEventTapProxy proxy,CGEventType type,CGEventRef event,void *context) {
    return [(__bridge SurfaceHost *)context filter:event type:type];
}

@implementation SurfaceHost {
    StudioHardware *_hardware;
    StudioMIDI *_midi;
    NSString *_preferred;
    BOOL _active, _exiting, _shutdownComplete;
    NSTimeInterval _lastBeat;
    NSTimer *_watchdog;
    NSRunningApplication *_desktop;
    CFMachPortRef _tap;
    CFRunLoopSourceRef _tapSource;
    BOOL _clickGuard;
    bool _left,_right;
}
- (void)emit:(NSDictionary *)event {
    if (_exiting) return;
    if (!_active && ([event[@"type"] isEqual:@"midiIn"] || [event[@"type"] isEqual:@"lid"] ||
                     ([event[@"type"] isEqual:@"contacts"] && [event[@"contacts"] count]))) return;
    if (![NSJSONSerialization isValidJSONObject:event]) return;
    NSMutableData *line=[[NSJSONSerialization dataWithJSONObject:event options:0 error:NULL] mutableCopy];
    if (!line) return;
    [line appendBytes:"\n" length:1];
    const uint8_t *p=line.bytes;
    NSUInteger left=line.length;
    // A stalled parent must not stop the watchdog or orphan sustained notes.
    while (left) {
        ssize_t n=write(STDOUT_FILENO,p,left);
        if (n<0 && errno==EINTR) continue;
        if (n<=0) {
            _exiting=YES;
            dispatch_async(dispatch_get_main_queue(),^{ [self shutdown]; });
            return;
        }
        p+=n; left-=(NSUInteger)n;
    }
}
// A session tap cannot reliably identify the originating mouse. Guard the
// two standard buttons only. No keyboard, scroll or movement subscription.
// The tap, commands, watchdog and cleanup all run on the helper's main loop.
- (void)reportGuard:(NSString *)reason {
    [self emit:@{@"type":@"clickGuard",@"enabled":@(_clickGuard),@"reason":reason}];
}
- (void)releaseGuard:(NSString *)reason {
    _clickGuard=NO;
    _left=_right=false;
    if (_tap) CGEventTapEnable(_tap,false);
    if (_tapSource) {
        CFRunLoopSourceInvalidate(_tapSource);
        CFRelease(_tapSource); _tapSource=NULL;
    }
    if (_tap) { CFMachPortInvalidate(_tap); CFRelease(_tap); _tap=NULL; }
    _desktop=nil;
    [self reportGuard:reason];
}
- (NSString *)guardFailure {
    if (!_active || _exiting) return @"inactive";
    if (NSProcessInfo.processInfo.systemUptime-_lastBeat>=4.0) return @"timeout";
#ifndef TEST_HARDWARE
    // Electron also checks the specific BrowserWindow. Independently let go
    // on an app switch, even if a background MIDI session keeps sending beats.
    if (!_desktop.active || _desktop.processIdentifier!=getppid()) return @"focus";
#endif
    return nil;
}
- (void)enableGuard {
    if (!_active) { [self releaseGuard:@"inactive"]; return; }
#ifndef TEST_HARDWARE
    _desktop=[NSRunningApplication runningApplicationWithProcessIdentifier:getppid()];
#endif
    NSString *failure=[self guardFailure];
    if (failure) { [self releaseGuard:failure]; return; }
    if (_clickGuard) { [self reportGuard:@"on"]; return; }
#ifndef TEST_HARDWARE
    // This is the only permission request. Starting musical input never asks.
    NSDictionary *options=@{(__bridge NSString *)kAXTrustedCheckOptionPrompt:@YES};
    if (!AXIsProcessTrustedWithOptions((__bridge CFDictionaryRef)options)) {
        [self releaseGuard:@"permission"]; return;
    }
    CGEventMask mask=CGEventMaskBit(kCGEventLeftMouseDown)|CGEventMaskBit(kCGEventLeftMouseUp)|
        CGEventMaskBit(kCGEventRightMouseDown)|CGEventMaskBit(kCGEventRightMouseUp)|
        CGEventMaskBit(kCGEventLeftMouseDragged)|CGEventMaskBit(kCGEventRightMouseDragged);
    _tap=CGEventTapCreate(kCGSessionEventTap,kCGHeadInsertEventTap,kCGEventTapOptionDefault,
                          mask,filterClick,(__bridge void *)self);
    if (_tap) _tapSource=CFMachPortCreateRunLoopSource(kCFAllocatorDefault,_tap,0);
    if (!_tapSource) { [self releaseGuard:@"unavailable"]; return; }
    CFRunLoopAddSource(CFRunLoopGetMain(),_tapSource,kCFRunLoopCommonModes);
    CGEventTapEnable(_tap,true);
    if (!CGEventTapIsEnabled(_tap)) { [self releaseGuard:@"unavailable"]; return; }
#endif
    _clickGuard=YES;
    [self reportGuard:@"on"];
}
- (CGEventRef)filter:(CGEventRef)event type:(CGEventType)type {
    if (!_clickGuard) return event;
    NSString *failure=[self guardFailure];
    if (type==kCGEventTapDisabledByTimeout) failure=@"timeout";
    if (type==kCGEventTapDisabledByUserInput) failure=@"off";
    if (failure) { [self releaseGuard:failure]; return event; }
    TIButtonAction action;
    switch (type) {
        case kCGEventLeftMouseDown: action=TIButtonFilter(&_left,TI_BUTTON_DOWN); break;
        case kCGEventLeftMouseDragged: action=TIButtonFilter(&_left,TI_BUTTON_DRAG); break;
        case kCGEventLeftMouseUp: action=TIButtonFilter(&_left,TI_BUTTON_UP); break;
        case kCGEventRightMouseDown: action=TIButtonFilter(&_right,TI_BUTTON_DOWN); break;
        case kCGEventRightMouseDragged: action=TIButtonFilter(&_right,TI_BUTTON_DRAG); break;
        case kCGEventRightMouseUp: action=TIButtonFilter(&_right,TI_BUTTON_UP); break;
        default: return event;
    }
    if (action==TI_MOVE) CGEventSetType(event,kCGEventMouseMoved);
    return action==TI_SUPPRESS ? NULL : event;
}
- (void)report {
    [self emit:_hardware.devices];
    [_midi publishPorts];
    [self reportGuard:_clickGuard?@"on":@"off"];
    [self emit:@{@"type":@"capture",@"active":@(_active)}];
}
- (void)stop {
    _active=NO;
    if (_clickGuard) [self releaseGuard:@"off"];
    [_midi selectInput:@""];
    [_midi panic];
    [_hardware mute];
    [_hardware stop];
    [self emit:@{@"type":@"inputReset"}];
    [self emit:@{@"type":@"capture",@"active":@NO}];
}
- (BOOL)shutdownComplete { return _shutdownComplete; }
- (void)shutdown {
    if (_shutdownComplete) return;
    [_watchdog invalidate];
    [self stop];
    _exiting=YES;
    _shutdownComplete=YES;
}
- (void)begin {
    __weak SurfaceHost *weak=self;
    StudioEvent events=^(NSDictionary *event){ [weak emit:event]; };
    _hardware=[[StudioHardware alloc] initWithEvents:events];
    _midi=[[StudioMIDI alloc] initWithEvents:events];
    _watchdog=[NSTimer scheduledTimerWithTimeInterval:0.20 repeats:YES block:^(NSTimer *timer){
        SurfaceHost *host=weak;
        if (!host || !host->_active) return;
        if (NSProcessInfo.processInfo.systemUptime-host->_lastBeat>=4.0) {
            if (host->_clickGuard) [host releaseGuard:@"timeout"];
            [host stop];
            [host emit:@{@"type":@"status",@"message":@"Hardware stopped after losing the desktop heartbeat."}];
        } else if (host->_clickGuard) {
            NSString *failure=[host guardFailure];
            if (!failure && host->_tap && !CGEventTapIsEnabled(host->_tap)) failure=@"unavailable";
            if (failure) [host releaseGuard:failure];
        }
    }];
    [self emit:@{@"type":@"ready",@"mixer":@(NSClassFromString(@"TihuluMacStudioHapticMixer") != Nil)}];
    [self report];
}
- (void)command:(NSDictionary *)message {
    if (_exiting || ![message isKindOfClass:NSDictionary.class]) return;
    NSString *type=message[@"type"];
    if (![type isKindOfClass:NSString.class]) return;
    if ([type isEqual:@"heartbeat"]) { _lastBeat=NSProcessInfo.processInfo.systemUptime; return; }
    if ([type isEqual:@"status"]) { [self report]; return; }
    if ([type isEqual:@"stop"]) { [self stop]; return; }
    if ([type isEqual:@"clickGuard"]) {
        id value=message[@"enabled"];
        if (message.count==2 && value==(__bridge id)kCFBooleanTrue) [self enableGuard];
        else [self releaseGuard:@"off"];
        return;
    }
    if ([type isEqual:@"panic"]) {
        if (_clickGuard) [self releaseGuard:@"off"];
        [_hardware mute]; [_midi panic]; return;
    }
    if ([type isEqual:@"start"]) {
        if (!_active) {
            _active=YES;
            _lastBeat=NSProcessInfo.processInfo.systemUptime;
            [_hardware start];
            [_midi selectInput:_preferred ?: @""];
        }
        [self report];
        return;
    }
    NSString *port=message[@"port"];
    BOOL validPort=[port isKindOfClass:NSString.class] && port.length<=64;
    if ([type isEqual:@"midiInput"] && validPort) {
        if (_active && ![_preferred isEqual:port]) {
            [_hardware mute]; [_midi panic];
            [self emit:@{@"type":@"inputReset"}];
        }
        _preferred=[port copy];
        if (_active) [_midi selectInput:port];
        return;
    }
    if ([type isEqual:@"hapticGain"] && [message[@"value"] isKindOfClass:NSNumber.class]) {
        [_hardware setHapticGain:[message[@"value"] doubleValue]]; return;
    }
    if (!_active) return;
    if ([type isEqual:@"rescan"]) {
        if (_clickGuard) [self releaseGuard:@"off"];
        [_hardware mute];
        [_hardware stop];
        [_hardware start];
        [self report];
        return;
    }
    if ([type isEqual:@"midi"] && validPort && [message[@"bytes"] isKindOfClass:NSArray.class])
        [_midi send:message[@"bytes"] to:port];
    else if ([type isEqual:@"hapticTone"]) [_hardware tone:message];
    else if ([type isEqual:@"haptic"] && [@[@"generic",@"alignment",@"levelChange"] containsObject:message[@"pattern"] ?: @""])
        [_hardware pulse:message[@"pattern"]];
}
@end

static void readCommands(SurfaceHost *host) {
    // Cap queued commands and line lengths. Preserve command ordering through EOF.
    dispatch_semaphore_t slots=dispatch_semaphore_create(128);
    char line[16384];
    while (fgets(line,sizeof line,stdin)) {
        @autoreleasepool {
            size_t n=strlen(line);
            if (!n || line[n-1]!='\n') break;
            NSData *data=[NSData dataWithBytes:line length:n];
            id message=[NSJSONSerialization JSONObjectWithData:data options:0 error:NULL];
            if (![message isKindOfClass:NSDictionary.class]) continue;
            dispatch_semaphore_wait(slots,DISPATCH_TIME_FOREVER);
            dispatch_async(dispatch_get_main_queue(),^{
                @autoreleasepool { [host command:message]; }
                dispatch_semaphore_signal(slots);
            });
        }
    }
    dispatch_async(dispatch_get_main_queue(),^{ [host shutdown]; });
}

int main(void) {
    @autoreleasepool {
        signal(SIGPIPE,SIG_IGN);
        int flags=fcntl(STDOUT_FILENO,F_GETFL);
        if (flags<0 || fcntl(STDOUT_FILENO,F_SETFL,flags|O_NONBLOCK)<0) return 1;
        SurfaceHost *host=[SurfaceHost new];
        signal(SIGTERM,SIG_IGN);
        dispatch_source_t termination=dispatch_source_create(DISPATCH_SOURCE_TYPE_SIGNAL,SIGTERM,0,dispatch_get_main_queue());
        dispatch_source_set_event_handler(termination,^{ [host shutdown]; });
        dispatch_resume(termination);
        [host begin];
        dispatch_async(dispatch_get_global_queue(QOS_CLASS_USER_INITIATED,0),^{ readCommands(host); });
        // A stop request can coincide with a run-loop timeout. Keep the
        // completion state across iterations and quit only after panic/stop.
        while (![host shutdownComplete]) {
            @autoreleasepool {
                CFRunLoopRunInMode(kCFRunLoopDefaultMode,0.1,true);
            }
        }
        dispatch_source_cancel(termination);
    }
    return 0;
}
