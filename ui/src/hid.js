// USB and Bluetooth game devices through WebHID: Wii Remotes, toy portals, Buzz! buzzers, PlayStation Move.
// The app grants these straight away (electron/main.js); there's no chooser.

export const hidOK = () => !!navigator.hid

// openHid finds an already-allowed device matching the filters, or asks for one (needs a button press).
export async function openHid(filters, ask) {
  if (!navigator.hid) throw new Error("USB and Bluetooth devices aren't available here. Open COLE Tester as an app.")
  const match = (d) => filters.some((f) => d.vendorId === f.vendorId && (!f.productId || d.productId === f.productId))
  let dev = (await navigator.hid.getDevices()).find(match)
  if (!dev && ask) dev = (await navigator.hid.requestDevice({ filters }))[0]
  if (!dev) return null
  if (!dev.opened) await dev.open()
  return dev
}

// watchHid calls back whenever a matching device is plugged in or removed.
export function watchHid(filters, cb) {
  if (!navigator.hid) return () => {}
  const match = (e) => filters.some((f) => e.device.vendorId === f.vendorId && (!f.productId || e.device.productId === f.productId))
  const on = (e) => match(e) && cb(e.type, e.device)
  navigator.hid.addEventListener('connect', on)
  navigator.hid.addEventListener('disconnect', on)
  return () => { navigator.hid.removeEventListener('connect', on); navigator.hid.removeEventListener('disconnect', on) }
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
