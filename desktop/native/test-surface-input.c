// SPDX-License-Identifier: AGPL-3.0-or-later
#include "SurfaceInput.h"
#include <assert.h>
#include <stdio.h>

static void checkInventory(void) {
    // A Touch Bar, a built-in trackpad, a Magic Mouse and a non-addressable accessory.
    TIInput combo[]={{TI_INTERNAL,true,90,false,false},
                     {TI_INTERNAL,true,10,true,false},
                     {TI_EXTERNAL,true,20,false,false},
                     {TI_EXTERNAL,false,0,false,false}};
    TIValidateIDs(combo,4);
    TIRoutes r=TIRouteInputs(combo,4,1,false,false);
    assert(r.pad==1 && r.mouse==2);
    // Absent MTDeviceIsBuiltIn. Actuator and positive mouse HID evidence survive.
    TIInput unknown[]={{TI_UNKNOWN,true,20,false,false},
                       {TI_UNKNOWN,true,10,true,false}};
    r=TIRouteInputs(unknown,2,1,true,false);
    assert(r.pad==1 && r.mouse==0);
    // No open motor but physical input should still work.
    r=TIRouteInputs(unknown,2,-1,true,false);
    assert(r.pad==1 && r.mouse==0);
    TIInput pad={TI_INTERNAL,false,0,false,false};
    r=TIRouteInputs(&pad,1,-1,false,false);
    assert(r.pad==0 && r.mouse<0);
    TIInput external[]={{TI_EXTERNAL,true,21,false,false},
                        {TI_EXTERNAL,true,22,false,false},
                        {TI_INTERNAL,true,10,true,false}};
    r=TIRouteInputs(external,3,2,true,false);
    assert(r.pad==2 && r.mouse<0 && r.ambiguousMouse);
    external[1].uid=21;
    TIValidateIDs(external,3);
    r=TIRouteInputs(external,3,2,true,false);
    assert(r.pad==2 && r.mouse<0 && r.ambiguousMouse);
    TIInput single={TI_EXTERNAL,true,22,false,false};
    r=TIRouteInputs(&single,1,-1,false,true);
    assert(r.pad==0 && r.mouse<0);
    r=TIRouteInputs(&single,1,-1,true,false);
    assert(r.pad<0 && r.mouse==0);
    single.actuator=true;
    r=TIRouteInputs(&single,1,-1,true,false);
    assert(r.pad<0 && r.mouse==0);
    r=TIRouteInputs(NULL,0,-1,false,false);
    assert(r.pad<0 && r.mouse<0);
}
static void sample(uint8_t *p,int32_t id,int32_t state,float x,float y,float size) {
    float axes[3]={0.375f,2.25f,1.5f};
    memcpy(p+16,&id,4); memcpy(p+20,&state,4);
    memcpy(p+32,&x,4); memcpy(p+36,&y,4); memcpy(p+48,&size,4);
    memcpy(p+56,axes,sizeof axes);
}
static void checkFingers(void) {
    uint8_t data[3*96]={0};
    sample(data,20,3,.25f,.75f,.40f);
    sample(data+96,4,4,.70f,.25f,.85f);
    sample(data+192,1,5,.1f,.25f,.1f);
    TIContact p;
    assert(TIReadContact(data,3,0,&p) && p.id==20 && p.x==.25f && p.y==.25f);
    assert(p.hasSize && p.size==.40f && p.hasEllipse && p.major==2.25f && p.minor==1.5f);
    assert(TIReadContact(data,3,1,&p) && p.id==4 && p.size==.85f && p.y==.75f);
    assert(!TIReadContact(data,3,2,&p)); // liftoff
    assert(!TIReadContact(data,3,3,&p));
    assert(!TIReadContact(NULL,1,0,&p));
    assert(!TIReadContact(data,33,0,&p));
    sample(data,3,4,NAN,.5f,.20f);
    assert(!TIReadContact(data,1,0,&p));
    sample(data,3,3,.1f,.1f,NAN);
    assert(TIReadContact(data,1,0,&p) && !p.hasSize);
}
static void checkClickGuard(void) {
    bool left=false,right=false;
    assert(TIButtonFilter(&left,TI_BUTTON_DRAG)==TI_PASS);
    assert(TIButtonFilter(&left,TI_BUTTON_UP)==TI_PASS);
    assert(TIButtonFilter(&left,TI_BUTTON_DOWN)==TI_SUPPRESS);
    assert(TIButtonFilter(&right,TI_BUTTON_UP)==TI_PASS);
    assert(TIButtonFilter(&right,TI_BUTTON_DOWN)==TI_SUPPRESS);
    assert(TIButtonFilter(&left,TI_BUTTON_DRAG)==TI_MOVE);
    assert(TIButtonFilter(&left,TI_BUTTON_UP)==TI_SUPPRESS);
    assert(TIButtonFilter(&left,TI_BUTTON_UP)==TI_PASS);
    assert(TIButtonFilter(&right,TI_BUTTON_DRAG)==TI_MOVE);
    assert(TIButtonFilter(&right,TI_BUTTON_UP)==TI_SUPPRESS);
    assert(!left && !right);
}
int main(void) {
    checkClickGuard();
    checkInventory();
    checkFingers();
    const uint8_t report[]={1,124,0};
    assert(TIReadLid(report,3)==124 && TIReadLid(report,2)==-1);
    assert(TIReadLid((uint8_t[]){1,255,255},3)==-1);
    puts("Click filtering, actuator-first inventory, duplicate isolation, two-finger coordinates, area, liftoff and hinge decoding passed.");
    return 0;
}
