// E-readers, streaming sticks and smart speakers: every model, and the checks staff do by hand on each. Some fill in
// their own details first: Kobos and older Kindles (engine/ereader.go), and some sticks (engine/stream.go).
//
// A model is {name, group, and what it has}. A check is [label, how to do it, answers, only for these models].
// An answer is [button, mark, words for the report]. NONE leaves the line off the report.
export const NONE = 'none'
export const WORKS = [['Works', 'pass', 'Works'], ['Not working', 'fail', 'Not working']]
const HAS = [...WORKS, ['Hasn’t got one', NONE, '']]
const CASE = [['Clean', 'pass', 'Clean'], ['Light marks', 'check', 'Light marks'], ['Heavy wear', 'check', 'Heavy wear'], ['Cracked or broken', 'fail', 'Cracked or broken']]
const WIFI = ['Wi-Fi', 'Connect it to the shop Wi-Fi', [['Connects', 'pass', 'Connects'], ['Drops out', 'check', 'Drops out'], ['Won’t connect', 'fail', 'Won’t connect']]]
const RESET = (how) => ['Reset for the next owner', how, [['Done', 'pass', 'Done'], ['Not yet', 'check', 'Not reset yet']]]

// ── Kindles and other e-readers ── t: touchscreen, b: page buttons, l: front light, w: warm light, p: pen, c: colour, old: 2012 or earlier.
const kindle = (group, list) => list.map(([name, size, has = '']) => ({ group, name, size, amazon: name.startsWith('Kindle'), ...Object.fromEntries(has.split(' ').filter(Boolean).map((k) => [k, true])) }))
const KINDLES = [
  ...kindle('Kindle', [['Kindle (2026)', '', 't l'], ['Kindle Aluminium (2026)', '', 't l'], ['Kindle Kids (2026)', '', 't l'], ['Kindle (11th gen, 2024)', '6"', 't l'], ['Kindle Kids (11th gen, 2024)', '6"', 't l'],
    ['Kindle (11th gen, 2022)', '6"', 't l'], ['Kindle Kids (11th gen, 2022)', '6"', 't l'], ['Kindle (10th gen, 2019)', '6"', 't l'], ['Kindle Kids (10th gen, 2019)', '6"', 't l'], ['Kindle (8th gen, 2016)', '6"', 't'], ['Kindle (7th gen, 2014)', '6"', 't'],
    ['Kindle 5 (5th gen, 2012)', '6"', 'b old'], ['Kindle Touch (4th gen, 2011)', '6"', 't old'], ['Kindle 4 (4th gen, 2011)', '6"', 'b old'], ['Kindle Keyboard (3rd gen, 2010)', '6"', 'b old'],
    ['Kindle DX (2009 or 2010)', '9.7"', 'b old'], ['Kindle 2 (2nd gen, 2009)', '6"', 'b old'], ['Kindle (1st gen, 2007)', '6"', 'b old']]),
  ...kindle('Paperwhite', [['Kindle Paperwhite (12th gen, 2024)', '7"', 't l w'], ['Kindle Paperwhite Signature Edition (12th gen, 2024)', '7"', 't l w'], ['Kindle Paperwhite Kids (12th gen, 2024)', '7"', 't l w'],
    ['Kindle Paperwhite (11th gen, 2021)', '6.8"', 't l w'], ['Kindle Paperwhite Signature Edition (11th gen, 2021)', '6.8"', 't l w'], ['Kindle Paperwhite Kids (11th gen, 2021)', '6.8"', 't l w'],
    ['Kindle Paperwhite (10th gen, 2018)', '6"', 't l'], ['Kindle Paperwhite (7th gen, 2015)', '6"', 't l'], ['Kindle Paperwhite (6th gen, 2013)', '6"', 't l'], ['Kindle Paperwhite (5th gen, 2012)', '6"', 't l old']]),
  ...kindle('Oasis and Voyage', [['Kindle Oasis (10th gen, 2019)', '7"', 't b l w'], ['Kindle Oasis (9th gen, 2017)', '7"', 't b l'], ['Kindle Oasis (8th gen, 2016)', '6"', 't b l'], ['Kindle Voyage (7th gen, 2014)', '6"', 't b l']]),
  ...kindle('Scribe', [['Kindle Scribe Colorsoft (2025)', '11"', 't l w p c'], ['Kindle Scribe (3rd gen, 2025)', '11"', 't l w p'], ['Kindle Scribe without front light (2026)', '', 't p'], ['Kindle Scribe (2024)', '10.2"', 't l w p'], ['Kindle Scribe (1st gen, 2022)', '10.2"', 't l w p']]),
  ...kindle('Colorsoft', [['Kindle Colorsoft (2025)', '7"', 't l w c'], ['Kindle Colorsoft Kids (2025)', '7"', 't l w c'], ['Kindle Colorsoft Signature Edition (2024)', '7"', 't l w c']]),
  ...kindle('Kobo', [['Kobo Libra Colour', '7"', 't b l w c'], ['Kobo Clara Colour', '6"', 't l w c'], ['Kobo Clara BW', '6"', 't l w'], ['Kobo Elipsa 2E', '10.3"', 't l w p'], ['Kobo Clara 2E', '6"', 't l w'], ['Kobo Sage', '8"', 't b l w'],
    ['Kobo Libra 2', '7"', 't b l w'], ['Kobo Elipsa', '10.3"', 't l p'], ['Kobo Nia', '6"', 't l'], ['Kobo Libra H2O', '7"', 't b l w'], ['Kobo Forma', '8"', 't b l w'], ['Kobo Clara HD', '6"', 't l w'],
    ['Kobo Aura H2O Edition 2', '6.8"', 't l w'], ['Kobo Aura Edition 2', '6"', 't l'], ['Kobo Aura ONE', '7.8"', 't l w'], ['Kobo Touch 2.0', '6"', 't'], ['Kobo Glo HD', '6"', 't l'], ['Kobo Aura H2O', '6.8"', 't l'],
    ['Kobo Aura', '6"', 't l'], ['Kobo Aura HD', '6.8"', 't l'], ['Kobo Glo', '6"', 't l'], ['Kobo Mini', '5"', 't'], ['Kobo Touch', '6"', 't']]),
  ...kindle('Other makes', [['Nook GlowLight', '', 't b l'], ['Nook Simple Touch', '6"', 't b'], ['Sony Reader', '', 't b'], ['PocketBook with buttons', '', 't b l'], ['PocketBook Touch', '', 't l'], ['Onyx Boox', '', 't l'],
    ['reMarkable 1', '10.3"', 't p'], ['reMarkable 2', '10.3"', 't p'], ['reMarkable Paper Pro', '11.8"', 't l p c']]),
]
const KINDLE_CHECKS = [
  ['Amazon account', 'Settings, Your Account shows whose it is. Deregister it there, then reset it in Settings, Device Options', [['Removed', 'pass', 'Removed'], ['Still signed in', 'fail', 'Still signed in to someone’s Amazon account. Don’t sell it until it’s removed']], (m) => m.amazon && !m.old],
  ['Amazon account', 'Settings shows whose it is. Don’t deregister or reset it to find out', [['None on it', 'pass', 'None on it'], ['Still signed in', 'fail', 'Still signed in to someone’s Amazon account']], (m) => m.old],
  ['Can be registered', 'Sign in with the shop’s Amazon account, then deregister it again. This is the only sure way to find one reported lost or stolen', [['Registers', 'pass', 'Yes'], ['Refused', 'fail', 'Amazon refuses it. It may have been reported lost or stolen']], (m) => m.amazon && !m.old],
  ['Account', 'It should start at the setup screen. If someone’s books are on it, sign out in Settings, then factory reset it', [['Removed', 'pass', 'Removed'], ['Still signed in', 'fail', 'Still signed in to someone’s account. Don’t sell it until it’s removed']], (m) => !m.amazon],
  ['Screen', 'Open a page of a book, then a blank page. Look for lines, dead patches and old pages showing through', [['Clear', 'pass', 'Clear'], ['Marks or ghosting', 'check', 'Marks or ghosting'], ['Lines, dead or cracked', 'fail', 'Lines, dead or cracked']]],
  ['Colour', 'Look at a book cover in colour', WORKS, (m) => m.c],
  ['Touch', 'Turn pages from both sides, then type every row of the keyboard', WORKS, (m) => m.t],
  ['Page buttons', 'Press each one, forwards and back', WORKS, (m) => m.b],
  ['Front light', 'Turn it right up, then right down, in a dark place', [['Even', 'pass', 'Works, even'], ['Patchy', 'check', 'Works, patchy'], ['Not working', 'fail', 'Not working']], (m) => m.l],
  ['Warm light', 'Slide warmth from white to amber', WORKS, (m) => m.w],
  ['Pen', 'Write, rub out, and check it holds on the side', [['Works', 'pass', 'Works'], ['Missing', 'check', 'Pen missing'], ['Not working', 'fail', 'Not working']], (m) => m.p],
  ['Power button', 'Put it to sleep and wake it', WORKS],
  WIFI,
  ['Charging', 'Plug it in. The light or the bolt should show, and the plug shouldn’t be loose', [['Charges', 'pass', 'Charges'], ['Loose', 'check', 'Charges, but the socket is loose'], ['Won’t charge', 'fail', 'Won’t charge']]],
  ['Battery', 'Note the percentage, leave it awake for an hour, and look again', [['Holds', 'pass', 'Holds its charge'], ['Drops fast', 'check', 'Drops fast'], ['Dies', 'fail', 'Doesn’t hold its charge']]],
  ['Case', 'Look under a light', CASE],
]

// ── Streaming sticks and boxes ── vega: runs Amazon's Vega OS, so it can't be read. hub: a box, with sockets.
const stream = (group, list) => list.map(([name, k = '']) => ({ group, name, [k || 'stick']: true }))
const STREAMS = [
  ...stream('Amazon Fire TV', [['Fire TV Stick 4K (3rd gen, 2026)', 'vega'], ['Fire TV Stick HD (2026)', 'vega'], ['Fire TV Stick 4K Select (2025)', 'vega'], ['Fire TV Stick 4K Plus (2025)'], ['Fire TV Stick HD (2024)'], ['Fire TV Stick 4K Max (2nd gen, 2023)'],
    ['Fire TV Stick 4K (2nd gen, 2023)'], ['Fire TV Cube (3rd gen, 2022)', 'hub'], ['Fire TV Stick 4K Max (1st gen, 2021)'], ['Fire TV Stick (3rd gen, 2020)'], ['Fire TV Stick Lite (2020)'], ['Fire TV Cube (2nd gen, 2019)', 'hub'],
    ['Fire TV Cube (1st gen, 2018)', 'hub'], ['Fire TV Stick 4K (1st gen, 2018)'], ['Fire TV (3rd gen, 2017)'], ['Fire TV Stick (2nd gen, 2016)'], ['Fire TV (2nd gen, 2015)', 'hub'], ['Fire TV Stick (1st gen, 2014)'], ['Fire TV (1st gen, 2014)', 'hub']]),
  ...stream('Roku and Now TV', [['Roku Express'], ['Roku Express 4K'], ['Roku Premiere'], ['Roku Streaming Stick'], ['Roku Streaming Stick 4K'], ['Roku Ultra', 'hub'], ['Now TV Stick'], ['Now TV Smart Stick'], ['Now TV Box', 'hub'], ['Now TV Smart Box', 'hub']]),
  ...stream('Google', [['Google TV Streamer', 'hub'], ['Chromecast with Google TV (4K)'], ['Chromecast with Google TV (HD)'], ['Chromecast Ultra', 'cast'], ['Chromecast (3rd gen)', 'cast'], ['Chromecast (2nd gen)', 'cast'], ['Chromecast (1st gen)', 'cast']]),
  ...stream('Apple TV', [['Apple TV 4K (3rd gen, 2022)', 'hub'], ['Apple TV 4K (2nd gen, 2021)', 'hub'], ['Apple TV 4K (1st gen, 2017)', 'hub'], ['Apple TV HD (2015)', 'hub'], ['Apple TV (3rd gen)', 'hub'], ['Apple TV (2nd gen)', 'hub']]),
  ...stream('Other', [['NVIDIA Shield TV', 'hub'], ['Xiaomi TV Stick'], ['Xiaomi TV Box', 'hub']]),
]
const STREAM_CHECKS = [
  ['Account', 'It should start at the setup screen. If it opens on someone’s apps, it’s still signed in', [['Removed', 'pass', 'Removed'], ['Still signed in', 'fail', 'Still signed in to someone’s account. Don’t sell it until it’s removed'], ['Locked or refused', 'fail', 'It won’t accept a new account']]],
  ['Picture', 'Plug it into a TV and leave it for ten minutes', [['Steady', 'pass', 'Steady'], ['Flickers or drops out', 'check', 'Flickers or drops out'], ['No picture', 'fail', 'No picture']]],
  ['Sound', 'Play something', WORKS],
  WIFI,
  ['Network socket', 'Plug in a network cable', HAS, (m) => m.hub],
  ['Remote pairing', 'Hold it close. It should connect by itself, or after holding Home for ten seconds', [['Pairs', 'pass', 'Pairs'], ['No remote', 'check', 'Remote missing'], ['Won’t pair', 'fail', 'Won’t pair']], (m) => !m.cast],
  ['Remote buttons', 'Press every one, including volume and power', [['All work', 'pass', 'All work'], ['Some don’t', 'fail', 'Some don’t work'], ['No remote', NONE, '']], (m) => !m.cast],
  ['Remote microphone', 'Hold the voice button and speak', HAS, (m) => !m.cast],
  ['Remote battery cover', 'Look for a missing cover and leaked batteries', [['Good', 'pass', 'Good'], ['Missing', 'check', 'Missing'], ['Corroded', 'check', 'Battery corrosion'], ['Hasn’t got one', NONE, '']], (m) => !m.cast],
  ['Overheating', 'Feel it after ten minutes of playing', [['Normal', 'pass', 'Normal'], ['Very hot', 'check', 'Gets very hot'], ['Restarts', 'fail', 'Restarts by itself']]],
  ['HDMI plug and power socket', 'Look for bent or loose metal', [['Good', 'pass', 'Good'], ['Loose', 'check', 'Loose'], ['Damaged', 'fail', 'Damaged']]],
  ['Case', 'Look under a light', CASE],
  RESET('After testing, take the shop’s account off and factory reset it'),
]

// ── Smart speakers and displays ── s: screen, c: camera.
const speaker = (group, list) => list.map(([name, has = '']) => ({ group, name, s: has.includes('s'), c: has.includes('c') }))
const SPEAKERS = [
  ...speaker('Amazon Echo', [['Echo Dot Max'], ['Echo Dot (5th gen)'], ['Echo Dot with Clock (5th gen)'], ['Echo Dot (4th gen)'], ['Echo Dot with Clock (4th gen)'], ['Echo Dot (3rd gen)'], ['Echo Dot (2nd gen)'], ['Echo Dot (1st gen)'], ['Echo (4th gen)'], ['Echo (3rd gen)'], ['Echo (2nd gen)'], ['Echo (1st gen)'],
    ['Echo Plus'], ['Echo Pop'], ['Echo Studio'], ['Echo Flex'], ['Echo Input'], ['Echo Spot (2024)', 's'], ['Echo Spot (2017)', 'sc']]),
  ...speaker('Amazon Echo Show', [['Echo Show 5', 'sc'], ['Echo Show 8', 'sc'], ['Echo Show 10', 'sc'], ['Echo Show 11', 'sc'], ['Echo Show 15', 'sc'], ['Echo Show 21', 'sc'], ['Echo Show (1st gen)', 'sc'], ['Echo Show (2nd gen)', 'sc']]),
  ...speaker('Google', [['Google Home'], ['Google Home Mini'], ['Google Home Max'], ['Google Nest Mini'], ['Google Nest Audio'], ['Google Nest Hub (1st gen)', 's'], ['Google Nest Hub (2nd gen)', 's'], ['Google Nest Hub Max', 'sc']]),
  ...speaker('Apple', [['Apple HomePod mini'], ['Apple HomePod (2nd gen)'], ['Apple HomePod (1st gen)']]),
]
const SPEAKER_CHECKS = [
  ['Account', 'Set it up with the shop’s account. If it says it belongs to someone else, it’s still linked', [['Sets up', 'pass', 'Removed'], ['Belongs to someone', 'fail', 'Still linked to someone’s account. Don’t sell it until it’s removed']]],
  ['Speaker', 'Play music quietly, then loud', [['Clear', 'pass', 'Clear'], ['Buzzes or crackles', 'check', 'Buzzes or crackles'], ['No sound', 'fail', 'No sound']]],
  ['Microphones', 'Ask it something from across the room, with music playing', [['Hears you', 'pass', 'Works'], ['Only close up', 'check', 'Only hears close up'], ['Doesn’t hear', 'fail', 'Not working']]],
  ['Buttons', 'Volume up, volume down and mute. The mute light should change', WORKS],
  ['Lights', 'Watch the ring, bar or dots when it wakes', HAS],
  ['Screen', 'Look at a white page and a dark page', [['Clear', 'pass', 'Clear'], ['Marks or lines', 'check', 'Marks or lines'], ['Cracked or dead', 'fail', 'Cracked or dead']], (m) => m.s],
  ['Touch', 'Swipe from every edge', WORKS, (m) => m.s],
  ['Camera and its cover', 'Open the camera, then slide the cover across', WORKS, (m) => m.c],
  WIFI,
  ['Bluetooth', 'Play something to it from a phone', HAS],
  ['Power lead', 'Use its own lead and wiggle it', [['Its own, works', 'pass', 'Its own, works'], ['Missing or not its own', 'check', 'Missing or not its own'], ['Loose or damaged', 'fail', 'Loose or damaged']]],
  ['Case', 'Look under a light', CASE],
  RESET('Take it off the shop’s account and factory reset it'),
]

const LOST = 'COLE Tester can’t tell whether something is stolen. Do your usual check.'
export const LISTS = {
  kindles: { kind: 'kindle', maker: (m) => (m.amazon ? 'Amazon ' : ''), models: KINDLES, checks: KINDLE_CHECKS, icon: 'book', read: 'ereader', storage: ['2 GB', '4 GB', '8 GB', '16 GB', '32 GB', '64 GB'], software: 'Software version', softwareLabel: '',
    where: 'Newer Kindles say which they are: swipe down, All Settings, Device Options, Device Info. Otherwise go by the screen size, buttons and light. Kobo: Settings, Device information. Fire tablets are under Phones and tablets.', foot: LOST },
  streams: { kind: 'stream', maker: (m) => (m.group === 'Amazon Fire TV' ? 'Amazon ' : ''), models: STREAMS, checks: STREAM_CHECKS, icon: 'stream', read: 'stream', software: 'Software version', softwareLabel: '',
    where: 'The name is on the box, or in Settings under About. Check the year on a Fire TV Stick HD or 4K: the 2026 ones print a name or a small 4K on the stick.', foot: LOST },
  speakers: { kind: 'speaker', maker: (m) => (m.group.startsWith('Amazon') ? 'Amazon ' : ''), models: SPEAKERS, checks: SPEAKER_CHECKS, icon: 'speaker',
    where: 'The model is printed underneath, or in the Alexa, Google Home or Home app.', foot: LOST },
}
