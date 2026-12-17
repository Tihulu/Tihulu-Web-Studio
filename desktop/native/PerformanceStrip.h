// SPDX-License-Identifier: AGPL-3.0-or-later
#import <AppKit/AppKit.h>

// Electron's AppKit view lives on the main thread. All playing state stays
// in the renderer. Updating a position must never replace the active view.
@interface TIHPerformanceStrip : NSView
@property(nonatomic,copy) void (^events)(NSDictionary *);
@property(nonatomic) BOOL capturing;
- (BOOL)applyState:(NSDictionary *)state;
- (void)releaseTouches;
@end
