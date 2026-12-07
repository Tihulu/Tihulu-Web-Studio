// SPDX-License-Identifier: AGPL-3.0-or-later
#import "StudioNavigation.h"
#include <stdio.h>

static BOOL check(NSString *address, BOOL mayUseBridge, BOOL mayOpenExternally) {
    NSURL *url = [NSURL URLWithString:address];
    if (trusted(url) == mayUseBridge && publicStudioLink(url) == mayOpenExternally) return YES;
    fprintf(stderr, "Unexpected navigation policy for %s\n", address.UTF8String);
    return NO;
}

int main(void) {
    @autoreleasepool {
        NSArray<NSString *> *entryPages = @[
            StartPage, [StartPage stringByAppendingString:@"index.html"],
            [StartPage stringByAppendingString:@"?lang=tr#hardware-setup"],
            [StartPage stringByAppendingString:@"mac-studio/"],
            [StartPage stringByAppendingString:@"mac-studio/index.html"]
        ];
        for (NSString *address in entryPages) if (!check(address, YES, NO)) return 1;

        NSArray<NSString *> *linkedPages = @[
            [StartPage stringByAppendingString:@"mac-studio/guide.html?lang=tr"],
            [StartPage stringByAppendingString:@"mac-studio/Tihulu-Mac-Studio-Companion.zip"],
            @"https://tihulu.github.io/Tihulu-Trackpad-M-Mouse-Instrument/",
            @"https://tihulu.github.io/Tihulu-Trackpad-M-Mouse-Instrument/studios/"
        ];
        for (NSString *address in linkedPages) if (!check(address, NO, YES)) return 1;

        NSArray<NSString *> *otherPages = @[
            @"https://tihulu.github.io/", @"https://tihulu.github.io/another-studio/",
            @"https://tihulu.github.io/Tihulu-Trackpad-M-Mouse-Instrument/mac-studio/",
            [StartPage stringByAppendingString:@"mac-studio/other.html"],
            @"http://tihulu.github.io/Tihulu-Web-Studio/",
            @"https://tihulu.github.io:8443/Tihulu-Web-Studio/",
            @"https://example.com/Tihulu-Web-Studio/"
        ];
        for (NSString *address in otherPages) if (!check(address, NO, NO)) return 1;
        if (trusted(nil) || publicStudioLink(nil)) return 1;
        puts("Mac Studio navigation policy verified.");
    }
    return 0;
}
