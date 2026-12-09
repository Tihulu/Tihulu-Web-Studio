// SPDX-License-Identifier: AGPL-3.0-or-later
#import <AppKit/AppKit.h>
#include <dlfcn.h>

static BOOL hasRenderedMarker(NSView *view, NSString *identifier) {
    if (!view || view.isHiddenOrHasHiddenAncestor) return NO;
    if ([view.identifier isEqual:identifier] && !NSIsEmptyRect(view.bounds)) return YES;
    for (NSView *child in view.subviews)
        if (hasRenderedMarker(child, identifier)) return YES;
    return NO;
}

static NSWindow *findEditor(NSArray<NSString *> *markers) {
    for (NSWindow *window in NSApp.windows) {
        if (!window.visible || ![window.title isEqual:@"Tihulu Instrument"]) continue;
        [window.contentView layoutSubtreeIfNeeded];
        BOOL matches = YES;
        for (NSString *marker in markers) {
            if (!hasRenderedMarker(window.contentView, marker)) { matches = NO; break; }
        }
        if (matches) return window;
    }
    return nil;
}

int main(int argc, const char **argv) {
    @autoreleasepool {
        if (argc != 3) return 2;
        [NSApplication sharedApplication];
        [NSApp setActivationPolicy:NSApplicationActivationPolicyAccessory];
        [NSApp finishLaunching];
        void *library = dlopen(argv[1], RTLD_NOW | RTLD_LOCAL);
        if (!library) { fprintf(stderr, "%s\n", dlerror()); return 1; }
        int32_t (*openEditor)(int32_t) = dlsym(library, "tihulu_mac_open_device_editor");
        void (*closeEditor)(void) = dlsym(library, "tihulu_mac_close_device_editor");
        int32_t (*verifyShortcuts)(void) = dlsym(library, "tihulu_mac_verify_editor_shortcuts");
        if (!openEditor || !closeEditor || !verifyShortcuts) return 1;
        NSArray *routes = @[
            @[@"studio.layout.page-touch", @"studio.layout.surface-Trackpad"],
            @[@"studio.layout.page-touch", @"studio.layout.surface-Magic Mouse"],
            @[@"studio.layout.page-midiHelper"],
            @[@"studio.layout.page-touchBar", @"studio.layout.panel-lid"],
            @[@"studio.layout.page-touchBar", @"studio.layout.panel-touchBar"]
        ];
        for (int32_t route = 0; route < (int32_t)routes.count; ++route) {
            if (!openEditor(route)) return 1;
            NSArray *expected = routes[route];
            NSDate *deadline = [NSDate dateWithTimeIntervalSinceNow:5];
            NSWindow *window = nil;
            while (!(window = findEditor(expected)) && deadline.timeIntervalSinceNow > 0)
                [[NSRunLoop mainRunLoop] runUntilDate:[NSDate dateWithTimeIntervalSinceNow:0.05]];
            if (!window) {
                fprintf(stderr, "Missing rendered controls for route %d: %s\n", route, expected.description.UTF8String);
                return 1;
            }
            closeEditor();
            if (window.visible) { fprintf(stderr, "Route %d stayed open after closing\n", route); return 1; }
        }
        if (verifyShortcuts() != 1) {
            fprintf(stderr, "Detached instrument stop shortcuts or owned-window cleanup failed\n");
            return 1;
        }
        puts("Verified all five original SwiftUI editor routes, selected surfaces and expanded device controls.");
        puts("Verified detached Scale Escape/Command-period, unrelated-window isolation and owner-close cleanup.");
        return 0;
    }
}
