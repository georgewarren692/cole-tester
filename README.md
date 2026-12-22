# COLE Tester

Diagnostics for items coming into New & Used Trading Ltd: phones, tablets, cameras, controllers, wheels,
keyboards, mice, headphones and laptops. A Windows desktop app, installed on the testing computers.

**Everything stays on the computer it runs on.** Nothing is sent to COLE or anywhere else. The only things it
fetches are Google's Android tool (once, when someone presses the button) and nothing else.

## How it fits together

| Part | Folder | What it does |
|---|---|---|
| Desktop shell | `electron/` | The window, the installer, starting with Windows. Starts the engine and stops it on close |
| Engine | `engine/` | Go. Finds what's plugged in and reads it: iPhones (Apple's driver), Android (Google's adb), cameras (ExifTool), this computer (PowerShell). Serves the screens to the window on `127.0.0.1` only |
| Screens | `ui/` | React. Built into `engine/ui/` and served by the engine |
| Older tests | `engine/suite.html` | Controllers, wheels, keyboards, mice, sound. Shown inside the app until each is rebuilt in React |

The shell gives the engine a random token; anything that changes something (`POST /api/...`) must carry it, and the
engine only answers requests addressed to `127.0.0.1:<its port>`, so websites can't reach it.

## Building

`./build.sh` makes `dist/COLE Tester Setup <version>.exe`. It needs Node 20+, Go 1.24+, npm, zip, and on Linux
Wine (32 and 64-bit) for the installer step. The version is in `package.json`.

`npm start` runs the app from source after `cd engine && go build -o ../build/cole-tester-engine .` and
`cd ui && npx vite build`.

## Tests

`cd engine && go test ./...` reads pretend iPhones, Android phones, cameras and laptops.
`SERVE=<folder> go test -run TestServe` runs the engine with a pretend iPhone on port 5077 (token `dev`), to try
the screens in a browser.
