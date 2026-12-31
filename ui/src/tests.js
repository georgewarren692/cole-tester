// What can be tested, grouped as on the home screen. "suite" tests run in the older test page; the others have their
// own screens here.
export const GROUPS = ['Phones, computers and cameras', 'Controllers and gaming', 'Music, sound and video', 'Storage']

export const TESTS = [
  { id: 'phones', group: 0, name: 'Phones and tablets', tip: 'iPhone, iPad, Android and Fire tablets', icon: 'phone', tone: 'blue', kind: 'phone' },
  { id: 'watches', group: 0, name: 'Apple Watches', tip: 'Battery, lock, screen, Crown, sensors', icon: 'watch', tone: 'green' },
  { id: 'kindles', group: 0, name: 'Kindles and e-readers', tip: 'Kindle, Kobo, Nook, reMarkable and more', icon: 'book', tone: 'gold' },
  { id: 'laptops', group: 0, name: 'Laptops and PCs', tip: 'Specs, battery, drive, faults', icon: 'laptop', tone: 'gold' },
  { id: 'cameras', group: 0, name: 'Cameras', tip: 'Shutter count, lens, dead pixels, dust', icon: 'camera', tone: 'pink', kind: 'camera' },
  { id: 'keys', group: 0, name: 'Keyboards', tip: 'Every key, sticking, double typing', icon: 'keyboard', tone: 'blue', suite: true },
  { id: 'mice', group: 0, name: 'Mice', tip: 'Buttons, double clicks, wheel', icon: 'mouse', tone: 'gold', suite: true },

  { id: 'pads', group: 1, name: 'Controllers', tip: 'Buttons, drift, triggers, rumble', icon: 'pad', tone: 'green', suite: true },
  { id: 'wheels', group: 1, name: 'Wheels and sticks', tip: 'Steering, pedals, gears', icon: 'wheel', tone: 'green', suite: true },
  { id: 'wii', group: 1, name: 'Wii Remotes and Balance Boards', tip: 'Buttons, motion, pointer, Nunchuk, Classic', icon: 'wii', tone: 'blue' },
  { id: 'instruments', group: 1, name: 'Guitars and drums', tip: 'Guitar Hero, Rock Band, every fret and pad', icon: 'guitar', tone: 'pink' },
  { id: 'mats', group: 1, name: 'Dance mats', tip: 'Every arrow and button', icon: 'mat', tone: 'gold' },
  { id: 'kinect', group: 1, name: 'Kinect', tip: 'Camera, microphones, depth projector', icon: 'kinect', tone: 'green' },
  { id: 'move', group: 1, name: 'PlayStation Move', tip: 'Wand and Navigation: buttons, light, rumble', icon: 'move', tone: 'pink' },
  { id: 'portals', group: 1, name: 'Toy portals', tip: 'Skylanders, Disney Infinity, Lego Dimensions', icon: 'portal', tone: 'gold' },
  { id: 'buzz', group: 1, name: 'Buzz! buzzers', tip: 'All four handsets and their lights', icon: 'buzz', tone: 'blue' },

  { id: 'sound', group: 2, name: 'Headphones and speakers', tip: 'Left, right, crackle, rattle', icon: 'headphones', tone: 'pink', suite: true },
  { id: 'midi', group: 2, name: 'MIDI keyboards and pads', tip: 'Every key, velocity, knobs, pedal', icon: 'piano', tone: 'gold' },
  { id: 'webcam', group: 2, name: 'Webcams', tip: 'Picture, resolution, microphone', icon: 'webcam', tone: 'green' },
  { id: 'streams', group: 2, name: 'Streaming sticks and boxes', tip: 'Fire TV, Roku, Now TV, Chromecast, Apple TV', icon: 'stream', tone: 'blue' },
  { id: 'speakers', group: 2, name: 'Smart speakers', tip: 'Echo, Echo Show, Google Nest, HomePod', icon: 'speaker', tone: 'pink' },

  { id: 'drives', group: 3, name: 'Drives and memory cards', tip: 'Health, real size, fakes, speed', icon: 'drive', tone: 'blue' },
]

export const byId = Object.fromEntries(TESTS.map((t) => [t.id, t]))
