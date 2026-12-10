// SPDX-License-Identifier: AGPL-3.0-or-later
#import <AppKit/AppKit.h>
#include <dlfcn.h>
#include <math.h>
#include <float.h>
#include <string.h>

static NSString *catalogDifference(id snapshot, id expectedValue) {
    if (![snapshot isKindOfClass:NSDictionary.class] || ![expectedValue isKindOfClass:NSArray.class])
        return @"Catalog JSON has the wrong root type";
    NSArray *actual = snapshot[@"catalog"], *expected = expectedValue, *regions = snapshot[@"regions"];
    if (![actual isKindOfClass:NSArray.class] || actual.count != 133 || expected.count != 133 ||
        ![snapshot[@"worldCount"] isEqual:@100])
        return @"Expected 100 compiled World tunings and 133 combined catalog entries";
    if (![regions isKindOfClass:NSArray.class]) return @"Missing compiled Tradition picker labels";
    NSMutableSet *expectedRegions = [NSMutableSet set];
    NSMutableSet *ids = [NSMutableSet set], *worldIDs = [NSMutableSet set];
    NSArray *metadata = @[@"id", @"label", @"group", @"kind", @"source", @"note", @"octavePeriodic", @"equalDivisions"];
    for (NSUInteger row = 0; row < expected.count; ++row) {
        NSDictionary *value = actual[row], *reference = expected[row];
        if (![value isKindOfClass:NSDictionary.class] || ![reference isKindOfClass:NSDictionary.class])
            return [NSString stringWithFormat:@"Catalog row %lu is not an object", (unsigned long)row];
        NSString *identifier = reference[@"id"], *group = reference[@"group"];
        if (![identifier isKindOfClass:NSString.class] || ![group isKindOfClass:NSString.class] || [ids containsObject:identifier])
            return [NSString stringWithFormat:@"Missing or repeated catalog identity at row %lu", (unsigned long)row];
        [ids addObject:identifier];
        if (![identifier hasPrefix:@"classical."] && ![identifier hasPrefix:@"jazz."]) {
            [worldIDs addObject:identifier];
            [expectedRegions addObject:group];
        }
        for (NSString *key in metadata) {
            id left = value[key] ?: NSNull.null, right = reference[key] ?: NSNull.null;
            if (![left isEqual:right]) return [NSString stringWithFormat:@"Catalog metadata mismatch in %@: %@", identifier, key];
        }
        NSArray *left = value[@"steps"], *right = reference[@"steps"];
        if (![left isKindOfClass:NSArray.class] || ![right isKindOfClass:NSArray.class] || left.count != right.count)
            return [NSString stringWithFormat:@"Catalog degree count mismatch in %@", identifier];
        for (NSUInteger degree = 0; degree < right.count; ++degree) {
            if (![left[degree] isKindOfClass:NSNumber.class] || ![right[degree] isKindOfClass:NSNumber.class])
                return [NSString stringWithFormat:@"Nonnumeric catalog degree in %@", identifier];
            double actualStep = [left[degree] doubleValue], expectedStep = [right[degree] doubleValue];
            // Match the native catalog's cross-platform log2/fifth-chain tolerance.
            if (!isfinite(actualStep) || !isfinite(expectedStep) || fabs(actualStep - expectedStep) >= 1e-10)
                return [NSString stringWithFormat:@"Pitch mismatch in %@ degree %lu: %.17g != %.17g", identifier,
                        (unsigned long)degree, actualStep, expectedStep];
        }
    }
    // The existing picker lists Africa before Americas; catalog rows retain their own order.
    if (worldIDs.count != 100 || regions.count != expectedRegions.count ||
        ![[NSSet setWithArray:regions] isEqualToSet:expectedRegions])
        return @"Compiled Tradition picker labels differ from the installed catalog";
    for (NSString *group in @[@"Turkish / Anatolian", @"Eastern Rome", @"Greek / Bouzouki", @"Azerbaijan", @"Georgia"])
        if (![regions containsObject:group]) return [@"Missing current tradition: " stringByAppendingString:group];
    for (NSString *identifier in @[@"gr.ousak", @"az.bayati-shiraz", @"ge.score-diatonic"])
        if (![worldIDs containsObject:identifier]) return [@"Missing current tuning: " stringByAppendingString:identifier];
    return nil;
}

static BOOL verifyCompiledCatalog(void *library, const char *catalogPath) {
    void *(*copyCatalog)(void) = dlsym(library, "tihulu_mac_copy_tuning_catalog_json");
    if (!copyCatalog) { fprintf(stderr, "Missing compiled native catalog export\n"); return NO; }
    // The Swift export transfers one retained NSData reference to this ARC owner.
    NSData *compiledData = (__bridge_transfer NSData *)copyCatalog();
    if (!compiledData) { fprintf(stderr, "Native catalog could not be encoded\n"); return NO; }
    NSError *error = nil;
    id snapshot = [NSJSONSerialization JSONObjectWithData:compiledData options:0 error:&error];
    if (!snapshot) { fprintf(stderr, "Invalid compiled catalog JSON: %s\n", error.description.UTF8String); return NO; }
    NSString *source = [NSString stringWithContentsOfFile:[NSString stringWithUTF8String:catalogPath]
                                                encoding:NSUTF8StringEncoding error:&error];
    if (!source) { fprintf(stderr, "Cannot read installed catalog: %s\n", error.description.UTF8String); return NO; }
    NSRange start = [source rangeOfString:@"const presets = "];
    if (start.location == NSNotFound) { fprintf(stderr, "Installed catalog has no presets declaration\n"); return NO; }
    NSUInteger offset = NSMaxRange(start);
    NSRange end = [source rangeOfString:@"\n];" options:0 range:NSMakeRange(offset, source.length - offset)];
    if (end.location == NSNotFound) { fprintf(stderr, "Installed catalog has no presets terminator\n"); return NO; }
    NSData *expectedData = [[source substringWithRange:NSMakeRange(offset, end.location + 2 - offset)] dataUsingEncoding:NSUTF8StringEncoding];
    id expected = [NSJSONSerialization JSONObjectWithData:expectedData options:0 error:&error];
    if (!expected) { fprintf(stderr, "Invalid installed catalog JSON: %s\n", error.description.UTF8String); return NO; }
    NSString *difference = catalogDifference(snapshot, expected);
    if (difference) { fprintf(stderr, "%s\n", difference.UTF8String); return NO; }

    // Prove the comparator rejects an altered pitch without changing either source.
    NSMutableDictionary *wrong = [snapshot mutableCopy];
    NSMutableArray *rows = [snapshot[@"catalog"] mutableCopy];
    NSMutableDictionary *row = [rows[0] mutableCopy];
    NSMutableArray *steps = [row[@"steps"] mutableCopy];
    steps[0] = @([steps[0] doubleValue] + 0.01);
    row[@"steps"] = steps; rows[0] = row; wrong[@"catalog"] = rows;
    if (![catalogDifference(wrong, expected) hasPrefix:@"Pitch mismatch"]) {
        fprintf(stderr, "Catalog comparator accepted a deliberate wrong pitch\n"); return NO;
    }
    puts("Verified the compiled native catalog: 100 World tunings, 133 entries, current Tradition labels, complete metadata and original pitches; wrong-pitch control rejected.");
    return YES;
}

// NSJSONSerialization can produce decimal and binary NSNumbers for the same
// recipe. Compare the actual finite Double values to a few representable steps.
// Preserve dictionary keys, array order, labels, nulls, and all numeric fields.
static NSString *soundDifference(id actual, id expected, NSString *path) {
    if (!actual || !expected) return [path stringByAppendingString:@" missing field"];
    if ([expected isKindOfClass:NSDictionary.class] && [actual isKindOfClass:NSDictionary.class]) {
        NSDictionary *left = actual, *right = expected;
        for (NSString *key in right) {
            NSString *difference = soundDifference(left[key], right[key],
                [path stringByAppendingFormat:@".%@", key]);
            if (difference) return difference;
        }
        for (NSString *key in left) {
            if (!right[key]) return [path stringByAppendingFormat:@".%@ unexpected field", key];
        }
        return nil;
    }
    if ([expected isKindOfClass:NSArray.class] && [actual isKindOfClass:NSArray.class]) {
        NSArray *left = actual, *right = expected;
        if (left.count != right.count)
            return [path stringByAppendingFormat:@" count %lu != %lu",
                    (unsigned long)left.count, (unsigned long)right.count];
        for (NSUInteger i = 0; i < right.count; i++) {
            NSString *difference = soundDifference(left[i], right[i],
                [path stringByAppendingFormat:@"[%lu]", (unsigned long)i]);
            if (difference) return difference;
        }
        return nil;
    }
    if ([expected isKindOfClass:NSNumber.class] && [actual isKindOfClass:NSNumber.class]) {
        if (CFGetTypeID((__bridge CFTypeRef)actual) == CFBooleanGetTypeID() ||
            CFGetTypeID((__bridge CFTypeRef)expected) == CFBooleanGetTypeID())
            return [path stringByAppendingString:@" expected a number, got a boolean"];
        double a = [actual doubleValue], b = [expected doubleValue];
        if (isfinite(a) && isfinite(b) && fabs(a - b) <= 4 * DBL_EPSILON * fmax(fabs(a), fabs(b))) return nil;
        return [path stringByAppendingFormat:@" compiled %.17g != installed %.17g", a, b];
    }
    if ([actual isEqual:expected]) return nil;
    return [path stringByAppendingFormat:@" compiled %@ != installed %@", actual, expected];
}

static BOOL verifyCompiledSounds(void *library, const char *catalogPath) {
    void *(*copySounds)(void) = dlsym(library, "tihulu_mac_copy_scale_sounds_json");
    if (!copySounds) { fprintf(stderr, "Missing native Scale sound export\n"); return NO; }
    NSData *compiled = (__bridge_transfer NSData *)copySounds();
    NSData *bundled = [NSData dataWithContentsOfFile:[NSString stringWithUTF8String:catalogPath]];
    if (!compiled || !bundled) { fprintf(stderr, "Cannot read Scale sound catalogs\n"); return NO; }
    NSDictionary *actual = [NSJSONSerialization JSONObjectWithData:compiled options:0 error:NULL];
    NSDictionary *expected = [NSJSONSerialization JSONObjectWithData:bundled options:0 error:NULL];
    if (![actual isKindOfClass:NSDictionary.class] || ![expected isKindOfClass:NSDictionary.class] ||
        ![actual[@"presets"] isKindOfClass:NSArray.class] || [actual[@"presets"] count] != 96 ||
        ![actual[@"groups"] isKindOfClass:NSArray.class] || [actual[@"groups"] count] != 14) {
        fprintf(stderr, "Invalid compiled Scale catalog or wrong preset/bank count\n");
        return NO;
    }
    NSString *difference = soundDifference(actual, expected, @"scale");
    if (difference) {
        fprintf(stderr, "Compiled Scale catalog mismatch at %s\n", difference.UTF8String);
        return NO;
    }
    // Alter a copy of an actual patch and a recording, never the installed files.
    NSMutableDictionary *probe = [NSJSONSerialization JSONObjectWithData:compiled
        options:NSJSONReadingMutableContainers error:NULL];
    NSMutableDictionary *patch = [probe[@"presets"] firstObject];
    NSMutableDictionary *root = [probe[@"sampleBanks"][@"kanun"] firstObject];
    NSString *oldID = patch[@"id"];
    patch[@"id"] = @"wrong-preset";
    BOOL wrongID = [soundDifference(probe, expected, @"scale") hasPrefix:@"scale.presets[0].id "];
    patch[@"id"] = oldID;
    root[@"midi"] = @([root[@"midi"] doubleValue] + 0.00001);
    BOOL wrongPitch = [soundDifference(probe, expected, @"scale") hasPrefix:@"scale.sampleBanks.kanun[0].midi "];
    if (!wrongID || !wrongPitch || !soundDifference(@YES, @1, @"boolean")) {
        fprintf(stderr, "The Scale comparison accepted an altered ID, recording pitch or type\n");
        return NO;
    }
    puts("Verified all 96 compiled Scale patches, 14 banks and 18 recording roots. Wrong ID and pitch rejected.");
    return YES;
}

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
        if (argc != 5 || strcmp(argv[2], "--verify-mac-studio-editors") != 0) return 2;
        [NSApplication sharedApplication];
        [NSApp setActivationPolicy:NSApplicationActivationPolicyAccessory];
        [NSApp finishLaunching];
        void *library = dlopen(argv[1], RTLD_NOW | RTLD_LOCAL);
        if (!library) { fprintf(stderr, "%s\n", dlerror()); return 1; }
        if (!verifyCompiledCatalog(library, argv[3]) || !verifyCompiledSounds(library, argv[4])) return 1;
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
