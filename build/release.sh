#!/bin/sh
# Publish dist/"Wings of Service Setup <version>.exe" as a GitHub release (the in-game updater reads it).
set -e
cd "$(dirname "$0")/.."
V=$(node -p "require('./package.json').version")
REPO=bigbadwoolf8-cpu/wings-of-service
EXE="dist/Wings of Service Setup $V.exe"
NOTES=${NOTES:-"Wings of Service $V"}
ID=$(gh api "repos/$REPO/releases" -f tag_name="v$V" -f target_commitish=main -f name="Wings of Service $V" -f body="$NOTES" --jq .id)
echo "release $ID"
gh api -X POST "https://uploads.github.com/repos/$REPO/releases/$ID/assets?name=Wings.of.Service.Setup.$V.exe" -H "Content-Type: application/octet-stream" --input "$EXE" --jq .browser_download_url
