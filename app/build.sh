#!/bin/sh
# Builds zidev.app (its own window and Dock icon for zidev) into build/, signed for this Mac only
# (no Apple developer account: macOS runs apps you built yourself without asking).
# ./build.sh icon  redraws zidev.icns from icon.swift first.
# ./build.sh zip   for a release: one app for Apple silicon and Intel, zipped as build/zidev-app.zip
#                  (brew installs that one: no Swift, no Command Line Tools needed)
set -e
cd "$(dirname "$0")"
if [ "$1" = icon ]; then
  rm -rf build/zidev.iconset && mkdir -p build/zidev.iconset
  swift icon.swift build/icon.png
  for s in 16 32 128 256 512; do
    sips -z $s $s build/icon.png --out build/zidev.iconset/icon_${s}x${s}.png >/dev/null
    sips -z $((s * 2)) $((s * 2)) build/icon.png --out build/zidev.iconset/icon_${s}x${s}@2x.png >/dev/null
  done
  iconutil -c icns build/zidev.iconset -o zidev.icns
fi
# ZI96 frame cap: a small patch to SwiftTerm's frame driver (no public hook exists); applied once to the checkout
# the patch is made for SwiftTerm 1.99.0 (the version pinned in Package.resolved)
# ZI107 chat colors: SwiftTerm has no hook to color text by its style; a small patch too
patch_swiftterm() {  # $1: the build's scratch path (each has its own checkout)
  ST=$1/checkouts/SwiftTerm
  [ -d $ST ] || swift package resolve --scratch-path "$1"  # fresh clone: fetch the checkouts first
  [ -d $ST ] || { echo "build.sh: $ST missing after swift package resolve" >&2; exit 1; }
  if ! grep -q FrameCap $ST/Sources/SwiftTerm/Apple/FrameDriver.swift; then
    chmod u+w $ST/Sources/SwiftTerm/Apple/FrameDriver.swift && patch -p1 -d $ST < swiftterm-framecap.patch
  fi
  if ! grep -q StyleColors $ST/Sources/SwiftTerm/Apple/SnapshotTextBuilder.swift; then
    chmod u+w $ST/Sources/SwiftTerm/Apple/SnapshotTextBuilder.swift && patch -p1 -d $ST < swiftterm-stylecolors.patch
  fi
}
patch_swiftterm .build
swift build -c release --disable-sandbox  # no nested sandbox: brew builds in one
rm -rf build/zidev.app
mkdir -p build/zidev.app/Contents/MacOS build/zidev.app/Contents/Resources
if [ "$1" = zip ]; then
  patch_swiftterm .build-x86
  swift build -c release --disable-sandbox --triple x86_64-apple-macosx13.0 --scratch-path .build-x86
  lipo -create "$(swift build -c release --show-bin-path)/zidev-app" .build-x86/x86_64-apple-macosx/release/zidev-app \
    -output build/zidev.app/Contents/MacOS/zidev
else
  cp "$(swift build -c release --show-bin-path)/zidev-app" build/zidev.app/Contents/MacOS/zidev
fi
cp zidev.icns build/zidev.app/Contents/Resources/zidev.icns
cp -R fonts build/zidev.app/Contents/Resources/fonts  # MesloLGS NF (Apache 2.0): the look, on Macs without it
VERSION=$(sed -n 's/^VERSION = "\(.*\)"/\1/p' ../zidev)
cat > build/zidev.app/Contents/Info.plist <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>CFBundleName</key><string>zidev</string>
  <key>CFBundleDisplayName</key><string>zidev</string>
  <key>CFBundleIdentifier</key><string>io.github.zinoodev85.zidev</string>
  <key>CFBundleExecutable</key><string>zidev</string>
  <key>CFBundleIconFile</key><string>zidev</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>$VERSION</string>
  <key>CFBundleVersion</key><string>$VERSION</string>
  <key>LSMinimumSystemVersion</key><string>13.0</string>
  <key>NSHighResolutionCapable</key><true/>
  <key>ATSApplicationFontsPath</key><string>fonts</string>
  <key>NSAppTransportSecurity</key><dict><key>NSAllowsArbitraryLoadsInWebContent</key><true/></dict>
</dict></plist>
PLIST
# "zidev local" (./signing.sh, once) keeps one identity across builds and releases, and with it macOS's
# Input Monitoring permission for cmd-cmd and shift-shift; without it ad-hoc: a new app to macOS each build
ID=$(security find-identity -p codesigning 2>/dev/null | sed -n 's/.*) \([0-9A-F]\{40\}\) "zidev local".*/\1/p' | head -1)
if [ -n "$ID" ]; then
  security unlock-keychain -p zidev "$HOME/Library/Keychains/zidev.keychain-db" 2>/dev/null || true
  codesign --force --sign "$ID" build/zidev.app
else
  codesign --force --sign - build/zidev.app
fi
echo "built $(pwd)/build/zidev.app"
if [ "$1" = zip ]; then
  rm -f build/zidev-app.zip
  ditto -c -k --keepParent build/zidev.app build/zidev-app.zip
  echo "zipped $(pwd)/build/zidev-app.zip"
fi
