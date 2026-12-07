// SPDX-License-Identifier: AGPL-3.0-or-later
#import <Foundation/Foundation.h>

static NSString *const StartPage = @"https://tihulu.github.io/Tihulu-Web-Studio/";

// Project sites share a GitHub Pages hostname. Only designated entry pages
// can receive the hardware bridge, even after a link or redirect.
static NSString *studioPath(NSURL *url) {
    if (!url) return nil;
    NSURLComponents *parts = [NSURLComponents componentsWithURL:url resolvingAgainstBaseURL:YES];
    if (![parts.scheme.lowercaseString isEqual:@"https"] ||
        ![parts.host.lowercaseString isEqual:@"tihulu.github.io"] ||
        (parts.port && parts.port.integerValue != 443) || parts.user || parts.password) return nil;
    return parts.percentEncodedPath;
}

static BOOL trusted(NSURL *url) {
    NSString *path = studioPath(url);
    return path && [@[@"/Tihulu-Web-Studio", @"/Tihulu-Web-Studio/",
                      @"/Tihulu-Web-Studio/index.html", @"/Tihulu-Web-Studio/mac-studio",
                      @"/Tihulu-Web-Studio/mac-studio/", @"/Tihulu-Web-Studio/mac-studio/index.html"]
                    containsObject:path];
}

static BOOL publicStudioLink(NSURL *url) {
    // A user-activated link can open these in the system browser.
    NSString *path = studioPath(url);
    return path && [@[@"/Tihulu-Trackpad-M-Mouse-Instrument", @"/Tihulu-Trackpad-M-Mouse-Instrument/",
                      @"/Tihulu-Trackpad-M-Mouse-Instrument/studios", @"/Tihulu-Trackpad-M-Mouse-Instrument/studios/",
                      @"/Tihulu-Web-Studio/mac-studio/guide.html",
                      @"/Tihulu-Web-Studio/mac-studio/Tihulu-Mac-Studio-Companion.zip"]
                    containsObject:path];
}
