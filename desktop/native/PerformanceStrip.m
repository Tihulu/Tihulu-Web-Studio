// SPDX-License-Identifier: AGPL-3.0-or-later
#import "PerformanceStrip.h"
#include <math.h>

static BOOL validString(id value) {
    return [value isKindOfClass:NSString.class] && [value length]<=16 &&
           [value rangeOfCharacterFromSet:NSCharacterSet.controlCharacterSet].location==NSNotFound;
}
static BOOL validValue(id value) {
    return [value isKindOfClass:NSNumber.class] && isfinite([value doubleValue]) &&
           [value doubleValue]>=0 && [value doubleValue]<=1;
}
static NSArray *kindsForMode(NSString *mode) {
    if ([mode isEqual:@"play"]) return @[@"keys",@"pitch",@"slider",@"sustain"];
    if ([mode isEqual:@"helper"]) return @[@"pitch",@"slider",@"slider",@"slider",@"sustain"];
    if ([mode isEqual:@"knobs"]) return @[@"pitch",@"knob",@"knob",@"knob",@"knob",@"sustain"];
    return nil;
}
static double weight(NSString *kind) {
    if ([kind isEqual:@"keys"]) return 8;
    if ([kind isEqual:@"pitch"]) return 3;
    if ([kind isEqual:@"sustain"]) return 1.45;
    return 2.35;
}
static NSColor *mint(void) { return [NSColor colorWithSRGBRed:.52 green:.93 blue:.78 alpha:1]; }
static NSColor *amber(void) { return [NSColor colorWithSRGBRed:1 green:.66 blue:.32 alpha:1]; }
static NSColor *gray(CGFloat white) { return [NSColor colorWithWhite:white alpha:1]; }

@implementation TIHPerformanceStrip {
    NSString *_mode;
    NSArray *_slots, *_labels, *_activeKeys;
    BOOL _hold;
    NSMutableDictionary<id<NSCopying>,NSDictionary *> *_fingers;
    NSUInteger _nextOwner;
}
- (instancetype)initWithFrame:(NSRect)frame {
    if ((self=[super initWithFrame:frame])) {
        self.allowedTouchTypes=NSTouchTypeMaskDirect;
        _fingers=[NSMutableDictionary dictionary];
    }
    return self;
}
- (NSSize)intrinsicContentSize {return NSMakeSize(NSViewNoIntrinsicMetric,30);}
- (void)viewDidMoveToWindow {
    [super viewDidMoveToWindow];
    if (!self.window) [self releaseTouches];
    if (_events) _events(@{@"type":@"touchbarPresence",@"available":@(self.window!=nil)});
}
- (void)setCapturing:(BOOL)capturing {
    if (!capturing) [self releaseTouches];
    _capturing=capturing;
}
- (BOOL)applyState:(NSDictionary *)state {
    if (![state isKindOfClass:NSDictionary.class]) return NO;
    NSString *mode=state[@"mode"];
    NSArray *kinds=kindsForMode(mode), *labels=state[@"labels"], *slots=state[@"slots"], *keys=state[@"keys"];
    if (!kinds || ![labels isKindOfClass:NSArray.class] || labels.count!=8 ||
        ![slots isKindOfClass:NSArray.class] || slots.count!=kinds.count ||
        ![keys isKindOfClass:NSArray.class] || keys.count>8 ||
        ![state[@"hold"] isKindOfClass:NSNumber.class]) return NO;
    for (id label in labels) if (!validString(label)) return NO;
    for (id key in keys) if (![key isKindOfClass:NSNumber.class] || [key integerValue]<0 ||
        [key integerValue]>7 || [key integerValue]!=[key doubleValue]) return NO;
    for (NSUInteger i=0;i<slots.count;i++) {
        NSDictionary *slot=slots[i];
        if (![slot isKindOfClass:NSDictionary.class] || ![slot[@"kind"] isEqual:kinds[i]] ||
            !validString(slot[@"label"]) || !validValue(slot[@"value"]) ||
            ![slot[@"spring"] isKindOfClass:NSNumber.class]) return NO;
    }
    // Cancel old owners before replacing the layout, including when two
    // layouts happen to start with the same kind of controller.
    BOOL changed=![_mode isEqual:mode];
    BOOL hold=[state[@"hold"] boolValue];
    if (changed) [self releaseTouches];
    if (!changed && _hold==hold && [_activeKeys isEqual:keys] &&
        [_labels isEqual:labels] && [_slots isEqual:slots]) return YES;
    _mode=[mode copy]; _slots=[slots copy]; _labels=[labels copy]; _activeKeys=[keys copy]; _hold=hold;
    [self setNeedsDisplay:YES]; return YES;
}
- (NSRect)boxForSlot:(NSUInteger)slot {
    if (slot>=_slots.count) return NSZeroRect;
    CGFloat total=0,start=0;
    for (NSUInteger i=0;i<_slots.count;i++) {
        CGFloat part=weight(_slots[i][@"kind"]);
        if (i<slot) start+=part;
        total+=part;
    }
    NSRect bounds=self.bounds;
    CGFloat scale=NSWidth(bounds)/total;
    return NSMakeRect(NSMinX(bounds)+scale*start,NSMinY(bounds),scale*weight(_slots[slot][@"kind"]),NSHeight(bounds));
}
- (void)cancelIdentity:(id<NSCopying>)identity {
    NSMutableDictionary *last=[_fingers[identity] mutableCopy];
    if (!last) return;
    [_fingers removeObjectForKey:identity];
    last[@"down"]=@NO; last[@"cancelled"]=@YES;
    if (_events) _events([last copy]);
    [self setNeedsDisplay:YES];
}
- (void)releaseTouches {
    for (id<NSCopying> key in _fingers.allKeys) [self cancelIdentity:key];
}
- (void)contact:(id<NSCopying>)identity at:(NSPoint)p phase:(NSTouchPhase)phase {
    if (!_capturing || !_slots.count || !identity) return;
    if (phase==NSTouchPhaseCancelled || !isfinite(p.x) || !isfinite(p.y) ||
        NSWidth(self.bounds)<1 || NSHeight(self.bounds)<1) {
        [self cancelIdentity:identity]; return;
    }
    NSDictionary *last=_fingers[identity];
    NSUInteger i=[last[@"index"] unsignedIntegerValue];
    NSString *token=last[@"owner"];
    if (phase==NSTouchPhaseBegan) {
        if (last) [self cancelIdentity:identity];
        if (_fingers.count>=32) return;
        i=0;
        while (i+1<_slots.count && p.x>=NSMaxX([self boxForSlot:i])) ++i;
        token=[NSString stringWithFormat:@"bar-%lu",(unsigned long)++_nextOwner];
    } else if (!last) return;
    // The first touched slot owns the finger until lift. A wide horizontal
    // movement can reach the exact endpoint without entering the next CC.
    NSRect box=[self boxForSlot:i];
    CGFloat x=(p.x-NSMinX(box))/NSWidth(box), y=1-(p.y-NSMinY(box))/NSHeight(box);
    BOOL down=(phase!=NSTouchPhaseEnded);
    NSDictionary *event=@{@"type":@"touchbar",@"mode":_mode,@"index":@(i),@"owner":token,
                          @"inside":@(x>=0 && x<=1 && y>=0 && y<=1),@"width":@(NSWidth(box)),
                          @"value":@(MAX(0,MIN(1,x))),@"y":@(MAX(0,MIN(1,y))),
                          @"down":@(down),@"cancelled":@NO};
    if (down) _fingers[identity]=event; else [_fingers removeObjectForKey:identity];
    if (_events) _events(event);
    [self setNeedsDisplay:YES];
}
- (void)touchEvent:(NSEvent *)event phase:(NSTouchPhase)phase {
    if (!_capturing) return;
    NSSet<NSTouch *> *touches=[event touchesMatchingPhase:phase inView:self];
    if (phase==NSTouchPhaseEnded && !touches.count) {
        // A view may get an end with no identity as its device disappears.
        [self releaseTouches]; return;
    }
    for (NSTouch *contact in touches) [self contact:contact.identity at:[contact locationInView:self] phase:phase];
}
- (void)touchesBeganWithEvent:(NSEvent *)e { [self touchEvent:e phase:NSTouchPhaseBegan]; }
- (void)touchesMovedWithEvent:(NSEvent *)e { [self touchEvent:e phase:NSTouchPhaseMoved]; }
- (void)touchesEndedWithEvent:(NSEvent *)e { [self touchEvent:e phase:NSTouchPhaseEnded]; }
- (void)touchesCancelledWithEvent:(NSEvent *)e { [self releaseTouches]; }

static void fillBox(NSRect box,NSColor *color) {
    [color setFill];
    [[NSBezierPath bezierPathWithRoundedRect:box xRadius:4 yRadius:4] fill];
}
static void text(NSString *s,NSRect box,NSColor *color,CGFloat size) {
    if (NSWidth(box)<3 || NSHeight(box)<3) return;
    NSMutableParagraphStyle *paragraph=[NSMutableParagraphStyle new];
    paragraph.alignment=NSTextAlignmentCenter; paragraph.lineBreakMode=NSLineBreakByTruncatingTail;
    NSDictionary *attrs=@{NSFontAttributeName:[NSFont systemFontOfSize:size weight:NSFontWeightSemibold],
                          NSForegroundColorAttributeName:color,NSParagraphStyleAttributeName:paragraph};
    CGFloat height=ceil([s sizeWithAttributes:attrs].height);
    [s drawInRect:NSMakeRect(NSMinX(box),NSMidY(box)-height/2,NSWidth(box),height) withAttributes:attrs];
}
static void drawKnob(NSRect box,NSString *name,double value,BOOL spring,BOOL held) {
    NSColor *accent=held?amber():mint();
    NSPoint ctr=NSMakePoint(NSMinX(box)+14,NSMidY(box));
    double angle=225-270*value;
    NSBezierPath *arc=[NSBezierPath bezierPath];
    arc.lineWidth=2.5;
    [arc appendBezierPathWithArcWithCenter:ctr radius:9 startAngle:225 endAngle:-45 clockwise:YES];
    [gray(.34) setStroke]; [arc stroke];
    if (value>0) {
        [arc removeAllPoints];
        [arc appendBezierPathWithArcWithCenter:ctr radius:9 startAngle:225 endAngle:angle clockwise:YES];
        [accent setStroke]; [arc stroke];
    }
    double rad=angle*M_PI/180;
    NSBezierPath *hand=[NSBezierPath bezierPath];
    [hand moveToPoint:ctr];
    [hand lineToPoint:NSMakePoint(ctr.x+7*cos(rad),ctr.y+7*sin(rad))];
    hand.lineWidth=2; [NSColor.whiteColor setStroke]; [hand stroke];
    NSRect region=NSMakeRect(NSMinX(box)+26,NSMidY(box),NSWidth(box)-28,13);
    text(name,region,NSColor.whiteColor,10);
    text([NSString stringWithFormat:@"%@%ld",spring?@"↶ ":@"",(long)lround(value*127)],
         NSOffsetRect(region,0,-13),accent,10);
}
static void drawSlider(NSRect box,NSString *name,double value,BOOL spring,BOOL pitch,BOOL held) {
    NSColor *accent=held?amber():mint();
    NSRect title=NSMakeRect(NSMinX(box)+2,NSMidY(box)-5,NSWidth(box)-4,15);
    NSString *label=spring?[@"↶ " stringByAppendingString:name]:name;
    text(label,title,NSColor.whiteColor,10);
    CGFloat left=NSMinX(box)+5, y=NSMinY(box)+5, width=NSWidth(box)-10;
    CGFloat pos=left+width*value, origin=pitch?NSMidX(box):left;
    [gray(.32) setFill]; NSRectFill(NSMakeRect(left,y-1,width,2));
    if (pitch) { [gray(.9) setFill]; NSRectFill(NSMakeRect(origin-.5,y-4,1,8)); }
    [accent setFill]; NSRectFill(NSMakeRect(MIN(origin,pos),y-1,MAX(1,fabs(origin-pos)),2));
    [[NSBezierPath bezierPathWithOvalInRect:NSMakeRect(pos-3,y-3,6,6)] fill];
}
- (void)drawRect:(NSRect)rect {
    [NSColor.blackColor setFill]; NSRectFill(rect);
    for (NSUInteger i=0;i<_slots.count;i++) {
        NSDictionary *slot=_slots[i]; NSString *kind=slot[@"kind"];
        NSRect frame=[self boxForSlot:i], box=NSInsetRect(frame,1,1);
        if (NSWidth(box)<6 || NSHeight(box)<8) continue;
        BOOL held=NO;
        for (NSDictionary *finger in _fingers.allValues)
            if ([finger[@"index"] unsignedIntegerValue]==i) { held=YES; break; }
        if ([kind isEqual:@"keys"]) {
            CGFloat width=NSWidth(frame)/8;
            for (NSUInteger j=0;j<8;j++) {
                NSRect key=NSInsetRect(NSMakeRect(NSMinX(frame)+width*j,NSMinY(frame),width,NSHeight(frame)),.8,1);
                fillBox(key,[_activeKeys containsObject:@(j)]?mint():gray(.96));
                text(_labels[j],key,gray(.08),10);
            }
            continue;
        }
        if ([kind isEqual:@"sustain"]) {
            fillBox(box,_hold?mint():held?amber():gray(.16));
            text(slot[@"label"],box,(_hold || held)?gray(.08):NSColor.whiteColor,10);
            continue;
        }
        fillBox(box,held?gray(.22):gray(.13));
        BOOL spring=[slot[@"spring"] boolValue]; double value=[slot[@"value"] doubleValue];
        if ([kind isEqual:@"knob"] && NSWidth(box)>44) drawKnob(box,slot[@"label"],value,spring,held);
        else drawSlider(box,slot[@"label"],value,spring,[kind isEqual:@"pitch"],held);
    }
}
@end
