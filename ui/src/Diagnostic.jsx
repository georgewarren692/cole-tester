// The animated diagnostic for one phone, camera or computer: a picture of it being scanned, each check ticking off
// in turn, the key reading as a gauge, a suggested verdict, then every reading with copy buttons.
//
// The engine reads a device in one go. While it reads, the checks spin. When the answers arrive they tick off one
// after another (a short stagger, so staff can follow), each with the real result.
import { useEffect, useState } from 'react'
import Icon from './Icon.jsx'
import Result from './Result.jsx'
import SaveBar from './SaveBar.jsx'
import { verdict } from './api.js'

// The checks each kind goes through, by the label the engine gives each reading.
const PLAN = {
  apple: ['Model', 'Storage', 'Screen size', 'Resolution', 'Software', 'Battery health', 'Charge cycles', 'Find My', 'Activation', 'Managed'],
  android: ['Model', 'Storage', 'RAM', 'Screen size', 'Resolution', 'Software', 'Security update', 'Battery health', 'Charge cycles', 'Accounts', 'Managed', 'System software'],
  camera: ['Camera', 'Shutter count', 'Photo taken'],
  laptop: ['Processor', 'RAM', 'Storage', 'Drive health', 'Screen size', 'Resolution', 'Software', 'Windows activated', 'Battery', 'Missing drivers', 'Blue screens, last 30 days'],
}
const STEP_MS = 260

// The checks to show: the plan, plus anything extra the device gave, minus plan items it doesn't have once read.
// Checks every device of its kind must have; a missing one is shown as not read. The rest only appear when found.
const MUST = { apple: ['Model', 'Software', 'Battery health', 'Find My'], android: ['Model', 'Software', 'Accounts'],
  camera: ['Camera', 'Shutter count'], laptop: ['Processor', 'RAM', 'Storage', 'Software', 'Battery'] }

function planOf(d) {
  if (d.kind !== 'phone') return d.kind
  return d.id.startsWith('android:') ? 'android' : 'apple'
}

function checksFor(d) {
  const plan = PLAN[planOf(d)] || []
  if (d.state !== 'ready') return (MUST[planOf(d)] || plan).map((label) => ({ label }))
  const rows = d.rows || []
  const seen = new Set(rows.map((r) => r.label))
  return rows.filter((r) => !/^(Serial number|IMEI|Model number)$/.test(r.label))
    .sort((a, b) => (plan.indexOf(a.label) + 99) % 99 - (plan.indexOf(b.label) + 99) % 99)
    .concat((MUST[planOf(d)] || []).filter((l) => !seen.has(l)).map((label) => ({ label, value: "Couldn't be read", mark: 'check' })))
}

// How many checks have ticked off so far: counts up once the readings arrive.
function useReveal(total, ready) {
  const [shown, setShown] = useState(0)
  useEffect(() => {
    if (!ready) { setShown(0); return }
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { setShown(total); return }
    let n = 0
    const t = setInterval(() => { n++; setShown(n); if (n >= total) clearInterval(t) }, STEP_MS)
    return () => clearInterval(t)
  }, [total, ready])
  return shown
}

// The headline number: battery for phones and laptops, shutter count for cameras.
function headline(d) {
  const find = (label) => (d.rows || []).find((r) => r.label === label)
  if (d.kind === 'camera') {
    const r = find('Shutter count'), n = r && /^[\d,]+/.exec(r.value)
    return { kind: 'count', label: 'Shutter count', value: n ? n[0] : '—', note: n ? 'From the newest photo' : (r?.value || 'Waiting for a photo'), mark: r?.mark }
  }
  const r = find(d.kind === 'laptop' ? 'Battery' : 'Battery health'), n = r && /(\d+)%/.exec(r.value)
  return { kind: 'gauge', label: 'Battery health', pct: n ? +n[1] : null, note: n ? (find('Charge cycles') ? find('Charge cycles').value + ' charge cycles' : r.value) : (r?.value || 'Not given over the cable'), mark: r?.mark }
}

const PICTURE = { phone: 'phone', camera: 'camera', laptop: 'laptop' }

// extra: readings from other tests (on the phone, sensor photos), added to the verdict, the readings and the report.
// children: those tests' own panels, shown once the diagnostic is done.
export default function Diagnostic({ d: raw, extra = [], children }) {
  // A later answer with the same label (the battery figure from Settings) replaces the device's own line; the rest
  // are added after. The ticking list keeps its length, so its animation doesn't start again.
  const d = { ...raw, rows: (raw.rows || []).map((r) => extra.find((x) => x.label === r.label) || r) }
  extra = extra.filter((r) => !(raw.rows || []).some((x) => x.label === r.label))
  const ready = d.state === 'ready'
  const all = [...(d.rows || []), ...extra]
  const merged = { ...d, rows: all }
  const checks = checksFor(d) // the cable reading only, so staff entries don't restart the animation
  const shown = useReveal(checks.length, ready)
  const done = ready && shown >= checks.length
  const v = verdict(all)
  const h = headline(merged)
  const progress = !ready ? null : Math.round((Math.min(shown, checks.length) / Math.max(1, checks.length)) * 100)

  if (d.state === 'action' || d.state === 'error') {
    return (
      <article className="card diag-wait">
        <div className={'device ' + PICTURE[d.kind] + ' waiting'} aria-hidden="true"><Icon name={PICTURE[d.kind]} size={44} stroke={1.6} /></div>
        <div><h2>{d.name}</h2><p className="note">{d.note}</p></div>
      </article>
    )
  }

  return (
    <article className="diag">
      <div className="diag-head card">
        <div className={'device ' + PICTURE[d.kind] + (done ? ' done' : ' scanning')} aria-hidden="true">
          <Icon name={PICTURE[d.kind]} size={56} stroke={1.5} />
          {!done && <span className="scanline" />}
          {done && <span className="donemark"><Icon name="check" size={18} stroke={3} /></span>}
        </div>
        <div className="grow">
          <p className="muted small">{done ? 'Diagnostic complete' : ready ? 'Checking results…' : 'Reading it. This can take up to a minute.'}</p>
          <h2 className="big">{d.name}</h2>
          <div className="bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress ?? undefined} aria-label="Diagnostic progress">
            <span className={ready ? '' : 'indeterminate'} style={ready ? { width: progress + '%' } : undefined} />
          </div>
        </div>
      </div>

      <div className="diag-body">
        <section className="card" aria-labelledby={'checks-' + d.id}>
          <h2 id={'checks-' + d.id}>Checks</h2>
          <ol className="checks">
            {checks.map((c, i) => {
              const state = !ready ? 'running' : i < shown ? 'done' : i === shown ? 'running' : 'todo'
              return (
                <li key={c.label} className={state + (state === 'done' && c.mark ? ' ' + c.mark : '')}>
                  <span className="tick" aria-hidden="true">{state === 'done' ? <Icon name="check" size={13} stroke={3.2} /> : state === 'running' ? <span className="spinner tiny" /> : null}</span>
                  <span className="grow">{c.label}</span>
                  <span className="value">{state === 'done' ? c.value : state === 'running' ? 'Checking…' : ''}</span>
                </li>
              )
            })}
          </ol>
        </section>

        <div className="stack side-col">
          <section className="card headline">
            {h.kind === 'gauge' ? (
              <svg width="128" height="128" viewBox="0 0 120 120" role="img" aria-label={h.pct == null ? 'Battery health not known yet' : 'Battery health ' + h.pct + ' percent'}>
                <circle cx="60" cy="60" r="48" fill="none" stroke="#EEF0F3" strokeWidth="11" />
                <circle className={'gauge ' + (h.mark || 'pass')} cx="60" cy="60" r="48" fill="none" strokeWidth="11" strokeLinecap="round"
                  strokeDasharray="302" strokeDashoffset={done && h.pct != null ? 302 - (302 * h.pct) / 100 : 302} transform="rotate(-90 60 60)" />
                <text x="60" y="66" textAnchor="middle" className="gauge-text">{done && h.pct != null ? h.pct + '%' : '—'}</text>
              </svg>
            ) : (
              <div className={'count ' + (done ? 'in' : '')} aria-live="polite">{done ? h.value : '—'}</div>
            )}
            <div>
              <p className="muted small">{h.label}</p>
              <p className="headline-note">{done ? h.note : 'Waiting for the reading…'}</p>
            </div>
          </section>

          <section className={'card verdict ' + (done ? v.tone : 'pending')} aria-live="polite">
            <p className="muted small">Suggested</p>
            <h2>{done ? v.title : 'Waiting for the checks'}</h2>
            {done && <ul>{v.why.slice(0, 6).map((w) => <li key={w}>{w}</li>)}</ul>}
            {done && d.kind === 'phone' && <p className="muted small">Stolen, blacklisted or on finance isn't checked. Run your usual check.</p>}
          </section>
        </div>
      </div>

      {done && children}
      {done && <Result d={{ ...d, rows: all }} title="All readings" />}
      {done && <SaveBar kind={d.kind} name={d.name} rows={all} />}
    </article>
  )
}
