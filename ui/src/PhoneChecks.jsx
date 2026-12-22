// On-phone tests: a QR code the phone scans on the shop Wi-Fi, then each answer from the phone as it comes in.
import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import Icon from './Icon.jsx'
import { post } from './api.js'

const WORDS = { pass: 'Fine', check: 'Check', fail: 'Problem' }

export default function PhoneChecks({ device, session }) {
  const [link, setLink] = useState(null)
  const [qr, setQr] = useState('')
  const [error, setError] = useState('')
  const start = async () => {
    setError('')
    try {
      const s = await post('phonelink', { device })
      setLink(s)
      setQr(await QRCode.toDataURL(s.url, { margin: 1, width: 220, color: { dark: '#101828', light: '#FFFFFF' } }))
    } catch (e) { setError(e.message) }
  }
  const checks = session?.checks || []
  const live = link || session

  return (
    <section className="card phonechecks">
      <div className="pc-head">
        <div>
          <h2>Tests on the phone</h2>
          <p className="muted">Screen, touch, speakers, microphone, cameras, buttons, Face ID and condition. The phone shows each step.</p>
        </div>
        {!live && <button className="btn main" onClick={start}><Icon name="qr" size={16} />Show the QR code</button>}
      </div>
      {error && <p className="note" role="alert">{error}</p>}
      {link && !session?.opened && (
        <div className="pc-qr">
          <img src={qr} width="220" height="220" alt="QR code to open the phone tests" />
          <ol className="steps">
            <li>Connect the phone to the <b>shop Wi-Fi</b> (the same network as this computer).</li>
            <li>Open the camera and scan the code, then open the link.</li>
            <li>The first time on each phone, it warns the page isn't private. That's expected: it's this computer.
              <br /><span className="muted small">iPhone: Show Details, then visit this website. Android: Advanced, then Proceed.</span></li>
          </ol>
          <p className="muted small pc-url">Or type: {link.url}</p>
        </div>
      )}
      {session?.opened && !checks.length && <p className="busy"><span className="spinner" />Opened on {session.phone}. Waiting for the first answer…</p>}
      {checks.length > 0 && (
        <ol className="checks">
          {checks.map((c) => (
            <li key={c.id} className={'done ' + (c.mark || '')}>
              <span className="tick" aria-hidden="true"><Icon name="check" size={13} stroke={3.2} /></span>
              <span className="grow">{c.label}</span>
              <span className="value">{c.mark && <span className={'tag ' + c.mark}>{WORDS[c.mark]}</span>} {c.value}</span>
            </li>
          ))}
        </ol>
      )}
      {session?.done && <p className="muted small">All phone tests done{session.phone ? ' on ' + session.phone : ''}.</p>}
      {live && <div className="actions"><button className="btn ghost" onClick={start}><Icon name="refresh" size={16} />New code{session?.opened ? ' (start again)' : ''}</button></div>}
    </section>
  )
}

// rowsOf turns the phone's answers into report lines.
export const rowsOf = (session) => (session?.checks || []).map((c) => ({ label: c.label, value: c.value, mark: c.mark }))
