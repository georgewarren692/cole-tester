// IMEI, typed in by staff. Android never gives it over the cable (blocked since Android 10), so this is the only way.
// A valid IMEI is 15 digits and passes the Luhn check, which catches most typing slips.
import { useState } from 'react'

export function luhnOK(digits) {
  if (!/^\d{15}$/.test(digits)) return false
  let sum = 0
  for (let i = 0; i < 15; i++) {
    let n = +digits[i]
    if (i % 2 === 1) { n *= 2; if (n > 9) n -= 9 }
    sum += n
  }
  return sum % 10 === 0
}

export function imeiRows(v) {
  if (!v || !v.imei) return []
  const ok = luhnOK(v.imei)
  const rows = [{ label: 'IMEI', value: v.imei, mark: ok ? '' : 'check' }]
  if (!ok) rows[0].value += ' (check this — it doesn\u2019t look like a valid IMEI)'
  if (v.imei2) rows.push({ label: 'IMEI 2', value: v.imei2 + (luhnOK(v.imei2) ? '' : ' (check this)'), mark: luhnOK(v.imei2) ? '' : 'check' })
  return rows
}

export default function ImeiEntry({ value, onChange }) {
  const v = value || {}
  const [dual, setDual] = useState(!!v.imei2)
  const field = (key, label) => {
    const text = v[key] || '', ok = !text || luhnOK(text)
    return (
      <label className="field">
        <span className="muted small">{label}</span>
        <input className={'imei-input' + (ok ? '' : ' bad')} inputMode="numeric" maxLength={17} value={text} placeholder="15 digits"
          aria-label={label} onChange={(e) => onChange({ ...v, [key]: e.target.value.replace(/\D/g, '').slice(0, 15) })} />
        {text && !ok && <span className="note small">Doesn't look valid — 15 digits, check for a typo</span>}
        {text && ok && <span className="muted small ok">Looks valid</span>}
      </label>
    )
  }
  return (
    <section className="card">
      <h2>IMEI</h2>
      <p className="muted">Android doesn't give the IMEI over the cable. On the phone, dial <b>*#06#</b> (or Settings, About phone), and type it in. It's also on the box and the SIM tray.</p>
      <div className="two">
        {field('imei', dual ? 'IMEI 1' : 'IMEI')}
        {dual && field('imei2', 'IMEI 2')}
      </div>
      {!dual && <button className="btn ghost small-btn2" onClick={() => setDual(true)}>This is a dual-SIM phone</button>}
    </section>
  )
}
