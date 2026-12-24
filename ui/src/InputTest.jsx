// The common layout for the hands-on tests: the animated picture on the left, a ring that fills as each part is
// tried, chips that pop as they tick off, then the verdict and Save. A part is "tested" once it has been used.
import { picked } from './Ask.jsx'
import { useState } from 'react'
import SaveBar from './SaveBar.jsx'
import { verdict } from './api.js'

export function Ring({ done, total, size = 132 }) {
  const r = size / 2 - 10, c = 2 * Math.PI * r, pct = total ? done / total : 0
  return (
    <svg className="ring" width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${done} of ${total} tested`}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#EEF0F3" strokeWidth="10" />
      <circle className={'ring-fill' + (pct >= 1 ? ' full' : '')} cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth="10" strokeLinecap="round"
        strokeDasharray={c} strokeDashoffset={c * (1 - pct)} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      <text x="50%" y="49%" textAnchor="middle" className="ring-num">{done}</text>
      <text x="50%" y="64%" textAnchor="middle" className="ring-of">of {total}</text>
    </svg>
  )
}

// parts: [{id, label}]. seen: a Set of ids used. extra: more report lines (battery, figures read…).
export default function InputTest({ kind, name, parts, seen, extra = [], picture, live, hint, children }) {
  const [answer, setAnswer] = useState(null)
  const done = parts.filter((p) => seen.has(p.id)).length
  const missing = parts.filter((p) => !seen.has(p.id))
  const rows = [
    { label: 'Device', value: name },
    { label: 'Parts tested', value: `${done} of ${parts.length}`, mark: missing.length ? '' : 'pass' },
    missing.length ? { label: 'Not tried', value: missing.map((p) => p.label).join(', '), mark: 'check' } : null,
    ...extra,
    answer,
  ].filter(Boolean)
  const v = verdict(rows)

  return (
    <div className="stack">
      <section className="card it">
        <div className="it-picture">{picture}</div>
        <div className="it-side">
          <Ring done={done} total={parts.length} />
          <p className="it-hint">{done === parts.length ? 'Everything has been tried.' : hint}</p>
          {live && <div className="it-live" aria-live="polite">{live}</div>}
        </div>
      </section>
      <section className="card">
        <div className="chips-row">
          {parts.map((p) => <span key={p.id} className={'part' + (seen.has(p.id) ? ' on' : '')}>{seen.has(p.id) && <i aria-hidden="true">✓</i>}{p.label}</span>)}
        </div>
      </section>
      {children}
      <section className={'card verdict ' + v.tone}>
        <p className="muted small">Suggested</p>
        <h2>{v.title}</h2>
        <div className="actions">
          <button className={picked(answer?.mark === 'pass', 'pass')} onClick={() => setAnswer({ label: 'Staff check', value: 'Everything works', mark: 'pass' })}>Everything works</button>
          <button className={picked(answer?.mark === 'check', 'check')} onClick={() => setAnswer({ label: 'Staff check', value: 'Works, with a small fault', mark: 'check' })}>Small fault</button>
          <button className={picked(answer?.mark === 'fail', 'fail')} onClick={() => setAnswer({ label: 'Staff check', value: 'Something is broken', mark: 'fail' })}>Something's broken</button>
        </div>
      </section>
      {(answer || done === parts.length) && <SaveBar kind={kind} name={name} rows={rows} />}
    </div>
  )
}

// Waiting for a device: an animated placeholder and the steps to connect it.
export function Waiting({ icon, title, steps, action, error }) {
  return (
    <section className="card waiting-card">
      <div className="pulse-dot" aria-hidden="true">{icon}</div>
      <div className="grow">
        <h2>{title}</h2>
        <ol className="steps">{steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
        {error && <p className="note" role="alert">{error}</p>}
        {action && <div className="actions">{action}</div>}
      </div>
    </section>
  )
}
