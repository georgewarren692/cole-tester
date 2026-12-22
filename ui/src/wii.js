// Talking to a Wii Remote over Bluetooth (WebHID). Based on the public Wii Remote protocol (wiibrew.org).
// Reads the buttons, motion, the pointer camera, the battery, and whatever is plugged into the bottom: Nunchuk,
// Classic Controller, guitar, drums, DJ turntable, or a Balance Board (which is a Wii Remote of its own).
import { sleep } from './hid.js'

export const WII = [{ vendorId: 0x057e, productId: 0x0306 }, { vendorId: 0x057e, productId: 0x0330 }]

export const EXT = {
  '0000a4200000': 'nunchuk', '0000a4200101': 'classic', '0100a4200101': 'classic',
  '0000a4200103': 'guitar', '0100a4200103': 'drums', '0300a4200103': 'dj', '0000a4200402': 'board',
  'ff00a4200012': 'udraw',
}
export const EXT_NAMES = { nunchuk: 'Nunchuk', classic: 'Classic Controller', guitar: 'Guitar', drums: 'Drums', dj: 'DJ Hero turntable', board: 'Balance Board', udraw: 'uDraw tablet', other: 'Something unknown' }

const bit = (b, n) => (b >> n) & 1
const turn = (mag, neg) => (neg ? mag - 32 : mag) / 32 // a turntable's speed, -1 to 1
const hex = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')

// The Wii Remote's own buttons, from the first two bytes of every report.
export function coreButtons(b0, b1) {
  return { left: bit(b0, 0), right: bit(b0, 1), down: bit(b0, 2), up: bit(b0, 3), plus: bit(b0, 4),
    two: bit(b1, 0), one: bit(b1, 1), b: bit(b1, 2), a: bit(b1, 3), minus: bit(b1, 4), home: bit(b1, 7) }
}

// Extension bytes (unencrypted) into named parts. Buttons on extensions are 0 when pressed.
export function decodeExt(type, e) {
  const up = (byte, n) => ((e[byte] >> n) & 1 ? 0 : 1)
  switch (type) {
    case 'nunchuk':
      return { sx: (e[0] - 128) / 100, sy: (e[1] - 128) / 100, ax: e[2], ay: e[3], az: e[4], z: up(5, 0), c: up(5, 1) }
    case 'classic':
      return {
        lx: ((e[0] & 63) - 32) / 26, ly: ((e[1] & 63) - 32) / 26,
        rx: ((((e[0] >> 6) << 3) | ((e[1] >> 6) << 1) | (e[2] >> 7)) - 16) / 13, ry: ((e[2] & 31) - 16) / 13,
        lt: ((((e[2] >> 5) & 3) << 3) | (e[3] >> 5)) / 31, rt: (e[3] & 31) / 31,
        dright: up(4, 7), ddown: up(4, 6), l: up(4, 5), minus: up(4, 4), home: up(4, 3), plus: up(4, 2), r: up(4, 1),
        zl: up(5, 7), b: up(5, 6), y: up(5, 5), a: up(5, 4), x: up(5, 3), zr: up(5, 2), dleft: up(5, 1), dup: up(5, 0),
      }
    case 'guitar':
      return { sx: ((e[0] & 63) - 32) / 26, sy: ((e[1] & 63) - 32) / 26, touch: e[2] & 31, whammy: Math.max(0, (e[3] & 31) - 16) / 10,
        down: up(4, 6), minus: up(4, 4), plus: up(4, 2), orange: up(5, 7), red: up(5, 6), blue: up(5, 5), green: up(5, 4), yellow: up(5, 3), up: up(5, 0) }
    case 'drums':
      return { sx: ((e[0] & 63) - 32) / 26, sy: ((e[1] & 63) - 32) / 26, minus: up(4, 4), plus: up(4, 2),
        orange: up(5, 7), red: up(5, 6), blue: up(5, 5), green: up(5, 4), yellow: up(5, 3), kick: up(5, 2) }
    case 'dj':
      return { sx: ((e[0] & 63) - 32) / 26, sy: ((e[1] & 63) - 32) / 26, minus: up(4, 4), plus: up(4, 2), euphoria: up(5, 4),
        lgreen: up(5, 3), lred: up(4, 5), lblue: up(5, 7), rgreen: up(5, 5), rred: up(4, 1), rblue: up(5, 2),
        rturn: turn((((e[0] >> 6) << 3) | ((e[1] >> 6) << 1) | (e[2] >> 7)) & 31, e[2] & 1),
        lturn: turn(e[3] & 31, e[4] & 1), xfade: ((e[2] >> 1) & 15) / 15, effect: ((((e[2] >> 5) & 3) << 3) | (e[3] >> 5)) / 31 }
    default:
      return {}
  }
}

// Balance Board: four corner sensors, in kg using the board's own calibration (0, 17 and 34 kg points).
// Order: top right, bottom right, top left, bottom left.
export function boardKg(e, cal) {
  const raw = [0, 2, 4, 6].map((i) => (e[i] << 8) | e[i + 1])
  if (!cal) return raw.map(() => 0)
  return raw.map((v, i) => {
    const [c0, c17, c34] = [cal[i], cal[i + 4], cal[i + 8]]
    if (v < c17) return Math.max(0, (17 * (v - c0)) / Math.max(1, c17 - c0))
    return 17 + (17 * (v - c17)) / Math.max(1, c34 - c17)
  })
}

// One Wii Remote. on(state) is called whenever something changes.
export class Wiimote {
  constructor(dev, on) {
    this.dev = dev
    this.on = on
    this.rumble = 0
    this.leds = 1
    this.pending = [] // memory reads waiting for their answers
    this.acks = []
    this.state = { name: dev.productName || 'Wii Remote', plus: dev.productId === 0x0330, battery: null, ext: null, extIn: false, buttons: {}, accel: [128, 128, 128], ir: [], ex: {}, kg: [0, 0, 0, 0], cal: null }
    this.listener = (e) => this.report(e.reportId, new Uint8Array(e.data.buffer, e.data.byteOffset, e.data.byteLength))
    dev.addEventListener('inputreport', this.listener)
  }

  send(id, bytes) { return this.dev.sendReport(id, new Uint8Array(bytes.map((b, i) => (i === 0 ? b | this.rumble : b)))) }
  setLeds(n) { this.leds = n; return this.send(0x11, [n << 4]) }
  setRumble(on) { this.rumble = on ? 1 : 0; return this.send(0x11, [this.leds << 4]) }
  status() { return this.send(0x15, [0]) }

  async write(addr, data) {
    const ack = new Promise((res) => { this.acks.push(res); setTimeout(res, 400) })
    await this.send(0x16, [0x04, (addr >> 16) & 255, (addr >> 8) & 255, addr & 255, data.length, ...data, ...new Array(16 - data.length).fill(0)])
    await ack
  }

  read(addr, size) {
    return new Promise((res, rej) => {
      const job = { size, got: [], res }
      this.pending.push(job)
      setTimeout(() => { const i = this.pending.indexOf(job); if (i >= 0) { this.pending.splice(i, 1); rej(new Error('No answer')) } }, 1500)
      this.send(0x17, [0x04, (addr >> 16) & 255, (addr >> 8) & 255, addr & 255, size >> 8, size & 255])
    })
  }

  // start sets up the Wii Remote: lights, battery, whatever is plugged into it, and the pointer camera.
  async start() {
    await this.setLeds(1)
    await this.status()
    await sleep(200)
    await this.setupExt()
    if (this.state.ext !== 'board') await this.setupIR()
    await this.mode()
    this.started = true
  }

  async setupExt() {
    const s = this.state
    if (!s.extIn) { s.ext = null; s.ex = {}; this.emit(); return }
    try {
      await this.write(0xa400f0, [0x55])
      await this.write(0xa400fb, [0x00])
      const id = hex(await this.read(0xa400fa, 6))
      s.ext = EXT[id] || 'other'
      s.extId = id
      if (s.ext === 'board') {
        const c = await this.read(0xa40024, 24)
        s.cal = [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22].map((i) => (c[i] << 8) | c[i + 1])
      }
    } catch { s.ext = 'other' }
    this.emit()
  }

  // The pointer camera, in its simplest mode: up to four dots.
  async setupIR() {
    try {
      await this.send(0x13, [0x04])
      await this.send(0x1a, [0x04])
      await this.write(0xb00030, [0x08])
      await this.write(0xb00000, [0x02, 0x00, 0x00, 0x71, 0x01, 0x00, 0xaa, 0x00, 0x64])
      await this.write(0xb0001a, [0x63, 0x03])
      await this.write(0xb00033, [0x01])
      await this.write(0xb00030, [0x08])
      this.state.irOn = true
    } catch { this.state.irOn = false }
  }

  // Report mode: buttons, motion, pointer camera and 6 extension bytes; a Balance Board sends its 8 sensor bytes.
  mode() { return this.send(0x12, [0x04, this.state.ext === 'board' ? 0x34 : 0x37]) }

  report(id, d) {
    const s = this.state
    s.buttons = coreButtons(d[0], d[1])
    if (id === 0x20) { // status: battery, and whether something is plugged in
      s.battery = Math.min(100, Math.round((d[5] / 0xc8) * 100))
      s.low = !!(d[2] & 1)
      const ext = !!(d[2] & 2), changed = ext !== s.extIn
      s.extIn = ext
      if (this.started) (changed ? this.setupExt() : Promise.resolve()).then(() => this.mode()) // reporting stops after a status message
    } else if (id === 0x21) {
      const job = this.pending[0]
      if (job) {
        if (d[2] & 15) { this.pending.shift(); job.res(new Uint8Array(0)); return }
        job.got.push(...d.slice(5, 5 + (d[2] >> 4) + 1))
        if (job.got.length >= job.size) { this.pending.shift(); job.res(new Uint8Array(job.got.slice(0, job.size))) }
      }
    } else if (id === 0x22) {
      this.acks.shift()?.()
    } else if (id === 0x37) {
      s.accel = [d[2], d[3], d[4]]
      s.ir = []
      for (const o of [5, 10]) {
        const x1 = d[o] | (((d[o + 2] >> 4) & 3) << 8), y1 = d[o + 1] | (((d[o + 2] >> 6) & 3) << 8)
        const x2 = d[o + 3] | ((d[o + 2] & 3) << 8), y2 = d[o + 4] | (((d[o + 2] >> 2) & 3) << 8)
        if (x1 < 1023 && y1 < 1023) s.ir.push([x1, y1])
        if (x2 < 1023 && y2 < 1023) s.ir.push([x2, y2])
      }
      if (s.ext && s.ext !== 'other') s.ex = decodeExt(s.ext, d.slice(15, 21))
    } else if (id === 0x34) {
      if (s.ext === 'board') s.kg = boardKg(d.slice(2, 10), s.cal)
    }
    this.emit()
  }

  emit() { this.on({ ...this.state }) }

  async close() {
    this.dev.removeEventListener('inputreport', this.listener)
    try { this.rumble = 0; await this.setLeds(0) } catch {}
  }
}

export async function startWiimote(dev, on) {
  const w = new Wiimote(dev, on)
  await w.start()
  return w
}
