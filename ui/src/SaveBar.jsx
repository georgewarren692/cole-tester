// The end of every test: the faults that will be on the report, notes, then save, print, or save a PDF.
// A test saved with a SKU is also sent to COLE, without its IMEI or serial number (engine/cole.go).
import { useState } from 'react'
import Icon from './Icon.jsx'
import Report from './Report.jsx'
import { faultsOf, post, verdict } from './api.js'
import { useHasPrinter, useReport } from './useReport.js'
import { useStaff } from './Staff.jsx'
import { ColeStatus, SkuBox, useSent } from './Sku.jsx'

export default function SaveBar({ kind, name, rows, note = '' }) {
  const { settings } = useStaff()
  const [notes, setNotes] = useState(note)
  const [sku, setSku] = useState('')
  const [saved, setSaved] = useState(null)
  const [msg, setMsg] = useState('')
  const [error, setError] = useState('')
  const { printing, print, pdf } = useReport()
  const printer = useHasPrinter()
  const sent = useSent(saved)
  const faults = faultsOf(rows)
  const now = { staff: settings.current, kind, name, verdict: verdict(rows).title, notes: notes.trim(), rows, sku: sku.trim() }
  const same = saved && JSON.stringify(saved.sent) === JSON.stringify(now) // nothing answered since it was saved

  // Saving again after a change replaces the earlier copy, here and in COLE.
  const save = async () => {
    if (same) return
    const s = await post('history', { ...now, id: saved?.id })
    setSaved({ ...s, sent: now })
  }
  const run = (then) => async () => {
    setError(''); setMsg('')
    try { await save(); await then?.() } catch (e) { setError(e.message) }
  }
  const toPdf = run(async () => { const r = await pdf(name); if (r.path) setMsg('Saved to ' + r.path) })
  const test = { ...now, when: (same && saved.when) || new Date().toISOString() }

  return (
    <section className="card savebar">
      <h2>Report</h2>
      {faults.length > 0 && (
        <div className="faults" aria-label="Faults on the report">
          {faults.map((r, i) => <p key={i} className={'fault ' + r.mark}><b>{r.label}:</b> {r.value}</p>)}
        </div>
      )}
      <SkuBox value={sku} onChange={setSku} onEnter={run()} />
      <label className="field grow">
        <span className="muted small">Notes for the report (optional)</span>
        <textarea rows={2} value={notes} maxLength={900} onChange={(e) => setNotes(e.target.value)} placeholder="For example: small scratch on the back, comes with charger" />
      </label>
      {printer === false && <p className="note small">No printer found on this computer. Save the report as a PDF (onto a USB stick, for example) and print it from another computer.</p>}
      <div className="actions">
        {same ? <span className="tag pass">Saved to history</span> : <button className="btn" onClick={run()}><Icon name="history" size={16} />{saved ? 'Save changes' : 'Save'}</button>}
        <button className={'btn' + (printer === false ? '' : ' main')} onClick={run(print)}><Icon name="print" size={16} />Print report</button>
        <button className={'btn' + (printer === false ? ' main' : '')} onClick={toPdf}><Icon name="copy" size={16} />Save as PDF</button>
        {same && <ColeStatus test={sent || saved} />}
        {!settings.current && <span className="muted small">Tip: pick who's testing at the bottom of the menu.</span>}
        {msg && <span className="ok small" role="status">{msg}</span>}
        {error && <span className="note small" role="alert">{error}</span>}
      </div>
      <Report test={test} printing={printing} />
    </section>
  )
}
