// SPDX-License-Identifier: AGPL-3.0-or-later
// Pure decoding + routing shared by the Mac bridge and its synthetic tests.
#pragma once
#include <stdbool.h>
#include <stdint.h>
#include <math.h>
#include <string.h>

// Only suppress an up or transform a drag if we already suppressed its down.
// In particular, do not strand a button that was pressed before activation.
typedef enum { TI_BUTTON_DOWN, TI_BUTTON_DRAG, TI_BUTTON_UP } TIButtonPhase;
typedef enum { TI_PASS, TI_SUPPRESS, TI_MOVE } TIButtonAction;
static inline TIButtonAction TIButtonFilter(bool *owned, TIButtonPhase phase) {
    if (phase==TI_BUTTON_DOWN) { *owned=true; return TI_SUPPRESS; }
    if (!*owned) return TI_PASS;
    if (phase==TI_BUTTON_DRAG) return TI_MOVE;
    if (phase==TI_BUTTON_UP) { *owned=false; return TI_SUPPRESS; }
    return TI_PASS;
}

enum { TI_UNKNOWN, TI_INTERNAL, TI_EXTERNAL };
typedef struct {
    int location;
    bool hasID;
    uint64_t uid;
    bool actuator;
    bool duplicate;
} TIInput;

typedef struct {
    int pad, mouse;
    bool ambiguousPad, ambiguousMouse;
} TIRoutes;

// A bad accessory must never erase a known-good built-in surface. Do not
// register two callbacks for one identity or combine two physical mice.
static inline void TIValidateIDs(TIInput *devices, int count) {
    for (int i=0; i<count; ++i) {
        if (!devices[i].hasID) continue;
        for (int j=0; j<i; ++j) {
            if (devices[j].hasID && devices[i].uid==devices[j].uid)
                devices[i].duplicate=devices[j].duplicate=true;
        }
    }
}

static inline TIRoutes TIRouteInputs(const TIInput *devices,int count,int opened,
                                      bool mouseHID,bool padHID) {
    TIRoutes r={-1,-1,false,false};
    int builtin=-1, motor=-1, fallback=-1, nBuiltin=0,nMotor=0,nFallback=0;
    for (int i=0;i<count;++i) {
        if (devices[i].duplicate) {
            if (devices[i].location!=TI_EXTERNAL) r.ambiguousPad=true;
            if (devices[i].location!=TI_INTERNAL) r.ambiguousMouse=true;
            continue;
        }
        if (devices[i].location==TI_INTERNAL) { builtin=i; ++nBuiltin; }
        if (devices[i].actuator) { motor=i; ++nMotor; }
        if (devices[i].location!=TI_INTERNAL) { fallback=i; ++nFallback; }
    }
    // Some private drivers can create an actuator wrapper even when opening
    // it fails. A single HID-confirmed mouse can disambiguate that case.
    int knownMouse=mouseHID && !padHID && nFallback==1 && fallback!=opened ? fallback : -1;
    // As in HapticTrackpadDriver, the opened actuator wins even when
    // IsBuiltIn is unavailable or multiple Apple surfaces are built in.
    if (opened>=0 && opened<count && devices[opened].actuator && !devices[opened].duplicate)
        r.pad=opened;
    else if (nMotor==1 && motor!=knownMouse) r.pad=motor;
    else if (nBuiltin==1) r.pad=builtin;
    else if (!nBuiltin && nFallback==1 && padHID && !mouseHID) r.pad=fallback;
    else if (nMotor>1 || nBuiltin>1) r.ambiguousPad=true;

    int candidate=-1, candidates=0;
    for (int i=0;i<count;++i) {
        if (i==r.pad || devices[i].duplicate || (devices[i].actuator && i!=knownMouse) ||
            devices[i].location==TI_INTERNAL) continue;
        if (!devices[i].hasID && !mouseHID) continue;
        // A positively identified Apple mouse, or the Swift single
        // non-motor external route when HID names aren't visible.
        bool external=devices[i].location==TI_EXTERNAL;
        if (mouseHID || (external && !padHID && r.pad>=0)) {
            candidate=i; ++candidates;
        }
    }
    if (candidates==1) r.mouse=candidate;
    else if (candidates>1) r.ambiguousMouse=true;
    return r;
}

typedef struct {
    int32_t id;
    float x,y,size,angle,major,minor;
    bool hasSize,hasEllipse;
} TIContact;

static inline bool TIReadContact(const void *data,int count,int index,TIContact *p) {
    if (!data || count<1 || count>32 || index<0 || index>=count || !p) return false;
    const uint8_t *record=(const uint8_t *)data + 96*index;
    int32_t state;
    memcpy(&state,record+20,4);
    if (state!=3 && state!=4) return false; // 5 is liftoff
    memcpy(&p->id,record+16,4);
    memcpy(&p->x,record+32,4); memcpy(&p->y,record+36,4);
    if (!isfinite(p->x) || !isfinite(p->y) || p->x<0 || p->x>1 || p->y<0 || p->y>1) return false;
    p->y=1-p->y; // renderer origin at upper left
    memcpy(&p->size,record+48,4);
    p->hasSize=isfinite(p->size) && p->size>=0 && p->size<=1024;
    // Optional axes are hints for the visualizer, never force or calibrated mm.
    memcpy(&p->angle,record+56,4); memcpy(&p->major,record+60,4); memcpy(&p->minor,record+64,4);
    p->hasEllipse=isfinite(p->angle) && fabsf(p->angle)<=6.284f &&
        isfinite(p->major) && isfinite(p->minor) && p->major>=p->minor &&
        p->major<=1024 && p->minor>0;
    return true;
}

static inline int TIReadLid(const uint8_t *bytes,long length) {
    if (!bytes || length<3 || length>8) return -1;
    int degrees=bytes[1]+256*bytes[2];
    return degrees>=5 && degrees<=175 ? degrees : -1;
}
