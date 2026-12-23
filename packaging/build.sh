#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
test "$(uname -m)" = arm64
version=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' packaging/Info.plist)
mkdir -p dist build
npm ci --ignore-scripts --no-audit --no-fund
"${PYTHON:-python3}" -m PyInstaller --noconfirm --clean --onefile --name ReaderService --hidden-import shuqi --distpath build/bin --workpath build/work --specpath build reader.py
rm -rf build/dmg
app="build/dmg/薇信.app"
bin="$app/Contents/MacOS"
res="$app/Contents/Resources"
mkdir -p "$bin" "$res/data" "$res/runtime/node_modules"
cp WeixinReader.swift build/main.swift
swiftc -O -target arm64-apple-macos13.0 build/main.swift Updater.swift -o "$bin/WeixinReader"
cp build/bin/ReaderService "$bin/"
cp packaging/Info.plist "$app/Contents/"
cp packaging/WeiXinBook.icns shuqi.cjs "$res/"
cp -R web "$res/"
cp data/{catalog.gz,LICENSE,opencc-LICENSE,opencc-TSCharacters.txt,lunyu.json,shijing.json,唐诗三百首.json} "$res/data/"
cp -R node_modules/playwright-core "$res/runtime/node_modules/"
nodebin=$(command -v node)
cp "$nodebin" "$res/runtime/node"
cp "${NODE_LICENSE:-$(dirname "$nodebin")/../LICENSE}" "$res/runtime/node-LICENSE"
"${PYTHON:-python3}" -c 'import sysconfig, pathlib, sys; pathlib.Path(sys.argv[1]).write_bytes((pathlib.Path(sysconfig.get_path("stdlib"))/"LICENSE.txt").read_bytes())' "$res/python-LICENSE"
find "$app" -name .DS_Store -delete
xattr -cr "$app"
codesign -f -s - "$res/runtime/node"
codesign -f -s - "$bin/ReaderService"
codesign -f -s - "$app"
codesign --verify --deep --strict "$app"
ln -s /Applications build/dmg/Applications
dmg="dist/WeixinReader-$version-arm64.dmg"
hdiutil create -volname 薇信 -srcfolder build/dmg -ov -format UDZO -o "$dmg"
hdiutil verify "$dmg"
