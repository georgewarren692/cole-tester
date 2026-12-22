// Save a finished test to this computer's history, and print a report (or "Microsoft Print to PDF" to save one).
// It stays on this computer: nothing goes to COLE.
import { useState } from 'react'
import Icon from './Icon.jsx'
import Report from './Report.jsx'
import { post, verdict } from './api.js'
import { useStaff } from './Staff.jsx'

export default function SaveBar({ kind, name, rows }) {
  const { settings } = useStaff()
  const [notes, setNotes] = useState('')
  const [saved, setSaved] = useState(null)
  const [error, setError] = useState('')
  const [printing, setPrinting] = useState(false)
  const v = verdict(rows)
  const test = saved || { staff: settings.current, kind, name, verdict: v.title, notes, rows, when: new Date().toISOString() }

  const save = async (andPrint) => {
    setError('')
    try {
      const s = saved || await post('history', { staff: settings.current, kind, name, verdict: v.title, notes, rows })
      setSaved(s)
      if (andPrint) print()
    } catch (e) { setError(e.message) }
  }
  const print = () => {
    setPrinting(true)
    const done = () => { setPrinting(false); window.removeEventListener('afterprint', done) }
    window.addEventListener('afterprint', done)
    requestAnimationFrame(() => requestAnimationFrame(() => window.print()))
  }

  return (
    <section className="card savebar">
      <label className="field grow">
        <span className="muted small">Notes for the report (optional)</span>
        <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} disabled={!!saved} placeholder="For example: small scratch on the back, comes with charger" />
      </label>
      <div className="actions">
        {saved ? <span className="tag pass">Saved to history</span> : <button className="btn" onClick={() => save(false)}><Icon name="history" size={16} />Save</button>}
        <button className="btn main" onClick={() => save(true)}><Icon name="print" size={16} />{saved ? 'Print report' : 'Save and print'}</button>
        {!settings.current && <span className="muted small">Tip: pick who's testing at the bottom of the menu.</span>}
        {error && <span className="note small" role="alert">{error}</span>}
      </div>
      <Report test={test} printing={printing} />
    </section>
  )
}
