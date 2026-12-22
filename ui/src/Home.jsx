// Home: what's plugged in now, and every test.
import { useEffect, useState } from 'react'
import Icon from './Icon.jsx'
import { GROUPS, TESTS } from './tests.js'

// Controllers only show once a button has been pressed, so the browser knows someone is there.
function useControllers() {
  const [pads, setPads] = useState([])
  useEffect(() => {
    const read = () => setPads([...(navigator.getGamepads?.() || [])].filter(Boolean).map((p) => p.id.replace(/\s*\(.*$/, '')))
    const t = setInterval(read, 1000)
    window.addEventListener('gamepadconnected', read)
    window.addEventListener('gamepaddisconnected', read)
    return () => { clearInterval(t); window.removeEventListener('gamepadconnected', read); window.removeEventListener('gamepaddisconnected', read) }
  }, [])
  return pads
}

const DAY = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })

export default function Home({ state, open }) {
  const pads = useControllers()
  const found = [
    ...(state?.devices || []).map((d) => ({ key: d.id, name: d.name, note: d.state === 'ready' ? 'Read. Open to see the results' : d.note || 'Reading…', busy: d.state === 'reading', icon: d.kind === 'camera' ? 'camera' : 'phone', go: d.kind === 'camera' ? 'cameras' : 'phones' })),
    ...pads.map((n, i) => ({ key: 'pad' + i, name: n || 'Controller', note: 'Ready to test', icon: 'pad', go: 'pads' })),
  ]
  const hour = new Date().getHours()
  return (
    <div className="stack">
      <header className="hello">
        <div>
          <p className="muted">{DAY.format(new Date())}</p>
          <h1>{hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'}</h1>
        </div>
        <button className="btn" onClick={() => open('laptops')}>Check this computer</button>
      </header>

      <section className="row">
        <div className="card hero">
          <div className="rings" aria-hidden="true"><span /><span /><span /><b><Icon name="plug" size={30} /></b></div>
          <div>
            <h2>Plug something in</h2>
            <p className="muted">Phones, cameras, controllers and more. What COLE Tester finds shows here.</p>
          </div>
        </div>
        <div className="card">
          <h2 className="label">Plugged in now</h2>
          {found.length === 0 && <p className="muted empty">Nothing yet. Controllers show once you press a button on them.</p>}
          <ul className="found">
            {found.map((f) => (
              <li key={f.key}>
                <span className={'chip ' + (f.icon === 'pad' ? 'green' : f.icon === 'camera' ? 'pink' : 'blue')}><Icon name={f.icon} /></span>
                <span className="grow"><b>{f.name}</b><small className="muted">{f.note}</small></span>
                {f.busy ? <span className="spinner" aria-label="Reading" /> : <button className="btn main small" onClick={() => open(f.go)}>Open</button>}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <h2 className="what">What are you testing?</h2>
      {GROUPS.map((g, gi) => (
        <section key={g}>
          <h3 className="group">{g}</h3>
          <div className="grid">
            {TESTS.filter((t) => t.group === gi).map((t, i) => (
              <button key={t.id} className="tile" style={{ '--i': i }} onClick={() => open(t.id)}>
                <span className={'chip ' + t.tone}><Icon name={t.icon} /></span>
                <b>{t.name}</b>
                <small className="muted">{t.tip}</small>
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
