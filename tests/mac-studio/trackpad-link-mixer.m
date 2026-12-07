// SPDX-License-Identifier: AGPL-3.0-or-later
#import <Foundation/Foundation.h>
#import <dlfcn.h>
#import <math.h>
#import <stdio.h>

@protocol TrackpadMixer
- (void)update:(NSDictionary *)command;
- (NSDictionary *)frameWithGain:(double)gain;
- (void)clear;
@end

int main(int argc, const char *argv[]) {
    @autoreleasepool {
        if (argc != 2 || !dlopen(argv[1], RTLD_NOW | RTLD_LOCAL)) return 1;
        id<TrackpadMixer> mixer = [NSClassFromString(@"TihuluMacStudioHapticMixer") new];
        [mixer update:@{@"owner": @"test", @"kind": @"note", @"notes": @[@69], @"velocity": @100}];
        NSDictionary *frame = [mixer frameWithGain:0.4];
        NSArray *tones = frame[@"shape"][@"Tones"];
        if (tones.count != 1 || fabs([tones[0][@"FrequencykHz"] doubleValue] - .440) > .0001) return 2;
        if ([frame[@"level"] doubleValue] <= 0 || [frame[@"level"] doubleValue] > .401) return 3;
        [mixer update:@{@"owner": @"test", @"kind": @"note", @"notes": @[]}];
        if ([mixer frameWithGain:0.4] != nil) return 4;
        [mixer update:@{@"owner": @"test", @"kind": @"drum", @"notes": @[@36], @"velocity": @100}];
        if ([mixer frameWithGain:0.4] == nil) return 5;
        [mixer clear];
        if ([mixer frameWithGain:0.4] != nil) return 6;
        puts("Distributed haptic library rendered A4 and kick, then cleared both.");
    }
    return 0;
}
