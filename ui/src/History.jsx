// Test history on this computer: search, look back at the readings, reprint, delete.
import { useEffect, useState } from 'react'
import Icon from './Icon.jsx'
import Report from './Report.jsx'
import { useReport } from './useReport.js'
import { get, post } from './api.js'

const KINDS = { phone: 'Phone', camera: 'Camera', laptop: 'Computer', drive: 'Drive', midi: 'MIDI', webcam: 'Webcam' }
const TONE = { Sell: 'pass', 'Sell with a note': 'check', "Don't sell": 'fail' }

export default function History() {
  const [list, setList] = useState(null)
  const [q, setQ] = useState('')
  const [open, setOpen] = useState('')
  const load = () => get('history').then(setList, () => setList([]))
  useEffect(() => { load() }, [])
  const [msg, setMsg] = useState('')
  const { printing, print, pdf } = useReport()
  const [which, setWhich] = useState('')
  const out = (s, how) => { setWhich(s.id); setMsg(''); how(s.name).then((r) => r?.path && setMsg('Saved to ' + r.path), (e) => setMsg(e.message)) }
  const remove = (s) => { if (confirm('Delete the test of ' + s.name + '? It can\'t be undone.')) post('history/delete', { id: s.id }).then(load) }
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  const shown = (list || []).filter((s) => words.every((w) => [s.name, s.staff, s.verdict, s.notes, ...s.rows.map((r) => r.value)].join(' ').toLowerCase().includes(w)))

  return (
    <div className="stack">
      <h1>History</h1>
      <input className="search" type="search" placeholder="Search by name, staff, serial, IMEI…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search history" />
      {list && !list.length && <section className="card"><p className="muted">No tests saved yet. Press Save at the end of a test.</p></section>}
      <section className="card history">
        {shown.map((s) => (
          <div key={s.id} className={'h-row' + (open === s.id ? ' open' : '')}>
            <button className="h-main" onClick={() => setOpen(open === s.id ? '' : s.id)} aria-expanded={open === s.id}>
              <span className="h-when">{new Date(s.when).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
              <span className="grow"><b>{s.name}</b><small className="muted">{KINDS[s.kind] || s.kind}{s.staff ? ' · ' + s.staff : ''}</small></span>
              <span className={'tag ' + (TONE[s.verdict] || '')}>{s.verdict}</span>
            </button>
            {open === s.id && (
              <div className="h-detail">
                <dl className="facts">{s.rows.map((r, i) => <div key={i} className={r.mark === 'fail' || r.mark === 'check' ? 'tint ' + r.mark : undefined}><dt>{r.label}</dt><dd>{r.mark === 'fail' || r.mark === 'check' ? <span className={'tag ' + r.mark}>{r.mark === 'fail' ? 'Problem' : 'Check'}</span> : null}{r.value}</dd></div>)}</dl>
                {s.notes && <p><b>Notes:</b> {s.notes}</p>}
                <div className="actions">
                  <button className="btn main" onClick={() => out(s, print)}><Icon name="print" size={16} />Print report</button>
                  <button className="btn" onClick={() => out(s, pdf)}><Icon name="copy" size={16} />Save as PDF</button>
                  <button className="btn ghost" onClick={() => remove(s)}><Icon name="trash" size={16} />Delete</button>
                  {which === s.id && msg && <span className="muted small" role="status">{msg}</span>}
                </div>
              </div>
            )}
            <Report test={s} printing={printing && which === s.id} />
          </div>
        ))}
      </section>
      <p className="muted small">Kept on this computer only. Never sent to COLE.</p>
    </div>
  )
}
