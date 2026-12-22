// Talking to the engine, which runs on this computer only. Nothing here goes to COLE or anywhere else.

// The engine puts {token, version, os} in the page. Without it (screens opened on their own) the questions still
// work in `npm run dev` against an engine started with COLE_TESTER_TOKEN=dev.
export const TESTER = window.TESTER || { token: 'dev', version: 'dev', os: 'windows' }

// The desktop app's own extras (start with Windows), from electron/preload.js. Missing in a plain browser.
export const desktop = window.desktop || null

export async function getState() {
  const r = await fetch('/api/state', { cache: 'no-store' })
  if (!r.ok) throw new Error('The engine answered ' + r.status)
  return r.json()
}

export function act(what) {
  return fetch('/api/' + what, { method: 'POST', headers: { 'X-Token': TESTER.token } })
}
