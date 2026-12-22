// COLE Tester's screens: a side menu, and one page at a time (Home, a test, Settings).
import { useEffect, useState } from 'react'
import Icon from './Icon.jsx'
import Home from './Home.jsx'
import Devices from './Devices.jsx'
import Laptop from './Laptop.jsx'
import Settings from './Settings.jsx'
import SuiteTest from './SuiteTest.jsx'
import { byId } from './tests.js'
import { getState, TESTER } from './api.js'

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
  const open = (id) => setPage(id ? { name: 'test', id } : { name: 'home' })
  const test = page.name === 'test' ? byId[page.id] : null

  let body
  if (page.name === 'settings') body = <Settings state={state} />
  else if (test?.suite) body = <SuiteTest test={test} />
  else if (test?.id === 'laptops') body = <Laptop state={state} />
  else if (test) body = <Devices test={test} state={state} />
  else body = <Home state={state} open={open} />

  return (
    <div className="app">
      <nav className="side" aria-label="Main">
        <div className="brand">
          <span className="logo"><Icon name="check" size={18} stroke={2.6} /></span>
          <span><b>COLE Tester</b><small>Version {TESTER.version}</small></span>
        </div>
        <button className={'navlink' + (page.name !== 'settings' ? ' on' : '')} onClick={() => open(null)}><Icon name="home" />Home</button>
        <button className={'navlink' + (page.name === 'settings' ? ' on' : '')} onClick={() => setPage({ name: 'settings' })}><Icon name="settings" />Settings</button>
        <div className="status" role="status">
          <span className={'dot ' + (lost ? 'bad' : 'ok')} />
          {lost ? 'The engine has stopped. Restart COLE Tester.' : 'Ready'}
        </div>
      </nav>
      <main className="content">
        {test && (
          <div className="crumb">
            <button className="btn ghost" onClick={() => open(null)}><Icon name="back" size={16} />Home</button>
            <h1>{test.name}</h1>
          </div>
        )}
        {body}
      </main>
    </div>
  )
}
