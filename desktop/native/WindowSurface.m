// SPDX-License-Identifier: AGPL-3.0-or-later
// Main-process only. No global input monitor. Events stay on AppKit's main thread.
#import <node_api.h>
#import "Bridge.h"
#include <string.h>
#include <math.h>

static __weak NSWindow *owner;
static StudioStrip *strip;
static NSTouchBar *installed;
static NSMutableArray *pending;
static id monitor;
static NSMutableDictionary<id<NSCopying>,NSNumber *> *ids;
static NSMapTable<NSView *,NSArray *> *savedViews;
static NSUInteger nextID;

static void publish(NSDictionary *event) {
    if (pending.count >= 256) {
        [pending removeAllObjects];
        [pending addObject:@{@"type":@"windowReset"}];
    }
    [pending addObject:event];
}
static void allowTouches(NSView *view) {
    if (!view) return;
    if (![savedViews objectForKey:view]) {
        [savedViews setObject:@[@(view.allowedTouchTypes),@(view.wantsRestingTouches)] forKey:view];
        view.allowedTouchTypes |= NSTouchTypeMaskIndirect;
        view.wantsRestingTouches=YES;
    }
    for (NSView *child in view.subviews) allowTouches(child);
}
static void windowTrackpad(BOOL on) {
    if (!on && monitor) {
        [NSEvent removeMonitor:monitor]; monitor=nil;
        for (NSView *view in savedViews.keyEnumerator) {
            NSArray *old=[savedViews objectForKey:view];
            view.allowedTouchTypes=[old[0] unsignedIntegerValue];
            view.wantsRestingTouches=[old[1] boolValue];
        }
        savedViews=nil; ids=nil;
        publish(@{@"type":@"windowContacts",@"contacts":@[]});
    }
    if (!on || monitor || !owner) return;
    ids=[NSMutableDictionary dictionary];
    savedViews=[NSMapTable weakToStrongObjectsMapTable];
    allowTouches(owner.contentView);
    NSEventMask types=NSEventMaskGesture|NSEventMaskBeginGesture|NSEventMaskEndGesture|
        NSEventMaskMagnify|NSEventMaskSwipe|NSEventMaskRotate;
    monitor=[NSEvent addLocalMonitorForEventsMatchingMask:types handler:^NSEvent *(NSEvent *event){
        NSWindow *window=owner;
        if (!window || !window.keyWindow || (event.window && event.window!=window)) return event;
        NSSet *now=[event touchesMatchingPhase:NSTouchPhaseTouching inView:nil];
        NSMutableDictionary *live=[NSMutableDictionary dictionary];
        NSMutableArray *points=[NSMutableArray array];
        for (NSTouch *touch in now) {
            if (touch.type!=NSTouchTypeIndirect || points.count>=32) continue;
            NSPoint p=touch.normalizedPosition;
            if (!isfinite(p.x)||!isfinite(p.y)||p.x<0||p.x>1||p.y<0||p.y>1) continue;
            NSNumber *tag=ids[touch.identity] ?: @(++nextID);
            live[touch.identity]=tag;
            [points addObject:@{@"id":tag,@"x":@(p.x),@"y":@(1-p.y)}];
        }
        if (points.count || ids.count) publish(@{@"type":@"windowContacts",@"contacts":points});
        ids=live;
        return event;
    }];
}
static void detachAll(void) {
    windowTrackpad(NO);
    strip.capturing=NO;
    [strip releaseTouches];
    strip.events=nil;
    if (installed && owner.touchBar==installed) owner.touchBar=nil;
    pending=nil; strip=nil; installed=nil; owner=nil;
}
static napi_value boolean(napi_env env, BOOL yes) {
    napi_value value; napi_get_boolean(env,yes,&value); return value;
}
static napi_value bindWindow(napi_env env,napi_callback_info info) {
    napi_value arg; size_t argc=1,length=0; void *bytes=NULL;
    if (!NSThread.isMainThread || napi_get_cb_info(env,info,&argc,&arg,NULL,NULL)!=napi_ok ||
        argc!=1 || napi_get_buffer_info(env,arg,&bytes,&length)!=napi_ok || length!=sizeof(void *))
        return boolean(env,NO);
    void *ptr=NULL; memcpy(&ptr,bytes,sizeof ptr);
    NSView *view=(__bridge NSView *)ptr;
    if (![view isKindOfClass:NSView.class] || !view.window) return boolean(env,NO);
    detachAll(); owner=view.window; pending=[NSMutableArray array];
    strip=[[StudioStrip alloc] initWithFrame:NSMakeRect(0,0,580,30)];
    strip.events=^(NSDictionary *e){publish(e);};
    strip.items=@[@{@"kind":@"keys",@"weight":@8,@"label":@"Keys",
        @"labels":@[@"1",@"2",@"3",@"4",@"5",@"6",@"7",@"8"],
        @"black":@[@NO,@NO,@NO,@NO,@NO,@NO,@NO,@NO]},
        @{@"kind":@"expression",@"weight":@2,@"label":@"CC11"},
        @{@"kind":@"sustain",@"weight":@1.5,@"label":@"Hold"}];
    NSString *key=@"org.tihulu.desktop.play";
    NSCustomTouchBarItem *item=[[NSCustomTouchBarItem alloc] initWithIdentifier:key];
    item.view=strip;
    installed=[NSTouchBar new];
    installed.templateItems=[NSSet setWithObject:item];
    installed.defaultItemIdentifiers=@[key];
    installed.principalItemIdentifier=key;
    owner.touchBar=installed;
    return boolean(env,YES);
}
static napi_value mode(napi_env env,napi_callback_info info) {
    napi_value args[2]; size_t n=2; bool live=false,indirect=false;
    napi_get_cb_info(env,info,&n,args,NULL,NULL);
    if (n!=2 || napi_get_value_bool(env,args[0],&live)!=napi_ok ||
        napi_get_value_bool(env,args[1],&indirect)!=napi_ok) return boolean(env,NO);
    if (!live) [strip releaseTouches];
    strip.capturing=live;
    windowTrackpad(live && indirect);
    return boolean(env,YES);
}
static napi_value state(napi_env env,napi_callback_info info) {
    napi_value arg; size_t n=1,length=0; char buf[2048];
    napi_get_cb_info(env,info,&n,&arg,NULL,NULL);
    if (n!=1 || napi_get_value_string_utf8(env,arg,buf,sizeof buf,&length)!=napi_ok) return boolean(env,NO);
    id update=[NSJSONSerialization JSONObjectWithData:[NSData dataWithBytes:buf length:length] options:0 error:NULL];
    if (![update isKindOfClass:NSDictionary.class]) return boolean(env,NO);
    [strip applyState:update];
    NSArray *labels=update[@"labels"];
    if ([labels isKindOfClass:NSArray.class] && labels.count==8 &&
        ![strip.items[0][@"labels"] isEqual:labels]) {
        NSMutableArray *items=[strip.items mutableCopy];
        NSMutableDictionary *keys=[items[0] mutableCopy];
        keys[@"labels"]=labels; items[0]=keys; strip.items=items;
    }
    return boolean(env,YES);
}
static napi_value drain(napi_env env,napi_callback_info info) {
    napi_value result;
    if (pending.count) {
        NSData *data=[NSJSONSerialization dataWithJSONObject:pending options:0 error:NULL];
        [pending removeAllObjects];
        if (data) { napi_create_string_utf8(env,data.bytes,data.length,&result); return result; }
    }
    napi_get_null(env,&result); return result;
}
static napi_value detach(napi_env env,napi_callback_info info) {detachAll();return boolean(env,YES);}
static napi_value setup(napi_env env,napi_value exports) {
    napi_property_descriptor props[]={
        {"bind",NULL,bindWindow,NULL,NULL,NULL,napi_default,NULL},
        {"mode",NULL,mode,NULL,NULL,NULL,napi_default,NULL},
        {"state",NULL,state,NULL,NULL,NULL,napi_default,NULL},
        {"drain",NULL,drain,NULL,NULL,NULL,napi_default,NULL},
        {"detach",NULL,detach,NULL,NULL,NULL,napi_default,NULL}};
    napi_define_properties(env,exports,sizeof props/sizeof props[0],props);
    return exports;
}
NAPI_MODULE(WindowSurface, setup)
