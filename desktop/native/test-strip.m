// SPDX-License-Identifier: AGPL-3.0-or-later
// Only linked into the temporary build test. No real touches or MIDI.
#import "PerformanceStrip.h"
#include <assert.h>
#include <math.h>
#include <stdio.h>

@interface TIHPerformanceStrip (Probe)
- (NSRect)boxForSlot:(NSUInteger)slot;
- (void)contact:(id<NSCopying>)identity at:(NSPoint)p phase:(NSTouchPhase)phase;
@end

static NSDictionary *frame(NSString *mode, double value) {
    NSArray *kinds=[mode isEqual:@"play"]?@[@"keys",@"pitch",@"slider",@"sustain"]:
        [mode isEqual:@"helper"]?@[@"pitch",@"slider",@"slider",@"slider",@"sustain"]:
        @[@"pitch",@"knob",@"knob",@"knob",@"knob",@"sustain"];
    NSMutableArray *slots=[NSMutableArray array];
    for (NSString *kind in kinds) {
        [slots addObject:@{@"kind":kind,@"label":kind,@"value":@(value),@"spring":@([kind isEqual:@"pitch"])}];
    }
    return @{@"mode":mode,@"labels":@[@"C",@"D",@"E",@"F",@"G",@"A",@"B",@"C"],
             @"keys":@[@0],@"hold":@NO,@"slots":slots};
}
static NSPoint center(TIHPerformanceStrip *strip,NSUInteger i) {
    NSRect rect=[strip boxForSlot:i];
    return NSMakePoint(NSMidX(rect),NSMidY(rect));
}
int main(void) {
    @autoreleasepool {
        [NSApplication sharedApplication];
        TIHPerformanceStrip *strip=[[TIHPerformanceStrip alloc] initWithFrame:NSMakeRect(0,0,580,30)];
        NSMutableArray<NSDictionary *> *events=[NSMutableArray array];
        strip.events=^(NSDictionary *event) { [events addObject:event]; };
        assert([strip applyState:frame(@"play",.5)]);
        [strip contact:@1 at:center(strip,1) phase:NSTouchPhaseBegan];
        assert(!events.count);
        strip.capturing=YES;
        [strip contact:@1 at:center(strip,1) phase:NSTouchPhaseBegan];
        [strip contact:@2 at:center(strip,0) phase:NSTouchPhaseBegan];
        assert(events.count==2 && [events[0][@"index"] intValue]==1 && [events[1][@"index"] intValue]==0);
        assert(fabs([events[0][@"value"] doubleValue]-.5)<1e-8);
        assert(![events[0][@"owner"] isEqual:events[1][@"owner"]]);
        assert([strip applyState:frame(@"play",.81)]);
        assert(events.count==2);
        [strip contact:@1 at:center(strip,3) phase:NSTouchPhaseMoved];
        assert([events.lastObject[@"owner"] isEqual:events[0][@"owner"]]);
        assert([events.lastObject[@"index"] intValue]==1 && [events.lastObject[@"value"] doubleValue]==1);
        [strip contact:@1 at:center(strip,3) phase:NSTouchPhaseEnded];
        assert(![events.lastObject[@"down"] boolValue] && ![events.lastObject[@"cancelled"] boolValue]);
        assert([strip applyState:frame(@"helper",.5)]);
        assert(events.count==5 && [events.lastObject[@"mode"] isEqual:@"play"]);
        assert([events.lastObject[@"cancelled"] boolValue] && ![events.lastObject[@"down"] boolValue]);
        [strip contact:@2 at:center(strip,2) phase:NSTouchPhaseMoved];
        assert(events.count==5);
        [strip contact:@3 at:center(strip,0) phase:NSTouchPhaseBegan];
        assert([events.lastObject[@"mode"] isEqual:@"helper"]);
        assert(![strip applyState:frame(@"knobs",NAN)]);
        assert(events.count==6);
        [strip contact:@3 at:NSMakePoint(NAN,NAN) phase:NSTouchPhaseEnded];
        assert([events.lastObject[@"cancelled"] boolValue] && ![events.lastObject[@"down"] boolValue]);
        assert([strip applyState:frame(@"knobs",.5)]);
        for (int i=0;i<6;i++) {
            [strip contact:@(10+i) at:center(strip,i) phase:NSTouchPhaseBegan];
            assert([events.lastObject[@"index"] intValue]==i);
            assert([events.lastObject[@"mode"] isEqual:@"knobs"]);
        }
        NSUInteger before=events.count;
        strip.capturing=NO;
        [strip releaseTouches];
        assert(events.count==before+6);
        for (NSUInteger i=before;i<events.count;i++) {
            assert([events[i][@"cancelled"] boolValue] && ![events[i][@"down"] boolValue]);
        }
        puts("Touch Bar play, helper, knobs, independent owners, stable pitch sweeps, liftoff and cancellations passed.");
    }
    return 0;
}
