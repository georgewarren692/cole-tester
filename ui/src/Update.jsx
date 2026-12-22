// Updates: a slim banner when a new version has downloaded, and the Updates card in Settings.
import { useEffect, useState } from 'react'
import Icon from './Icon.jsx'
import { desktop, TESTER } from './api.js'

export function useUpdate() {
  const [u, setU] = useState({ state: 'idle' })
  useEffect(() => {
    if (!desktop?.getUpdate) return
    desktop.getUpdate().then(setU, () => {})
    return desktop.onUpdate((x) => setU((old) => ({ ...old, ...x })))
  }, [])
  return u
}

export function UpdateBanner() {
  const u = useUpdate()
  if (u.state !== 'ready') return null
  return (
    <div className="update-banner" role="status">
      <span className="ub-dot" />
      <span className="grow"><b>Version {u.version} is ready.</b> Restart COLE Tester to use it. It takes a few seconds; finish any test first.</span>
      <button className="btn main" onClick={() => desktop.installUpdate()}>Restart and update</button>
    </div>
  )
}

export function UpdateCard() {
  const u = useUpdate()
  const [asked, setAsked] = useState(false)
  if (!desktop?.getUpdate) return null
  const words = {
    idle: 'Checks for a new version when it opens, and every few hours.',
    checking: 'Checking for a new version…',
    downloading: `Downloading version ${u.version}${u.pct ? ` (${u.pct}%)` : ''}…`,
    ready: `Version ${u.version} has downloaded. Restart to use it.`,
    none: 'This is the newest version.',
    error: "Couldn't check for updates. Is this computer online? " + (u.message ? '(' + u.message + ')' : ''),
  }
  return (
    <section className="card">
      <h2>Updates</h2>
      <p className="muted">You have version <b>{u.current || TESTER.version}</b>. {words[u.state] || ''}</p>
      {u.state === 'downloading' && <div className="bar" style={{ marginTop: 10 }}><span style={{ width: (u.pct || 2) + '%' }} /></div>}
      <div className="actions">
        {u.state === 'ready'
          ? <button className="btn main" onClick={() => desktop.installUpdate()}><Icon name="refresh" size={16} />Restart and update</button>
          : <button className="btn" disabled={u.state === 'checking' || u.state === 'downloading'} onClick={() => { setAsked(true); desktop.checkUpdate() }}><Icon name="refresh" size={16} />Check now</button>}
        {asked && u.state === 'idle' && <span className="muted small">Updates only work in the installed app.</span>}
      </div>
    </section>
  )
}
