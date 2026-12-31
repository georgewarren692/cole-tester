# Changelog

Every COLE Tester version, newest first. The number comes from `package.json`. When a new version reaches `main`,
GitHub tags it, makes a Release from its entry here, builds the Windows installer and attaches it to the Release as
`COLE-Tester-Setup.exe` (`.github/workflows/release.yml`). COLE's Settings links to the newest one.

Version numbers: **fix or small tweak** 1.2.0 → 1.2.1 · **new feature** 1.2.x → 1.3.0 · **big overhaul** 1.x → 2.0.0.

## v1.9.0 · 31 Dec 2026
- New: Fire tablets show their proper name, such as Fire HD 10 (2023), and their Fire OS version.
- New: Kindles and e-readers, including Kobo, Nook, Sony, PocketBook, Onyx Boox and reMarkable. Kobos and older Kindles fill in their own details when plugged in. Pick the model and go through its checks: account, screen, light, page buttons, battery and more. Kindles and Kindle Fire tablets from 2012 or earlier show a warning, because Amazon has stopped supporting them and one that's reset can't be used again.
- New: streaming sticks and boxes: Fire TV, Roku, Now TV, Chromecast and Apple TV, including the remote. Older Fire Sticks and Rokus can fill in their own details over the shop Wi-Fi.
- New: smart speakers: Echo, Echo Show, Google Nest and HomePod.

## v1.8.0 · 24 Dec 2026
- New: Apple Watches are read through the iPhone they're paired with: model, size, chip, storage, watchOS, battery health and cycles, Find My lock, serial number and IMEI. Some watches may give less; the rest is typed in.
- New: PS3 controllers work without extra software. Press Set it up once for each USB socket. Drift is measured from the raw sticks, with no dead zone hiding it.
- Linking to COLE only needs the 6-digit code. The address is built in.
- New: a pressure and motion test for PS3 controllers, and their battery state.

## v1.7.0 · 24 Dec 2026
- New: tests go to COLE. Link this computer once in Settings with a 6-digit code from COLE. IMEIs and serial numbers never leave this computer.
- New: a SKU box on every test. Type or scan it before saving, or add it later: History has a Waiting for SKU list.
- New: Apple Watches. Pick the model, copy the battery health, serial number and IMEI, then check the lock, screen, Crown, buttons, sound, sensors and charging. A computer can't read a watch, so nothing fills in by itself.
- New: screen size and resolution for iPhones, iPads, Android phones and laptops, when the device gives them.
- If COLE can't be reached, tests wait and are sent when it can.
- Controllers: the drift is worked out for each stick, and more than 5% is an automatic fail. The 5%, 10% and 20% choice is gone from In use.
- Controllers, wheels, keyboards, mice and headphones can now be saved, printed and saved as a PDF like everything else.

## v1.6.3 · 24 Dec 2026
- The phone loudspeaker test plays a short tune instead of a rising high note, which some people couldn't hear. It should also play on an iPhone that's switched to silent.

## v1.6.2 · 24 Dec 2026
- Fixed: PDF reports had a grey border round the page, which wasted ink.

## v1.6.1 · 24 Dec 2026
- Reports no longer say "Fine" or "Problem". Each line has a green tick, a red cross, Check, or Unchecked if it wasn't tested. Printed and PDF, for every item, including reprints from History.

## v1.6.0 · 24 Dec 2026
- New: stress test for the processor, graphics card and memory, together or one at a time, from 30 seconds to 10 minutes. It checks for errors, crashes and slowing down.
- New: click a dead key on the keyboard picture, or press Not working under scroll or a click, and it goes in the report.
- New: a note box on every answer, and a tinted "Faults and notes" list at the bottom of every report.
- New: Save as PDF, for a computer with no printer. Also in History.
- New: the phone tests ask about each button separately, and take notes.
- Fixed: the notes box couldn't be typed in on the computer test. The keyboard test was taking every key.
- Fixed: the fan test never loaded the processor, so the fan had no reason to spin.
- Fixed: the screen colour test now fills the whole screen on computers and Android. On iPhones it plays as a full-screen video.
- Fixed: answers changed after saving now get into the report. Picked answers are green, amber or red in every test.

## v1.5.1 · 22 Dec 2026
- Fixed: the Works / Not working answer buttons on the computer test now light up when you pick one. They were recording the answer but not showing which was chosen.

## v1.5.0 · 22 Dec 2026
- The computer test now checks everything, not just the specs. After it reads the processor, memory, storage, drive health, Windows, battery, serial number and crashes, you run animated hands-on tests for the screen (full-screen colour), keyboard (every key lights up), trackpad, speakers, webcam, microphone, charging, a fan/heat stress test, and guided checks for the ports, Wi-Fi, Bluetooth and condition. It all goes into one report.

## v1.4.1 · 22 Dec 2026
- Removed the IMEI typing box and the Android battery-health box. Battery health still shows on the side, and Samsung phones that report it over the cable still read it automatically.

## v1.4.0 · 22 Dec 2026
- Storage now reads the same on iPhone and Android: the raw partition (a "128 GB" phone reads about 112 GB) is rounded up to the size it's sold as.
- **IMEI** box on Android: Android can't give the IMEI over the cable, so staff dial *#06# and type it. It's checked for a valid 15-digit IMEI, with a dual-SIM option.
- **Battery health** box on Android phones that don't report it over the cable (most non-Samsung): staff can type a figure from the battery menu or an app. Samsung phones still read it automatically.

## v1.3.0 · 22 Dec 2026
- Updates itself: it checks for a new version when it opens and every few hours, downloads it quietly, then shows **Restart and update**. Settings has an Updates card with **Check now**.
- iPhone battery health is now the exact figure from the phone's Settings: staff type the Maximum Capacity, and mark "Service recommended" or "Unknown part" if shown. Only asked on iPhones that show it (iPhone 6 and later, iOS 11.3 and later) and on iPads that do.
- Problems are tinted red and checks yellow, across the whole line, on screen, in History and on the printed report.

## v1.2.0 · 22 Dec 2026
- Wii Remotes and Wii Remote Plus over Bluetooth: every button, motion, the pointer camera, battery, rumble and lights, plus whatever is plugged in (Nunchuk, Classic Controller, guitar, drums, DJ Hero turntable).
- Wii Balance Board: the weight on each corner in kg.
- Guitars, drums and dance mats by USB: press each part when asked, so any make works.
- Kinect: which parts Windows sees and whether they work, the colour camera, the microphones, and an infrared check.
- PlayStation Move and Navigation, Skylanders / Disney Infinity / Lego Dimensions portals, Buzz! buzzers.
- Every hands-on test has an animated picture and a progress ring. The home screen is grouped.

## v1.1.0 · 22 Dec 2026
- Phone tests on the phone itself: scan a QR code on the shop Wi-Fi to test the screen, touch, speakers, microphone, cameras, buttons, Face ID and more.
- Drives and memory cards: health, wear, real size (catches fakes) and speed.
- Cameras: lens, firmware, dead pixels and sensor dust.
- MIDI keyboards and pads, webcams.
- Test history, staff names, and a printable one-page report.

## v1.0.0 · 22 Dec 2026
- First version: a Windows app with an animated diagnostic for iPhones, Android phones, cameras and laptops, plus the controller, wheel, keyboard, mouse and sound tests.
