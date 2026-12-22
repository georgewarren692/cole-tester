// What can be tested. "suite" tests run in the older test page; the others have their own screens here.
export const TESTS = [
  { id: 'phones', name: 'Phones and tablets', tip: 'Battery, locks, screen, cameras, sound', icon: 'phone', tone: 'blue', kind: 'phone' },
  { id: 'pads', name: 'Controllers', tip: 'Buttons, drift, triggers, rumble', icon: 'pad', tone: 'green', suite: true },
  { id: 'laptops', name: 'Laptops and PCs', tip: 'Specs, battery, drive, faults', icon: 'laptop', tone: 'gold' },
  { id: 'cameras', name: 'Cameras', tip: 'Shutter count, lens, dead pixels, dust', icon: 'camera', tone: 'pink', kind: 'camera' },
  { id: 'wheels', name: 'Wheels and sticks', tip: 'Steering, pedals, gears', icon: 'wheel', tone: 'green', suite: true },
  { id: 'keys', name: 'Keyboards', tip: 'Every key, sticking, double typing', icon: 'keyboard', tone: 'blue', suite: true },
  { id: 'mice', name: 'Mice', tip: 'Buttons, double clicks, wheel', icon: 'mouse', tone: 'gold', suite: true },
  { id: 'drives', name: 'Drives and memory cards', tip: 'Health, real size, fakes, speed', icon: 'drive', tone: 'blue' },
  { id: 'midi', name: 'MIDI keyboards and pads', tip: 'Every key, velocity, knobs, pedal', icon: 'piano', tone: 'gold' },
  { id: 'webcam', name: 'Webcams', tip: 'Picture, resolution, microphone', icon: 'webcam', tone: 'green' },
  { id: 'sound', name: 'Headphones and speakers', tip: 'Left, right, crackle, rattle', icon: 'headphones', tone: 'pink', suite: true },
]

export const byId = Object.fromEntries(TESTS.map((t) => [t.id, t]))
