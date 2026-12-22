// One device's readings, with buttons to copy them for a listing.
import { useState } from 'react'
import Icon from './Icon.jsx'

const WORDS = { pass: 'Fine', check: 'Check', fail: 'Problem' }

export default function Result({ d, title }) {
  const [copied, setCopied] = useState('')
  const copy = (what, text) => navigator.clipboard.writeText(text).then(() => setCopied(what), () => setCopied('fail'))
  const all = [d.name, ...d.rows.map((r) => r.label + ': ' + r.value), d.why ? "Couldn't read: " + d.why : ''].filter(Boolean).join('\n')
  return (
    <article className="card result">
      <h2>{title || d.name}</h2>
      {d.state === 'reading' && <p className="note busy"><span className="spinner" />{d.note || 'Reading it. This can take up to a minute.'}</p>}
      {d.state !== 'reading' && d.note && <p className={d.state === 'ready' ? 'muted' : 'note'}>{d.note}</p>}
      {d.rows?.length > 0 && (
        <dl className="facts">
          {d.rows.map((r, i) => (
            <div key={i} className={r.mark === 'fail' || r.mark === 'check' ? 'tint ' + r.mark : undefined}><dt>{r.label}</dt><dd>{r.mark && <span className={'tag ' + r.mark}>{WORDS[r.mark]}</span>}{r.value}</dd></div>
          ))}
        </dl>
      )}
      {d.why && <p className="muted small">Not everything could be read: {d.why}. Unlock it and press Check again.</p>}
      {d.state === 'ready' && (
        <div className="actions">
          <button className="btn main" onClick={() => copy('specs', d.specs)}><Icon name="copy" size={16} />Copy specs for a listing</button>
          <button className="btn" onClick={() => copy('all', all)}>Copy everything</button>
          <span role="status" className="muted">{copied === 'fail' ? "Couldn't copy" : copied ? 'Copied' : ''}</span>
        </div>
      )}
    </article>
  )
}
