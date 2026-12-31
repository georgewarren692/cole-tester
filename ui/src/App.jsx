// COLE Tester's screens: a side menu, and one page at a time (Home, a test, Settings).
import { useEffect, useState } from 'react'
import Icon from './Icon.jsx'
import Home from './Home.jsx'
import Devices from './Devices.jsx'
import Laptop from './Laptop.jsx'
import Settings from './Settings.jsx'
import SuiteTest from './SuiteTest.jsx'
import Drives from './Drives.jsx'
import Midi from './Midi.jsx'
import Webcam from './Webcam.jsx'
import Watch from './Watch.jsx'
import Checklist from './Checklist.jsx'
import History from './History.jsx'
import Instruments from './Instruments.jsx'
import Wii from './Wii.jsx'
import Kinect from './Kinect.jsx'
import { Buzz, Move, Portals } from './Toys.jsx'
import { StaffContext } from './Staff.jsx'
import { UpdateBanner } from './Update.jsx'
import { byId } from './tests.js'
import { LISTS } from './checklists.js'
import { get, getState, post, TESTER } from './api.js'

// useEngine asks the engine what is plugged in every 1.5 seconds.
function useEngine() {
  const [state, setState] = useState(null)
  const [lost, setLost] = useState(false)
  useEffect(() => {
    let stop = false, timer
    const tick = () => getState().then((s) => { if (!stop) { setState(s); setLost(false) } }, () => !stop && setLost(true))
      .finally(() => { if (!stop) timer = setTimeout(tick, 1500) })
    tick()
    return () => { stop = true; clearTimeout(timer) }
  }, [])
  return { state, lost }
}

export default function App() {
  const [page, setPage] = useState({ name: 'home' })
  const { state, lost } = useEngine()
  const [settings, setSettings] = useState({ staff: [], current: '' })
  useEffect(() => { get('settings').then(setSettings, () => {}) }, [])
  const saveSettings = (s) => post('settings', s).then(setSettings)
  const open = (id) => setPage(id ? { name: 'test', id } : { name: 'home' })
  const test = page.name === 'test' ? byId[page.id] : null

  let body
  if (page.name === 'settings') body = <Settings state={state} />
  else if (page.name === 'history') body = <History />
  else if (test?.id === 'drives') body = <Drives />
  else if (test?.id === 'midi') body = <Midi />
  else if (test?.id === 'watches') body = <Watch />
  else if (LISTS[test?.id]) body = <Checklist key={test.id} id={test.id} state={state} />
  else if (test?.id === 'webcam') body = <Webcam />
  else if (test?.id === 'instruments') body = <Instruments start="guitar" />
  else if (test?.id === 'mats') body = <Instruments start="mat" />
  else if (test?.id === 'wii') body = <Wii />
  else if (test?.id === 'kinect') body = <Kinect />
  else if (test?.id === 'portals') body = <Portals />
  else if (test?.id === 'buzz') body = <Buzz />
  else if (test?.id === 'move') body = <Move />
  else if (test?.suite) body = <SuiteTest test={test} />
  else if (test?.id === 'laptops') body = <Laptop state={state} />
  else if (test) body = <Devices test={test} state={state} />
  else body = <Home state={state} open={open} />

  return (
    <StaffContext.Provider value={{ settings, save: saveSettings }}>
    <div className="app">
      <nav className="side" aria-label="Main">
        <div className="brand">
          <span className="logo"><Icon name="check" size={18} stroke={2.6} /></span>
          <span><b>COLE Tester</b><small>Version {TESTER.version}</small></span>
        </div>
        <button className={'navlink' + (page.name === 'home' || page.name === 'test' ? ' on' : '')} onClick={() => open(null)}><Icon name="home" />Home</button>
        <button className={'navlink' + (page.name === 'history' ? ' on' : '')} onClick={() => setPage({ name: 'history' })}><Icon name="history" />History</button>
        <button className={'navlink' + (page.name === 'settings' ? ' on' : '')} onClick={() => setPage({ name: 'settings' })}><Icon name="settings" />Settings</button>
        <label className="who">
          <span className="muted small"><Icon name="user" size={14} /> Testing</span>
          <select value={settings.current} onChange={(e) => saveSettings({ ...settings, current: e.target.value })} aria-label="Who is testing">
            <option value="">{settings.staff.length ? 'Pick your name' : 'Add names in Settings'}</option>
            {settings.staff.map((n) => <option key={n}>{n}</option>)}
          </select>
        </label>
        <div className="status" role="status">
          <span className={'dot ' + (lost ? 'bad' : 'ok')} />
          {lost ? 'The engine has stopped. Restart COLE Tester.' : 'Ready'}
        </div>
      </nav>
      <main className="content">
        <UpdateBanner />
        {test && (
          <div className="crumb">
            <button className="btn ghost" onClick={() => open(null)}><Icon name="back" size={16} />Home</button>
            <h1>{test.name}</h1>
          </div>
        )}
        <div key={page.name + (page.id || '')} className="page-in">{body}</div>
      </main>
    </div>
    </StaffContext.Provider>
  )
}
