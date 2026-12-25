#!/bin/sh
set -e
cd "$(dirname "$0")/.."
V=$(node -p "require('./package.json').version")
rm -rf dist
npx electron-builder --win dir --x64
node build/seticon.mjs "dist/win-unpacked/Wings of Service.exe" build/icon.ico "$V"
cd build && makensis -V2 -DVERSION="$V" installer.nsi
