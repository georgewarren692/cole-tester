// Settings: linking this computer to COLE with a 6-digit code.
import { useEffect, useState } from 'react'
import { get, post } from './api.js'

export default function ColeCard() {
  const [cole, setCole] = useState(null)
  const [address, setAddress] = useState('')
  const [code, setCode] = useState('')
  const [msg, setMsg] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { get('cole').then((c) => { setCole(c); setAddress(c.address) }, (e) => setError(e.message)) }, [])
  const run = (what, body, done) => async (e) => {
    e?.preventDefault(); setBusy(true); setMsg(''); setError('')
    try { setCole(await post(what, body)); setCode(''); setMsg(done) } catch (x) { setError(x.message); get('cole').then(setCole, () => {}) }
    setBusy(false)
  }
  if (!cole) return null
  return (
    <section className="card cole-card">
      <h2>COLE</h2>
      {cole.linked ? (
        <>
          <p><span className="tag pass">Linked</span> {cole.address}</p>
          <p className="muted">Tests saved with a SKU go to COLE by themselves. IMEIs and serial numbers stay on this computer.{cole.waiting ? ` ${cole.waiting} waiting to send.` : ''}</p>
          <div className="actions">
            <button className="btn" disabled={busy} onClick={run('cole/check', {}, 'COLE answered. All good.')}>Test connection</button>
            <button className="btn ghost" disabled={busy} onClick={run('cole/unlink', {}, 'Unlinked. Tests wait here until it is linked again.')}>Unlink</button>
          </div>
        </>
      ) : (
        <form onSubmit={run('cole/link', { address, code }, 'Linked to COLE.')}>
          <p className="muted">In COLE, open Settings, COLE Tester and press <b>Temporary PC</b> or <b>Permanent PC</b>. Type the 6-digit code here.</p>
          <div className="sku-row">
            <label className="field grow"><span className="muted small">COLE's address (copy it from the browser)</span>
              <input className="search" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="http://192.168.1.10:5000" autoComplete="off" spellCheck={false} /></label>
            <label className="field"><span className="muted small">6-digit code</span>
              <input className="search code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" autoComplete="off" /></label>
            <button className="btn main" type="submit" disabled={busy || code.length !== 6 || !address.trim()}>Link</button>
          </div>
        </form>
      )}
      {msg && <p className="ok small" role="status">{msg}</p>}
      {(error || cole.problem) && <p className="note small" role="alert">{error || cole.problem}</p>}
    </section>
  )
}
