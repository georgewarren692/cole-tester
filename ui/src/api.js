// Talking to the engine, which runs on this computer only. The engine sends saved tests to COLE (engine/cole.go).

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

export async function get(what) {
  const r = await fetch('/api/' + what, { cache: 'no-store' })
  if (!r.ok) throw new Error('The engine answered ' + r.status)
  return r.json()
}

// post sends JSON (or a file, as it is) and gives back the answer. The engine's own message comes back as the error.
export async function post(what, body) {
  const file = body instanceof Blob
  const r = await fetch('/api/' + what, {
    method: 'POST',
    headers: { 'X-Token': TESTER.token, ...(file ? {} : { 'Content-Type': 'application/json' }) },
    body: file ? body : JSON.stringify(body || {}),
  })
  const out = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(out.error || 'Something went wrong (' + r.status + ')')
  return out
}

// Shop-wide: the verdict a set of readings suggests. Any problem means don't sell, any check means a note.
export function verdict(rows) {
  if (rows.some((r) => r.mark === 'fail')) return { tone: 'fail', title: "Don't sell", why: rows.filter((r) => r.mark === 'fail').map((r) => r.label + ': ' + r.value) }
  if (rows.some((r) => r.mark === 'check')) return { tone: 'check', title: 'Sell with a note', why: rows.filter((r) => r.mark === 'check').map((r) => r.label + ': ' + r.value) }
  return { tone: 'pass', title: 'Sell', why: ['Nothing wrong found in these checks'] }
}

// The problems in a set of readings, worst first: the tinted list at the bottom of a report.
export const faultsOf = (rows) => ['fail', 'check'].flatMap((m) => (rows || []).filter((r) => r.mark === m))
