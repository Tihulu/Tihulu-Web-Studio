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
transport="$app/Contents/Helpers/TihuluTabSocket"
sdk=$(xcrun --sdk macosx --show-sdk-path)
mkdir -p "$app/Contents"/{MacOS,Frameworks,Resources,Helpers}
cp TrackpadLinkInfo.plist "$app/Contents/Info.plist"
cp LICENSE-AGPL-3.0.txt LICENSE-upstream-MIT.txt NativeCore/NOTICE NativeCore/ATTRIBUTION.md "$app/Contents/Resources/"
go -C tab-agent/socket mod download
socket_module=$(go -C tab-agent/socket list -m -f '{{.Dir}}' github.com/gorilla/websocket)
cp "$socket_module/LICENSE" "$app/Contents/Resources/LICENSE-gorilla-websocket.txt"
cp "$(go env GOROOT)/LICENSE" "$app/Contents/Resources/LICENSE-Go.txt"
for arch in arm64 x86_64; do
  go_arch=$arch
  if [[ "$arch" == x86_64 ]]; then go_arch=amd64; fi
  GOOS=darwin GOARCH="$go_arch" CGO_ENABLED=0 go -C tab-agent/socket build \
    -mod=readonly -trimpath -buildvcs=false -ldflags='-s -w' -o "$work/socket-$arch" .

  triple="$arch-apple-macosx13.0"
  xcrun --sdk macosx clang -target "$triple" -isysroot "$sdk" -O2 -fobjc-arc -fblocks \
    -Werror=implicit-function-declaration -c Hardware.m -o "$work/Hardware-$arch.o"
  xcrun --sdk macosx swiftc -target "$triple" -sdk "$sdk" -swift-version 5 -O -parse-as-library \
    -import-objc-header Bridge.h tab-agent/Agent.swift "$work/Hardware-$arch.o" \
    -framework AppKit -framework CoreGraphics -framework IOKit -o "$work/agent-$arch"
  xcrun --sdk macosx swiftc -target "$triple" -sdk "$sdk" -swift-version 5 -O \
    -parse-as-library -emit-library -module-name TihuluStudioHaptics \
    -Xlinker -install_name -Xlinker @rpath/TihuluStudioHaptics.dylib \
    NativeCore/*.swift HapticMixer.swift -o "$work/mixer-$arch"
done
xcrun lipo -create "$work/agent-arm64" "$work/agent-x86_64" -output "$executable"
xcrun lipo -create "$work/mixer-arm64" "$work/mixer-x86_64" -output "$dylib"
xcrun lipo -create "$work/socket-arm64" "$work/socket-x86_64" -output "$transport"
xcrun lipo "$transport" -verify_arch arm64 x86_64
xcrun lipo "$executable" -verify_arch arm64 x86_64
xcrun lipo "$dylib" -verify_arch arm64 x86_64
codesign --force --sign "${TIHULU_SIGN_IDENTITY:--}" "$transport"
codesign --force --sign "${TIHULU_SIGN_IDENTITY:--}" "$dylib"
codesign --force --sign "${TIHULU_SIGN_IDENTITY:--}" "$app"
codesign --verify --deep --strict "$app"
ditto -c -k --keepParent "$app" "$work/Tihulu-Trackpad-Link.zip"
mv "$work/Tihulu-Trackpad-Link.zip" "$out/Tihulu-Trackpad-Link.zip"
