# COLE Tester

Diagnostics for items coming into New & Used Trading Ltd: phones, tablets, Kindles and other e-readers, streaming sticks, smart speakers, cameras, controllers, wheels,
keyboards, mice, headphones, laptops, drives and memory cards, MIDI keyboards, webcams, Wii Remotes and Balance
Boards, Guitar Hero and Rock Band guitars and drums, dance mats, Kinect, PlayStation Move, toy portals (Skylanders,
Disney Infinity, Lego Dimensions) and Buzz! buzzers. Finished tests are
saved to a history on that computer, with who tested them, and print as a one-page report. A Windows desktop app, installed on the testing computers.

**IMEIs and serial numbers stay on the computer it runs on.** A test saved with a SKU is sent to COLE without them
(`engine/cole.go`), once the computer is linked with a 6-digit code from COLE's Settings. The only things it fetches
are its own updates and Google's Android tool (once, when someone presses the button).

## How it fits together

| Part | Folder | What it does |
|---|---|---|
| Desktop shell | `electron/` | The window, the installer, starting with Windows. Starts the engine and stops it on close |
| Engine | `engine/` | Go. Finds what's plugged in and reads it: iPhones (Apple's driver), Android (Google's adb), cameras (ExifTool), this computer (PowerShell). Serves the screens to the window on `127.0.0.1` only |
| Screens | `ui/` | React. Built into `engine/ui/` and served by the engine |
| PS3 controllers | `engine/ps3*.go` | Puts Windows' own WinUSB driver on the controller (one permission question per USB socket) and reads it directly |
| Apple Watches | `engine/watch.go` | Read through the iPhone they're paired with, using its companion proxy service |
| Older tests | `engine/suite.html` | Controllers, wheels, keyboards, mice, sound. Shown inside the app until each is rebuilt in React |

The shell gives the engine a random token; anything that changes something (`POST /api/...`) must carry it, and the
engine only answers requests addressed to `127.0.0.1:<its port>`, so websites can't reach it.

**Phone tests over Wi-Fi** (`engine/phonelink.go`, `engine/phone.html`) are the one exception: so a phone can test
its own screen, speakers, microphone and cameras, the engine opens a second, secure address on port 5078 of the
local network, with its own certificate. It serves only the phone test page, only for an unguessable code made
moments before (30 minutes), and only accepts the answers to those tests. Windows asks to allow it through the
firewall the first time: allow it on private networks.

**E-readers** (`engine/ereader.go`): Kobos and Kindles from before 2024 show up as a drive, and one small file on it says
what it is. Only that file is read.

**Streaming sticks** (`engine/stream.go`) are read over the local network from an address staff type in: Fire Sticks with
adb, Rokus from their own details page. Only addresses on a private network are accepted.

**Drive checks** (`engine/drives.go`) only write their own test files into a drive's free space and always delete
them afterwards. The Windows drive is never listed. **Game devices over USB and Bluetooth** (`ui/src/wii.js`, `ui/src/toys.js`) use WebHID. The app only allows the
screens' own address to ask, and each screen only asks for the makers it tests. **History and settings** live in
`%LOCALAPPDATA%\COLE Tester` (`history.jsonl`, `settings.json`).

## Building

`./build.sh` makes `dist/COLE Tester Setup <version>.exe`. It needs Node 20+, Go 1.24+, npm, zip, and on Linux
Wine (32 and 64-bit) for the installer step. The version is in `package.json`.

`npm start` runs the app from source after `cd engine && go build -o ../build/cole-tester-engine .` and
`cd ui && npx vite build`.

## Tests

`cd engine && go test ./...` reads pretend iPhones, Android phones, cameras and laptops.
`SERVE=<folder> go test -run TestServe` runs the engine with a pretend iPhone on port 5077 (token `dev`), to try
the screens in a browser.
