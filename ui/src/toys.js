// Protocols for USB toy and party devices, from the open-source projects that document them (Dolphin, RPCS3,
// node-ld, psmoveapi). Each returns a small object the screens use.
import { sleep } from './hid.js'

// ── Toy portals ──
export const PORTALS = [
  { vendorId: 0x1430, productId: 0x0150 }, // Skylanders (PS3, Wii, Wii U, PS4)
  { vendorId: 0x0e6f, productId: 0x0129 }, // Disney Infinity base
  { vendorId: 0x0e6f, productId: 0x0241 }, // Lego Dimensions toy pad
]
const bytes = (e) => new Uint8Array(e.data.buffer, e.data.byteOffset, e.data.byteLength)
const pad32 = (a) => { const b = new Uint8Array(32); b.set(a.slice(0, 32)); return b }
const sum = (a) => a.reduce((s, x) => (s + x) & 255, 0)
const ascii = (s) => [...s].map((c) => c.charCodeAt(0))

// openPortal wires up whichever portal it is. on(event): {type:'added'|'removed', slot, id?}
export async function openPortal(dev, on) {
  let seq = 0
  if (dev.vendorId === 0x1430) {
    let present = 0
    const listener = (e) => {
      const d = bytes(e)
      if (d[0] === 0x53) { // 'S': which slots hold a figure, 2 bits each
        const now = d[1] | (d[2] << 8) | (d[3] << 16) | (d[4] << 24)
        for (let i = 0; i < 16; i++) {
          const was = (present >> (i * 2)) & 1, is = (now >> (i * 2)) & 1
          if (is && !was) { on({ type: 'added', slot: i }); dev.sendReport(0, pad32([0x51, 0x10 | i, 0x01])) } // read its block 1
          if (!is && was) on({ type: 'removed', slot: i })
        }
        present = now
      } else if (d[0] === 0x51 && d[2] === 0x01) on({ type: 'read', slot: d[1] & 15, id: d[3] | (d[4] << 8) })
    }
    dev.addEventListener('inputreport', listener)
    await dev.sendReport(0, pad32(ascii('R'))); await sleep(100)
    await dev.sendReport(0, pad32([0x41, 0x01])) // 'A': start
    return {
      kind: 'Skylanders portal', slots: 1,
      light: (r, g, b) => dev.sendReport(0, pad32([0x43, r, g, b])),
      close: () => dev.removeEventListener('inputreport', listener),
    }
  }
  const disney = dev.productId === 0x0129
  const start = disney ? 0xff : 0x55
  const send = (cmd, data) => { const a = [start, data.length + 2, cmd, (seq = (seq + 1) & 255), ...data]; return dev.sendReport(0, pad32([...a, sum(a)])) }
  const listener = (e) => {
    const d = bytes(e)
    if (disney && d[0] === 0xab) on({ type: d[5] ? 'removed' : 'added', slot: d[2] }) // platform 1-3
    if (!disney && d[0] === 0x56) on({ type: d[5] ? 'removed' : 'added', slot: d[2], id: [...d.slice(6, 13)].map((x) => x.toString(16).padStart(2, '0')).join('') })
  }
  dev.addEventListener('inputreport', listener)
  if (disney) await send(0x80, ascii('(c) Disney 2013'))
  else await send(0xb0, ascii('(c) LEGO 2014'))
  return {
    kind: disney ? 'Disney Infinity base' : 'Lego Dimensions toy pad', slots: 3,
    light: (r, g, b) => (disney ? Promise.all([1, 2, 3].map((p) => send(0x90, [p, r, g, b]))) : send(0xc0, [0, r, g, b])),
    close: () => dev.removeEventListener('inputreport', listener),
  }
}

// ── Buzz! buzzers: four handsets on one USB plug, 5 buttons each, a light in each big red buzzer ──
export const BUZZ = [{ vendorId: 0x054c, productId: 0x0002 }, { vendorId: 0x054c, productId: 0x1000 }]
export const BUZZ_KEYS = ['red', 'yellow', 'green', 'orange', 'blue']
export function buzzButtons(d) {
  const bits = d[2] | (d[3] << 8) | ((d[4] & 0x0f) << 16)
  return [0, 1, 2, 3].map((h) => Object.fromEntries(BUZZ_KEYS.map((k, i) => [k, (bits >> (h * 5 + i)) & 1])))
}
export const buzzLights = (dev, on) => dev.sendReport(0, new Uint8Array([0x00, ...on.map((x) => (x ? 0xff : 0)), 0x00, 0x00]))

// ── PlayStation Move motion controller and Navigation controller, by USB ──
export const MOVE = [{ vendorId: 0x054c, productId: 0x03d5 }, { vendorId: 0x054c, productId: 0x0c5e }, { vendorId: 0x054c, productId: 0x042f }]
export function moveInput(nav, d) {
  if (nav) {
    return {
      select: d[1] & 1, l3: (d[1] >> 1) & 1, start: (d[1] >> 3) & 1, up: (d[1] >> 4) & 1, right: (d[1] >> 5) & 1, down: (d[1] >> 6) & 1, left: (d[1] >> 7) & 1,
      l2: d[2] & 1, l1: (d[2] >> 2) & 1, triangle: (d[2] >> 4) & 1, circle: (d[2] >> 5) & 1, cross: (d[2] >> 6) & 1, square: (d[2] >> 7) & 1,
      ps: d[3] & 1, sx: (d[5] - 128) / 128, sy: -(d[6] - 128) / 128,
    }
  }
  const s16 = (i) => (d[i] | (d[i + 1] << 8)) - 0x8000
  return {
    select: d[0] & 1, start: (d[0] >> 3) & 1, triangle: (d[1] >> 4) & 1, circle: (d[1] >> 5) & 1, cross: (d[1] >> 6) & 1, square: (d[1] >> 7) & 1,
    ps: d[2] & 1, move: (d[3] >> 6) & 1, t: d[4] / 255, battery: d[11], accel: [s16(12), s16(14), s16(16)],
  }
}
export function moveBattery(v) {
  if (v === 0xee) return 'Charging'
  if (v === 0xef) return 'Charged'
  return v <= 5 ? Math.round((v / 5) * 100) + '%' : null
}
export function moveSet(dev, r, g, b, rumble) {
  const a = new Uint8Array(48)
  a.set([0x00, r, g, b, 0x00, rumble])
  return dev.sendReport(0x06, a.slice(0, 48)).catch(() => {})
}
export const startNav = (dev) => dev.sendFeatureReport(0xf4, new Uint8Array([0x42, 0x0c, 0x00, 0x00])).catch(() => {})
