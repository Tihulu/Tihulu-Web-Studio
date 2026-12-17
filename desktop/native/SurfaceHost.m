// SPDX-License-Identifier: AGPL-3.0-or-later
// One private stdio session. No window, pointer interception, or network listener.
#import "Bridge.h"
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
@end

@implementation SurfaceHost {
    StudioHardware *_hardware;
    StudioMIDI *_midi;
    NSString *_preferred;
    BOOL _active, _exiting, _shutdownComplete;
    NSTimeInterval _lastBeat;
    NSTimer *_watchdog;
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
- (void)report {
    [self emit:_hardware.devices];
    [_midi publishPorts];
    [self emit:@{@"type":@"capture",@"active":@(_active)}];
}
- (void)stop {
    _active=NO;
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
        if (host && host->_active && NSProcessInfo.processInfo.systemUptime-host->_lastBeat>=4.0) {
            [host stop];
            [host emit:@{@"type":@"status",@"message":@"Hardware stopped after losing the desktop heartbeat."}];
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
    if ([type isEqual:@"panic"]) { [_hardware mute]; [_midi panic]; return; }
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
