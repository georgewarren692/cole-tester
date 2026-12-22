#!/bin/bash
# Builds COLE Tester for Windows: the screens (ui/), the engine (engine/), then the installer in dist/.
# Needs Node 20+, Go 1.24+, npm and zip. On Linux electron-builder also needs Wine (32 and 64-bit) to make the
# installer. The version comes from package.json.
set -euo pipefail
cd "$(dirname "$0")"
VER=$(node -p "require('./package.json').version")

# ExifTool for the camera test, from the npm packages that carry it. Not kept in git (it's in the build).
fetch() { # npm package, zip to make, things to leave out
  [ -f "engine/$2" ] && return
  local t; t=$(mktemp -d)
  (cd "$t" && npm pack "$1@13.69.0" --silent >/dev/null && tar xzf ./*.tgz)
  if command -v zip >/dev/null; then
    (cd "$t/package/bin" && zip -9qr "$t/$2" . $3)
  else # GitHub's Windows builder has 7-Zip, not zip
    (cd "$t/package/bin" && 7z a -tzip -mx9 "$t/$2" . -xr!*.pod -xr!Lang >/dev/null)
  fi
  mv "$t/$2" engine/ && rm -r "$t"
}
fetch exiftool-vendored.exe exiftool-windows.zip ""
fetch exiftool-vendored.pl exiftool-mac.zip "-x *.pod -x */Lang/*"

echo "── screens"
(cd ui && npm ci --silent && npx vite build)

echo "── engine"
(cd engine && go vet ./... && { [ -n "${SKIP_TESTS:-}" ] || go test ./...; } && \
  GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -ldflags "-s -w -H=windowsgui -X main.version=$VER" -o ../build/cole-tester-engine.exe .)

echo "── installer"
npm ci --silent
npx electron-builder --win --x64 --publish never
ls -la dist/*.exe
