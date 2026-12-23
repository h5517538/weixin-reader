#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
test "$(uname -m)" = arm64
version=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' packaging/Info.plist)
mkdir -p dist build
MACOSX_DEPLOYMENT_TARGET=13.0 cargo build --release --locked --target aarch64-apple-darwin
rm -rf build/dmg
app="build/dmg/薇信.app"
bin="$app/Contents/MacOS"
res="$app/Contents/Resources"
mkdir -p "$bin" "$res/data"
cp WeixinReader.swift build/main.swift
swiftc -O -target arm64-apple-macos13.0 build/main.swift Updater.swift -o "$bin/WeixinReader"
cp target/aarch64-apple-darwin/release/weixin-reader "$bin/ReaderService"
cp packaging/Info.plist "$app/Contents/"
cp packaging/WeiXinBook.icns packaging/Rust-LICENSES.txt "$res/"
cp -R web "$res/"
cp data/{catalog.gz,LICENSE,opencc-LICENSE,opencc-TSCharacters.txt,lunyu.json,shijing.json,唐诗三百首.json} "$res/data/"
find "$app" -name .DS_Store -delete
xattr -cr "$app"
codesign -f -s - "$bin/ReaderService"
codesign -f -s - "$app"
codesign --verify --deep --strict "$app"
ln -s /Applications build/dmg/Applications
dmg="dist/WeixinReader-$version-arm64.dmg"
hdiutil create -volname 薇信 -srcfolder build/dmg -ov -format UDZO -o "$dmg"
hdiutil verify "$dmg"
