// Check this computer: run on a laptop being tested, or on the testing computer itself.
import Diagnostic from './Diagnostic.jsx'
import { act } from './api.js'

export default function Laptop({ state }) {
  const me = state?.laptop
  return (
    <div className="stack">
      {me ? <Diagnostic key={me.state === 'reading' ? 'r' : 'd'} d={me} /> : (
        <section className="card">
          <h2>Check this computer</h2>
          <p className="muted">Reads its processor, memory, storage, Windows version, battery, drive health, missing drivers and crashes. It only reads, and changes nothing.</p>
          <p className="muted">To check a laptop you're buying, run COLE Tester on that laptop.</p>
        </section>
      )}
      {me?.state !== 'reading' && (
        <div className="actions"><button className={'btn' + (me ? '' : ' main')} onClick={() => act('laptop')}>{me ? 'Check again' : 'Check this computer'}</button></div>
      )}
    </div>
  )
}
