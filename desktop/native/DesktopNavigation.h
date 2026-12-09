// SPDX-License-Identifier: AGPL-3.0-or-later
#import <AppKit/AppKit.h>
#import <WebKit/WebKit.h>
#include <stdio.h>
#include <string.h>

// Only the compiled-in local instrument document receives native input.
static NSURL *studioRoot(void) {
    return [NSBundle.mainBundle.resourceURL URLByAppendingPathComponent:@"DesktopHardware" isDirectory:YES];
}
static NSURL *studioEntry(void) {
    return [studioRoot() URLByAppendingPathComponent:@"index.html"];
}
static BOOL trusted(NSURL *url) {
    return url.isFileURL && !url.host.length &&
        [url.URLByResolvingSymlinksInPath.path isEqual:studioEntry().URLByResolvingSymlinksInPath.path];
}
static BOOL publicStudioLink(NSURL *url) {
    if (url.isFileURL) {
        NSString *guide = [studioRoot().path stringByAppendingPathComponent:@"mac-studio/guide.html"];
        return !url.host.length && [url.URLByResolvingSymlinksInPath.path isEqual:guide];
    }
    if (![[url.scheme lowercaseString] isEqual:@"https"] || ![url.host isEqual:@"tihulu.github.io"] ||
        url.user || url.password || (url.port && url.port.integerValue != 443)) return NO;
    return [@[@"/Tihulu-Trackpad-M-Mouse-Instrument/",@"/Tihulu-Trackpad-M-Mouse-Instrument/studios/"]
        containsObject:url.path] || [url.path isEqual:@"/Tihulu-Trackpad-M-Mouse-Instrument"] ||
        [url.path isEqual:@"/Tihulu-Trackpad-M-Mouse-Instrument/studios"];
}
static void installDesktopSettings(WKWebViewConfiguration *config) {
    NSUserDefaults *settings = NSUserDefaults.standardUserDefaults;
    NSString *language = [settings stringForKey:@"StudioLanguage"];
    NSString *section = [settings stringForKey:@"StudioDevice"];
    if (![@[@"en",@"tr",@"de"] containsObject:language ?: @""]) language = @"en";
    if (![@[@"trackpad",@"mouse",@"helper",@"lid",@"touchbar"] containsObject:section ?: @""]) section = @"trackpad";
    [settings setObject:language forKey:@"DesktopWorkspaceLanguage"];
    NSString *source = [NSString stringWithFormat:@"window.studioStartup={language:'%@',section:'%@'};", language, section];
    [config.userContentController addUserScript:[[WKUserScript alloc] initWithSource:source
        injectionTime:WKUserScriptInjectionTimeAtDocumentStart forMainFrameOnly:YES]];
}
static void watchDesktop(NSWindow *window, WKWebView *web) {
    dispatch_async(dispatch_get_global_queue(QOS_CLASS_UTILITY,0), ^{
        char line[512];
        while (fgets(line,sizeof(line),stdin)) {
            NSData *data = [NSData dataWithBytes:line length:strlen(line)];
            id value = [NSJSONSerialization JSONObjectWithData:data options:0 error:NULL];
            if (![value isKindOfClass:NSDictionary.class] || ![value[@"action"] isEqual:@"focus"]) continue;
            dispatch_async(dispatch_get_main_queue(), ^{
                NSString *language = value[@"language"];
                if ([@[@"en",@"tr",@"de"] containsObject:language ?: @""]) {
                    [NSUserDefaults.standardUserDefaults setObject:language forKey:@"DesktopWorkspaceLanguage"];
                    if (MacStudioEditorHandle) {
                        void (*syncLanguage)(void) = dlsym(MacStudioEditorHandle, "tihulu_desktop_sync_gamepad_language");
                        if (syncLanguage) syncLanguage();
                    }
                }
                [window deminiaturize:nil];
                [window makeKeyAndOrderFront:nil];
                [NSApp activateIgnoringOtherApps:YES];
                if (!trusted(web.URL)) return;
                [web callAsyncJavaScript:@"window.studioFocus?.(request)" arguments:@{@"request":value}
                    inFrame:nil inContentWorld:WKContentWorld.pageWorld completionHandler:nil];
            });
        }
        dispatch_async(dispatch_get_main_queue(), ^{ [NSApp terminate:nil]; });
    });
}

static BOOL openDesktopGamepad(void) {
    if (!MacStudioEditorHandle) MacStudioEditorHandle=dlopen(MacStudioEditorLibrary().fileSystemRepresentation, RTLD_NOW|RTLD_LOCAL);
    if (!MacStudioEditorHandle) return NO;
    void (*show)(void) = dlsym(MacStudioEditorHandle, "tihulu_desktop_open_gamepad");
    if (!show) return NO;
    show();
    return YES;
}
