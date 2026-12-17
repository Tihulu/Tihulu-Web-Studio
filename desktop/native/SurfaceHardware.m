// SPDX-License-Identifier: AGPL-3.0-or-later
// Desktop-only, headless adapter. The touch ABI, selection by opened actuator
// and bounded contact layout follow NoSpeakerMac/HapticTrackpadDriver.swift.
// Reuses the same signed Swift mixer as tools/mac-studio-bridge.
#import "Bridge.h"
#import "SurfaceInput.h"
#import <IOKit/hid/IOHIDManager.h>
#import <IOKit/IOKitLib.h>
#import <dlfcn.h>
extern NSString *SurfaceFrameworks(void);

typedef int (*MTCallback)(void *,const void *,int,double,int);
typedef void (*MTRegister)(void *,MTCallback);
typedef void (*MTStart)(void *,int);
typedef void (*MTStop)(void *);
static __weak StudioHardware *listener;

// Match Swift LidAngleHID and MacBookHingeAngleSource. Apple motion sensors
// can share a product ID. Require the actual hinge usage before reading.
// Feature report layout documented by Sam Gold's LidAngleSensor (Apache 2.0).
static NSSet *lidCandidates(void) {
    IOHIDManagerRef m=IOHIDManagerCreate(kCFAllocatorDefault,0);
    if (!m) return nil;
    NSDictionary *criteria=@{@kIOHIDVendorIDKey:@0x05ac,@kIOHIDProductIDKey:@0x8104,
        @kIOHIDDeviceUsagePageKey:@0x20,@kIOHIDDeviceUsageKey:@0x8a};
    IOHIDManagerSetDeviceMatching(m,(__bridge CFDictionaryRef)criteria);
    NSSet *set=CFBridgingRelease(IOHIDManagerCopyDevices(m));
    CFRelease(m);
    return set;
}

static NSString *lidFailure(IOReturn result) {
    return result==kIOReturnNotPermitted || result==kIOReturnNotPrivileged ? @"permission" : @"readError";
}

static int readLid(IOHIDDeviceRef device, IOReturn *result) {
    uint8_t bytes[8]={0}; CFIndex length=sizeof(bytes);
    *result=IOHIDDeviceGetReport(device,kIOHIDReportTypeFeature,1,bytes,&length);
    return *result==kIOReturnSuccess?TIReadLid(bytes,length):-1;
}

static void externalHID(bool *mouse,bool *pad) {
    IOHIDManagerRef m=IOHIDManagerCreate(kCFAllocatorDefault,0);
    if (!m) return;
    IOHIDManagerSetDeviceMatching(m,(__bridge CFDictionaryRef)@{@kIOHIDVendorIDKey:@0x05ac});
    NSSet *set=CFBridgingRelease(IOHIDManagerCopyDevices(m));
    for (id obj in set) {
        IOHIDDeviceRef hid=(__bridge IOHIDDeviceRef)obj;
        id product=(__bridge id)IOHIDDeviceGetProperty(hid,CFSTR(kIOHIDProductKey));
        if (![product isKindOfClass:[NSString class]]) continue;
        NSString *name=[product lowercaseString];
        if ([name containsString:@"magic mouse"] || [name isEqual:@"apple wireless mouse"]) *mouse=true;
        if ([name containsString:@"magic trackpad"] || [name isEqual:@"apple wireless trackpad"]) *pad=true;
    }
    CFRelease(m);
}

@protocol TihuluRender
- (void)clear;
- (void)update:(NSDictionary *)command;
- (NSDictionary *)frameWithGain:(double)value;
@end
@interface StudioHardware()
- (void)readDevice:(void *)device data:(const void *)data count:(int)count;
- (void)useInventory:(CFArrayRef)devices;
- (void)startReadingLid:(BOOL)readLid;
- (void)tick;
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
    MTStart _start;
    MTStop _stop;
    int (*_motorOpen)(CFTypeRef), (*_motorClose)(CFTypeRef);
    CFTypeRef (*_makeWave)(CFDictionaryRef,int);
    int (*_playWave)(CFTypeRef,CFTypeRef,uint32_t,float,float);
    CFTypeRef _motor;
    id<TihuluRender> _mixer;
    BOOL _rendererFailed;
    double _gain,_lastFrame,_lastLidReceipt;
    NSMutableDictionary *_times;
    CFArrayRef _inventory;
    NSMutableDictionary<NSValue *,NSString *> *_routes;
    NSCountedSet *_identities;
    NSMutableArray *_frames;
    NSTimer *_timer;
    NSUInteger _ticks,_epoch;
    BOOL _active,_haptics,_lidOK,_lidBusy,_inventoryBusy;
    CFTimeInterval _lastPulse;
    IOHIDDeviceRef _lid;
    dispatch_queue_t _lidQueue;
    NSString *_padReason,*_mouseReason,*_lidReason;
    NSInteger _deviceCount;
    NSDictionary *_lastStatus;
}
- (instancetype)initWithEvents:(StudioEvent)events {
    if (!(self=[super init])) return nil;
    _emit=[events copy]; _frames=[NSMutableArray array]; _routes=[NSMutableDictionary dictionary];
    _gain=.35; _times=[NSMutableDictionary dictionary];
    NSString *library=[SurfaceFrameworks() stringByAppendingPathComponent:@"TihuluStudioHaptics.dylib"];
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
    BOOL musical=_motor && _mixer && !_rendererFailed;
    return @{@"type":@"devices",
             @"trackpad":@([values containsObject:@"trackpad"]),@"mouse":@([values containsObject:@"mouse"]),
             @"haptics":@(_haptics),@"musicalHaptics":@(musical),@"lid":@(_lidOK),
             @"trackpadReason":_active?(_padReason ?: @"waiting"):@"idle",
             @"mouseReason":_active?(_mouseReason ?: @"waiting"):@"idle",
             @"lidReason":_active?(_lidReason ?: @"waiting"):@"idle",
             @"deviceCount":@(_active?_deviceCount:0),
             @"actuator":musical?@"ready":_rendererFailed?@"failed":_haptics?@"pulse":@"unavailable"};
}
- (void)publish {
    NSDictionary *status=self.devices;
    if (![status isEqual:_lastStatus]) { _lastStatus=status; _emit(status); }
}
- (void)releaseSurfaces {
    NSDictionary *old;
    @synchronized(self) { old=[_routes copy]; [_routes removeAllObjects]; [_frames removeAllObjects]; }
    for (NSValue *v in old) {
        if (_unregister) _unregister(v.pointerValue,touches);
        if (_stop) _stop(v.pointerValue);
        _emit(@{@"type":@"contacts",@"source":old[v],@"contacts":@[]});
    }
    [self mute];
    if (_motor) { if (_motorClose) _motorClose(_motor); CFRelease(_motor); _motor=NULL; }
    [_times removeAllObjects];
    if (_inventory) CFRelease(_inventory);
    _inventory=NULL; _identities=nil; _haptics=NO; _rendererFailed=NO; _deviceCount=0;
}
- (void)missing:(NSString *)why {
    [self releaseSurfaces];
    _deviceCount=0; _padReason=why; _mouseReason=why;
    [self publish];
}
- (void)refresh {
    if (!_framework) { [self missing:@"framework"]; return; }
    if (!_list || !_register || !_start || (!_stop && !_unregister)) {
        [self missing:@"symbols"]; return;
    }
    // As in the Swift driver, run periodic inventory checks outside the
    // realtime path. Admit at most one read, including across stop/start.
    if (_inventoryBusy) return;
    if (_ticks==0) { [self useInventory:_list()]; return; }
    _inventoryBusy=YES;
    NSUInteger epoch=_epoch;
    dispatch_async(dispatch_get_global_queue(QOS_CLASS_UTILITY,0),^{
        CFArrayRef devices=self->_list();
        dispatch_async(dispatch_get_main_queue(),^{
            self->_inventoryBusy=NO;
            if (self->_epoch==epoch && self->_active) [self useInventory:devices];
            else {
                if (devices) CFRelease(devices);
                if (self->_active) [self refresh];
            }
        });
    });
}
// Consumes the owned create-list result. The array retains private handles.
// Never send Objective-C messages to the handles themselves.
- (void)useInventory:(CFArrayRef)devices {
    if (!devices) { [self missing:@"empty"]; return; }
    CFIndex count=CFArrayGetCount(devices);
    if (count<1 || count>64) {
        CFRelease(devices); [self missing:count==0?@"empty":@"readError"]; return;
    }
    NSCountedSet *ids=[[NSCountedSet alloc] initWithCapacity:(NSUInteger)count];
    TIInput entries[64]={0};
    void *handles[64]={0};
    int n=0;
    for (CFIndex i=0;i<count;i++) {
        void *ptr=(void *)CFArrayGetValueAtIndex(devices,i);
        if (!ptr) continue;
        uint64_t uid=0;
        bool hasID=_deviceID && _deviceID(ptr,&uid)==0;
        int where=_builtIn?(_builtIn(ptr)?TI_INTERNAL:TI_EXTERNAL):TI_UNKNOWN;
        // Failed lookups on unrelated accessories cannot cancel the pad.
        if (!hasID && where!=TI_INTERNAL) continue;
        handles[n]=ptr;
        entries[n++]=(TIInput){where,hasID,uid,false,false};
        [ids addObject:@[@(where),@(hasID),@(uid)]];
    }
    if (!n) { CFRelease(devices); [self missing:_deviceID?@"readError":@"symbols"]; return; }
    BOOL same=_deviceCount==n && [_identities isEqual:ids];
    if (same) for (id identifier in ids) {
        if ([ids countForObject:identifier]!=[_identities countForObject:identifier]) { same=NO; break; }
    }
    if (same) { CFRelease(devices); return; }
    [self releaseSurfaces];
    _deviceCount=n; _identities=ids; _inventory=devices;
    TIValidateIDs(entries,n);

    // Opening the actuator is more reliable than counting built-in devices
    // (Touch Bar Macs can expose more than one). Prefer an internal motor,
    // then try the rest, as in the Swift driver's openLocked().
    int opened=-1;
    for (int pass=0;_actuator && pass<2;pass++) for (int i=0;i<n;i++) {
        if ((entries[i].location==TI_INTERNAL)!=(pass==0) ||
            !entries[i].hasID || entries[i].duplicate) continue;
        CFTypeRef motor=_actuator(entries[i].uid);
        if (!motor) continue;
        entries[i].actuator=true;
        if (opened<0 && _mixer && _motorOpen && _makeWave && _playWave && _motorOpen(motor)==0) {
            opened=i; _motor=motor;
        } else CFRelease(motor);
    }
    bool mouse=false,pad=false;
    externalHID(&mouse,&pad);
    TIRoutes selection=TIRouteInputs(entries,n,opened,mouse,pad);
    NSMutableDictionary *found=[NSMutableDictionary dictionary];
    if (selection.pad>=0) {
        found[[NSValue valueWithPointer:handles[selection.pad]]]=@"trackpad";
        _haptics=entries[selection.pad].actuator;
    }
    if (selection.mouse>=0)
        found[[NSValue valueWithPointer:handles[selection.mouse]]]=@"mouse";
    _padReason=selection.pad>=0?@"waiting":selection.ambiguousPad?@"ambiguous":@"notFound";
    _mouseReason=selection.mouse>=0?@"waiting":selection.ambiguousMouse?@"ambiguous":@"notFound";
    @synchronized(self) { [_routes addEntriesFromDictionary:found]; }
    for (NSValue *v in found) {
        _register(v.pointerValue,touches); _start(v.pointerValue,0);
    }
    [self publish];
}
- (void)readDevice:(void *)device data:(const void *)data count:(int)count {
    const double now=NSProcessInfo.processInfo.systemUptime;
    @synchronized(self) {
        NSString *source=_routes[[NSValue valueWithPointer:device]];
        if (!source) return; // Unknown or retired callback.
        NSMutableArray *contacts=[NSMutableArray array];
        if (count>0 && count<=32 && data) for (int i=0;i<count;i++) {
            TIContact c;
            if (!TIReadContact(data,count,i,&c)) continue;
            NSMutableDictionary *point=[@{@"id":@(c.id),@"x":@(c.x),@"y":@(c.y)} mutableCopy];
            if (c.hasSize) point[@"size"]=@(c.size);
            if (c.hasEllipse) {
                point[@"angle"]=@(c.angle); point[@"major"]=@(c.major); point[@"minor"]=@(c.minor);
            }
            [contacts addObject:point];
        }
        if (_frames.count>=48) {
            [_frames removeAllObjects];
            for (NSString *kind in _routes.allValues) [_frames addObject:@{@"source":kind,@"contacts":@[],@"receipt":@(now)}];
        }
        [_frames addObject:@{@"source":source,@"contacts":contacts,@"receipt":@(now)}];
    }
}
- (void)drainFrames {
    NSArray *batch;
    @synchronized(self) {
        if (!_frames.count) return;
        batch=[_frames copy]; [_frames removeAllObjects];
    }
    double now=NSProcessInfo.processInfo.systemUptime;
    for (NSDictionary *frame in batch) {
        NSString *source=frame[@"source"];
        NSArray *points=now-[frame[@"receipt"] doubleValue]<.35?frame[@"contacts"]:@[];
        if (!points.count && !_times[source]) continue;
        if (points.count) {
            _times[source]=frame[@"receipt"];
            BOOL isPad=[source isEqual:@"trackpad"];
            if (isPad && ![_padReason isEqual:@"ready"]) { _padReason=@"ready"; [self publish]; }
            if (!isPad && ![_mouseReason isEqual:@"ready"]) { _mouseReason=@"ready"; [self publish]; }
        } else [_times removeObjectForKey:source];
        _emit(@{@"type":@"contacts",@"source":source,@"contacts":points});
    }
}
- (void)observePointer:(NSEvent *)event {} // Contacts never require a click.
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
    if (result) { _rendererFailed=YES; [self mute]; [self publish]; }
}

- (void)acceptAngle:(int)degrees receipt:(double)receipt result:(IOReturn)result {
    double now=NSProcessInfo.processInfo.systemUptime;
    if (degrees<0 || now-receipt>=.35) {
        // A single dropped read need not reset the pedal, but stale samples
        // cannot renew a held controller value.
        if (_lidOK && now-_lastLidReceipt<.35) return;
        _lidOK=NO; _lidReason=lidFailure(result); [self publish]; return;
    }
    _lastLidReceipt=receipt;
    if (!_lidOK) { _lidReason=@"ready"; _lidOK=YES; [self publish]; }
    _emit(@{@"type":@"lid",@"degrees":@(degrees),@"timestamp":@(receipt)});
}
- (void)discoverLid {
    NSUInteger epoch=_epoch;
    // Serial discovery and teardown keep the UI/watchdog responsive and
    // ensure a rescan cannot race a pending close on the same device.
    dispatch_async(_lidQueue,^{
        NSString *failure=@"notFound";
        for (id obj in lidCandidates()) {
            IOHIDDeviceRef device=(__bridge IOHIDDeviceRef)obj;
            if (!IOHIDDeviceConformsTo(device,0x20,0x8a)) continue;
            IOReturn rc=IOHIDDeviceOpen(device,kIOHIDOptionsTypeNone);
            if (rc!=kIOReturnSuccess) { failure=lidFailure(rc); continue; }
            double receipt=NSProcessInfo.processInfo.systemUptime;
            int degrees=readLid(device,&rc);
            if (degrees<0 || NSProcessInfo.processInfo.systemUptime-receipt>=.35) {
                failure=lidFailure(rc);
                IOHIDDeviceClose(device,kIOHIDOptionsTypeNone); continue;
            }
            CFRetain(device);
            dispatch_async(dispatch_get_main_queue(),^{
                if (epoch!=self->_epoch) {
                    dispatch_async(self->_lidQueue,^{IOHIDDeviceClose(device,kIOHIDOptionsTypeNone); CFRelease(device);});
                    return;
                }
                self->_lid=device;
                [self acceptAngle:degrees receipt:receipt result:rc];
            });
            return;
        }
        dispatch_async(dispatch_get_main_queue(),^{
            if (epoch!=self->_epoch) return;
            self->_lidReason=failure; [self publish];
        });
    });
}
- (void)pollLid {
    if (!_lid || _lidBusy) return;
    IOHIDDeviceRef device=_lid; CFRetain(device);
    NSUInteger epoch=_epoch; _lidBusy=YES;
    double receipt=NSProcessInfo.processInfo.systemUptime;
    dispatch_async(_lidQueue,^{
        IOReturn rc;
        int degrees=readLid(device,&rc);
        CFRelease(device);
        dispatch_async(dispatch_get_main_queue(),^{
            if (epoch!=self->_epoch) return;
            self->_lidBusy=NO;
            [self acceptAngle:degrees receipt:receipt result:rc];
        });
    });
}
- (void)start { [self startReadingLid:YES]; }
- (void)startSurfacesOnly { [self startReadingLid:NO]; }
- (void)startReadingLid:(BOOL)readLid {
    if (_active) return;
    _active=YES; _epoch++; _ticks=0; _lidBusy=NO; listener=self;
    _padReason=@"waiting"; _mouseReason=@"waiting"; _lidReason=@"waiting";
    [self refresh];
    if (readLid) [self discoverLid]; else _lidReason=@"notFound";
    [self publish];
    __weak StudioHardware *weak=self;
    _timer=[NSTimer timerWithTimeInterval:1.0/120 repeats:YES block:^(NSTimer *timer){ [weak tick]; }];
    [NSRunLoop.mainRunLoop addTimer:_timer forMode:NSRunLoopCommonModes];
}
- (void)tick {
    [self drainFrames];
    double now=NSProcessInfo.processInfo.systemUptime;
    // Retire vanished contacts even if a device disappears without its terminal frame.
    for (NSString *source in _times.allKeys) {
        if (now-[_times[source] doubleValue]>=.35) {
            [_times removeObjectForKey:source];
            _emit(@{@"type":@"contacts",@"source":source,@"contacts":@[]});
        }
    }
    if (_lidOK && now-_lastLidReceipt>=.35) {
        _lidOK=NO; _lidReason=@"readError"; [self publish];
    }
    if (now-_lastFrame>=.015) { _lastFrame=now; [self renderMotor]; }
    if (++_ticks%4==0) [self pollLid];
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
    _lidOK=NO; [self publish];
}
@end
