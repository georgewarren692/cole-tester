// iPhone battery health, as Settings shows it: the only exact figure (Apple's readings over the cable can be a few
// percent off). Staff read Maximum Capacity off the phone and type it here.
import { useState } from 'react'

export function batteryRows(b) {
  if (!b) return []
  if (b.none) return [{ label: 'Battery health', value: "This iPad doesn't show it", mark: '' }]
  if (!(b.pct >= 1 && b.pct <= 100)) return []
  const service = b.status === 'service', unknown = b.status === 'unknown'
  const rows = [{ label: 'Battery health', value: `${b.pct}% (from Settings)` + (service ? '. Settings says service recommended' : ''), mark: service || b.pct < 80 ? 'check' : 'pass' }]
  if (unknown) rows.push({ label: 'Battery part', value: 'Settings says "Unknown part": not a genuine Apple battery, or fitted without Apple\u2019s tools', mark: 'check' })
  return rows
}

export default function BatteryEntry({ d, value, onChange }) {
  const [text, setText] = useState(value?.pct ? String(value.pct) : '')
  const v = value || {}
  const set = (o) => onChange({ ...v, ...o })
  const ipad = /ipad/i.test(d.name)
  const far = v.pct && d.estimate && Math.abs(v.pct - d.estimate) > 8
  return (
    <section className="card battery-entry">
      <div className="be-head">
        <div>
          <h2>Battery health from Settings</h2>
          <p className="muted">On the {ipad ? 'iPad' : 'iPhone'}: <b>Settings, Battery, Battery Health</b>. Type the <b>Maximum Capacity</b>.</p>
        </div>
        <label className="be-input">
          <input inputMode="numeric" maxLength={3} value={text} placeholder="––" aria-label="Maximum Capacity in percent"
            onChange={(e) => { const t = e.target.value.replace(/\D/g, '').slice(0, 3); setText(t); set({ pct: t ? Math.min(100, +t) : null, none: false }) }} />
          <span>%</span>
        </label>
      </div>
      <div className="be-status">
        <span className="muted small">It also says:</span>
        {[['normal', 'Nothing else'], ['service', 'Service recommended'], ['unknown', 'Unknown part']].map(([k, l]) => (
          <button key={k} className={'pill-btn' + ((v.status || 'normal') === k ? ' on ' + k : '')} onClick={() => set({ status: k })}>{l}</button>
        ))}
        {ipad && <button className={'pill-btn' + (v.none ? ' on' : '')} onClick={() => { setText(''); set({ none: !v.none, pct: null }) }}>This iPad doesn't show it</button>}
      </div>
      {d.estimate > 0 && <p className={'small ' + (far ? 'note' : 'muted')}>COLE Tester's own reading is about {d.estimate}%.{far ? ' That\u2019s quite different from what you typed: check the number in Settings again.' : ' Settings is the one that counts.'}</p>}
    </section>
  )
}
