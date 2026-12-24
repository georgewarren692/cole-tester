// Check this computer: the spec read, then a full hands-on test of every part, into one report.
import { useState } from 'react'
import Diagnostic from './Diagnostic.jsx'
import LaptopChecks from './LaptopChecks.jsx'
import { act } from './api.js'

export default function Laptop({ state }) {
  const me = state?.laptop
  const [rows, setRows] = useState([])
  const has = (label) => me?.rows?.find((r) => r.label === label)?.value
  return (
    <div className="stack">
      {me ? (
        <Diagnostic key={me.state === 'reading' ? 'r' : 'd'} d={me} extra={me.state === 'ready' ? rows : []}>
          <LaptopChecks onRows={setRows} battery={has('Battery') !== 'None found'} cards={(has('Graphics') || '').split(', ').filter(Boolean).length} />
        </Diagnostic>
      ) : (
        <section className="card">
          <h2>Check this computer</h2>
          <p className="muted">First it reads the processor, memory, storage, Windows version, battery, drive health, serial number and crashes. Then you test the screen, keyboard, trackpad, speakers, webcam, graphics, fan, ports and more — it all goes in one report.</p>
          <p className="muted">To check a laptop you're buying, run COLE Tester on that laptop.</p>
        </section>
      )}
      {me?.state !== 'reading' && (
        <div className="actions"><button className={'btn' + (me ? '' : ' main')} onClick={() => act('laptop')}>{me ? 'Check again' : 'Check this computer'}</button></div>
      )}
    </div>
  )
}
