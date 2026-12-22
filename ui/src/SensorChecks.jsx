// Camera sensor checks from two test photos: dead pixels (lens cap on) and dust (plain white wall, small aperture).
import { useState } from 'react'
import { post } from './api.js'

const TESTS = [
  { kind: 'dead', title: 'Dead pixels', how: 'Lens cap on, ISO 100, shutter 1/60. Take a JPEG photo.' },
  { kind: 'dust', title: 'Sensor dust', how: 'Plain white wall or clear sky, f/16 to f/22, focus set to manual and blurred. Take a JPEG photo.' },
]

export default function SensorChecks({ onRows }) {
  const [res, setRes] = useState({})
  const pick = async (kind, file) => {
    if (!file) return
    setRes((r) => ({ ...r, [kind]: { busy: true } }))
    try {
      const out = await post('sensor?kind=' + kind, file)
      setRes((r) => { const n = { ...r, [kind]: out }; onRows(Object.values(n).flatMap((x) => x.rows || [])); return n })
    } catch (e) { setRes((r) => ({ ...r, [kind]: { error: e.message } })) }
  }
  return (
    <section className="card">
      <h2>Sensor checks</h2>
      <p className="muted">Take these two photos, then choose each one from the camera's card.</p>
      <div className="two">
        {TESTS.map((t) => {
          const r = res[t.kind]
          return (
            <div key={t.kind} className="sensor">
              <h3>{t.title}</h3>
              <p className="muted small">{t.how}</p>
              <label className="btn">
                Choose the photo
                <input type="file" accept=".jpg,.jpeg,image/jpeg" hidden onChange={(e) => pick(t.kind, e.target.files[0])} />
              </label>
              {r?.busy && <p className="busy"><span className="spinner" />Looking at every pixel…</p>}
              {r?.error && <p className="note">{r.error}</p>}
              {r?.rows && r.rows.map((x) => <p key={x.label}><span className={'tag ' + x.mark}>{{ pass: 'Fine', check: 'Check', fail: 'Problem' }[x.mark]}</span> {x.value}</p>)}
            </div>
          )
        })}
      </div>
    </section>
  )
}
