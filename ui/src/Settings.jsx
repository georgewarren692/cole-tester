// Settings for this testing computer.
import { useEffect, useState } from 'react'
import { desktop, TESTER } from './api.js'
import { useStaff } from './Staff.jsx'
import { UpdateCard } from './Update.jsx'
import ColeCard from './ColeCard.jsx'

export default function Settings({ state }) {
  const [startup, setStartup] = useState(null)
  useEffect(() => { desktop?.getStartup().then(setStartup) }, [])
  const flip = () => desktop.setStartup(!startup).then(setStartup)
  const { settings, save } = useStaff()
  const [name, setName] = useState('')
  const add = (e) => { e.preventDefault(); if (name.trim()) save({ ...settings, staff: [...settings.staff, name.trim()] }).then(() => setName('')) }
  const remove = (n) => save({ ...settings, staff: settings.staff.filter((x) => x !== n) })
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
      <ColeCard />
      <section className="card">
        <h2>Staff</h2>
        <p className="muted">Names to pick from at the bottom of the menu. Each saved test and report shows who tested it.</p>
        <div className="chips">{settings.staff.map((n) => <span key={n} className="name-chip">{n}<button aria-label={'Remove ' + n} onClick={() => remove(n)}>×</button></span>)}</div>
        <form className="actions" onSubmit={add}>
          <input className="search" value={name} onChange={(e) => setName(e.target.value)} placeholder="Add a name" maxLength={40} aria-label="Staff name" />
          <button className="btn" type="submit">Add</button>
        </form>
      </section>
      <section className="card">
        <h2>Tools</h2>
        <dl className="facts">
          <div><dt>iPhones and iPads</dt><dd>{state?.apple ? <span className="tag pass">Ready</span> : <span className="tag check">Install Apple Devices</span>}</dd></div>
          <div><dt>Android phones</dt><dd>{state?.android === 'ready' ? <span className="tag pass">Ready</span> : <span className="tag check">Tool not downloaded</span>}</dd></div>
          <div><dt>Cameras</dt><dd><span className="tag pass">Ready</span></dd></div>
          <div><dt>Phone tests over Wi-Fi</dt><dd>Allow COLE Tester through the Windows firewall on <b>private networks</b> when Windows asks.</dd></div>
        </dl>
      </section>
      <UpdateCard />
      <section className="card">
        <h2>About</h2>
        <p>COLE Tester {TESTER.version}. Tests saved with a SKU are sent to COLE. IMEIs and serial numbers never leave this computer.</p>
      </section>
    </div>
  )
}
