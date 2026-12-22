// Settings for this testing computer.
import { useEffect, useState } from 'react'
import { desktop, TESTER } from './api.js'

export default function Settings({ state }) {
  const [startup, setStartup] = useState(null)
  useEffect(() => { desktop?.getStartup().then(setStartup) }, [])
  const flip = () => desktop.setStartup(!startup).then(setStartup)
  return (
    <div className="stack narrow">
      <h1>Settings</h1>
      <section className="card">
        <h2>This computer</h2>
        {desktop ? (
          <label className="switch">
            <input type="checkbox" checked={!!startup} onChange={flip} disabled={startup === null} />
            <span><b>Start COLE Tester with Windows</b><small className="muted">Opens it when someone signs in, ready for whatever is plugged in.</small></span>
          </label>
        ) : <p className="muted">Open COLE Tester as an app to change this.</p>}
      </section>
      <section className="card">
        <h2>Tools</h2>
        <dl className="facts">
          <div><dt>iPhones and iPads</dt><dd>{state?.apple ? <span className="tag pass">Ready</span> : <span className="tag check">Install Apple Devices</span>}</dd></div>
          <div><dt>Android phones</dt><dd>{state?.android === 'ready' ? <span className="tag pass">Ready</span> : <span className="tag check">Tool not downloaded</span>}</dd></div>
          <div><dt>Cameras</dt><dd><span className="tag pass">Ready</span></dd></div>
        </dl>
      </section>
      <section className="card">
        <h2>About</h2>
        <p>COLE Tester {TESTER.version}. Everything it reads stays on this computer. Nothing is sent to COLE.</p>
      </section>
    </div>
  )
}
