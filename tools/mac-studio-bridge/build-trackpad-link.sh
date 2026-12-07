#!/bin/bash
# SPDX-License-Identifier: AGPL-3.0-or-later
set -euo pipefail
out=${1:?Pass an output directory for Tihulu-Trackpad-Link.zip}
mkdir -p "$out"
out=$(cd "$out" && pwd)
cd "$(dirname "$0")"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
app="$work/Tihulu Trackpad Link.app"
executable="$app/Contents/MacOS/TihuluTrackpadLink"
dylib="$app/Contents/Frameworks/TihuluStudioHaptics.dylib"
sdk=$(xcrun --sdk macosx --show-sdk-path)
mkdir -p "$app/Contents"/{MacOS,Frameworks,Resources}
cp TrackpadLinkInfo.plist "$app/Contents/Info.plist"
cp LICENSE-AGPL-3.0.txt LICENSE-upstream-MIT.txt NativeCore/NOTICE NativeCore/ATTRIBUTION.md "$app/Contents/Resources/"
for arch in arm64 x86_64; do
  triple="$arch-apple-macosx13.0"
  xcrun --sdk macosx clang -target "$triple" -isysroot "$sdk" -O2 -fobjc-arc -fblocks \
    -Werror=implicit-function-declaration -c Hardware.m -o "$work/Hardware-$arch.o"
  xcrun --sdk macosx swiftc -target "$triple" -sdk "$sdk" -swift-version 5 -O -parse-as-library \
    -import-objc-header Bridge.h tab-agent/Agent.swift "$work/Hardware-$arch.o" \
    -framework AppKit -framework CoreGraphics -framework IOKit -framework Network -o "$work/agent-$arch"
  xcrun --sdk macosx swiftc -target "$triple" -sdk "$sdk" -swift-version 5 -O \
    -parse-as-library -emit-library -module-name TihuluStudioHaptics \
    -Xlinker -install_name -Xlinker @rpath/TihuluStudioHaptics.dylib \
    NativeCore/*.swift HapticMixer.swift -o "$work/mixer-$arch"
done
xcrun lipo -create "$work/agent-arm64" "$work/agent-x86_64" -output "$executable"
xcrun lipo -create "$work/mixer-arm64" "$work/mixer-x86_64" -output "$dylib"
xcrun lipo -verify_arch arm64 x86_64 "$executable"
xcrun lipo -verify_arch arm64 x86_64 "$dylib"
codesign --force --sign "${TIHULU_SIGN_IDENTITY:--}" "$dylib"
codesign --force --sign "${TIHULU_SIGN_IDENTITY:--}" "$app"
codesign --verify --deep --strict "$app"
ditto -c -k --keepParent "$app" "$work/Tihulu-Trackpad-Link.zip"
mv "$work/Tihulu-Trackpad-Link.zip" "$out/Tihulu-Trackpad-Link.zip"
