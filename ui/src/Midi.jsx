// MIDI keyboards, pad controllers and synths: every key and pad with how hard it was hit, stuck notes, knobs,
// faders, the pitch and mod wheels, and the sustain pedal. Nothing is sent to the instrument.
import { useEffect, useRef, useState } from 'react'
import SaveBar from './SaveBar.jsx'

const LOW = 21, HIGH = 108 // an 88-key piano. Smaller keyboards use part of it
const BLACK = new Set([1, 3, 6, 8, 10])
const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
const noteName = (n) => NAMES[n % 12] + (Math.floor(n / 12) - 1)
const CC_NAMES = { 1: 'Mod wheel', 7: 'Volume', 10: 'Pan', 11: 'Expression', 64: 'Sustain pedal', 66: 'Sostenuto', 67: 'Soft pedal' }

export default function Midi() {
  const [inputs, setInputs] = useState([])
  const [error, setError] = useState('')
  const [down, setDown] = useState({}) // note -> velocity, while held
  const [hit, setHit] = useState({})   // note -> softest and hardest
  const [cc, setCc] = useState({})     // controller -> value
  const [bend, setBend] = useState(null)
  const [answer, setAnswer] = useState(null)
  const held = useRef({})

  useEffect(() => {
    if (!navigator.requestMIDIAccess) { setError("MIDI isn't available here. Open COLE Tester as an app."); return }
    let access
    const onMsg = (e) => {
      const [st, a, b] = e.data, type = st & 0xf0
      if (type === 0x90 && b > 0) {
        held.current[a] = Date.now()
        setDown((d) => ({ ...d, [a]: b }))
        setHit((h) => ({ ...h, [a]: { lo: Math.min(h[a]?.lo ?? 127, b), hi: Math.max(h[a]?.hi ?? 0, b) } }))
      } else if (type === 0x80 || (type === 0x90 && b === 0)) {
        delete held.current[a]
        setDown((d) => { const n = { ...d }; delete n[a]; return n })
      } else if (type === 0xb0) setCc((c) => ({ ...c, [a]: { v: b, lo: Math.min(c[a]?.lo ?? 127, b), hi: Math.max(c[a]?.hi ?? 0, b) } }))
      else if (type === 0xe0) { const v = (b << 7) | a; setBend((p) => ({ v, lo: Math.min(p?.lo ?? 16383, v), hi: Math.max(p?.hi ?? 0, v) })) }
    }
    const wire = () => { const list = [...access.inputs.values()]; list.forEach((i) => { i.onmidimessage = onMsg }); setInputs(list.map((i) => i.name)) }
    navigator.requestMIDIAccess().then((a) => { access = a; wire(); a.onstatechange = wire }, () => setError('MIDI access was refused.'))
    return () => { if (access) { [...access.inputs.values()].forEach((i) => { i.onmidimessage = null }); access.onstatechange = null } }
  }, [])

  // A key held over 8 seconds with nothing touching it is probably stuck.
  const [now, setNow] = useState(Date.now())
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t) }, [])
  const stuck = Object.entries(held.current).filter(([, t]) => now - t > 8000).map(([n]) => +n)

  const notes = Object.keys(hit).map(Number)
  const lo = Math.min(LOW, ...notes), hi = Math.max(HIGH, ...notes)
  const keys = []
  for (let n = lo; n <= hi; n++) keys.push(n)
  const whites = keys.filter((n) => !BLACK.has(n % 12))
  const weak = notes.filter((n) => hit[n].hi < 40)

  const rows = [
    { label: 'Device', value: inputs.join(', ') || 'Not connected' },
    { label: 'Keys and pads played', value: notes.length + (notes.length ? ' (' + noteName(Math.min(...notes)) + ' to ' + noteName(Math.max(...notes)) + ')' : '') },
    weak.length ? { label: 'Weak keys', value: weak.map(noteName).join(', ') + ' only sent soft notes', mark: 'check' } : null,
    stuck.length ? { label: 'Stuck notes', value: stuck.map(noteName).join(', '), mark: 'fail' } : null,
    ...Object.entries(cc).map(([n, c]) => ({ label: CC_NAMES[n] || 'Control ' + n, value: c.lo + ' to ' + c.hi, mark: c.hi - c.lo >= 100 || n === '64' ? 'pass' : 'check' })),
    bend ? { label: 'Pitch wheel', value: bend.lo < 2000 && bend.hi > 14000 ? 'Full range' : 'Only part of its range', mark: bend.lo < 2000 && bend.hi > 14000 ? 'pass' : 'check' } : null,
    answer,
  ].filter(Boolean)

  return (
    <div className="stack">
      <section className="card">
        <h2>{inputs.length ? inputs.join(', ') : 'Plug in a MIDI keyboard or controller'}</h2>
        {error ? <p className="note">{error}</p> : !inputs.length && <p className="muted">Connect it by USB (or a MIDI to USB lead) and switch it on. It appears here straight away.</p>}
        {inputs.length > 0 && <p className="muted">Play every key and pad, soft then hard. Move every knob, fader and wheel all the way. Press the pedal.</p>}
        <div className="piano" role="img" aria-label={'Keyboard: ' + notes.length + ' keys played'}>
          {whites.map((n) => <span key={n} className={'w' + (down[n] ? ' down' : hit[n] ? ' hit' : '')} title={noteName(n)} style={down[n] ? { '--v': down[n] / 127 } : undefined} />)}
          {keys.filter((n) => BLACK.has(n % 12)).map((n) => {
            const left = whites.filter((w) => w < n).length
            return <span key={n} className={'b' + (down[n] ? ' down' : hit[n] ? ' hit' : '')} title={noteName(n)} style={{ left: `calc(${left} * (100% / ${whites.length}) - (100% / ${whites.length}) * .3)`, width: `calc(100% / ${whites.length} * .6)` }} />
          })}
        </div>
        <div className="midi-live">
          {Object.entries(down).map(([n, v]) => <span key={n} className="tag">{noteName(+n)} · {v}</span>)}
        </div>
      </section>

      {(Object.keys(cc).length > 0 || bend) && (
        <section className="card">
          <h2>Knobs, faders, wheels and pedals</h2>
          <div className="ccs">
            {bend && <div><span className="muted small">Pitch wheel</span><div className="meter"><i style={{ width: (bend.v / 16383) * 100 + '%' }} /></div></div>}
            {Object.entries(cc).map(([n, c]) => (
              <div key={n}><span className="muted small">{CC_NAMES[n] || 'Control ' + n}</span><div className="meter"><i style={{ width: (c.v / 127) * 100 + '%' }} /></div></div>
            ))}
          </div>
        </section>
      )}

      {inputs.length > 0 && (
        <section className="card">
          <h2>Does everything respond?</h2>
          <div className="actions">
            <button className="btn" onClick={() => setAnswer({ label: 'Overall', value: 'Every key, pad and control works', mark: 'pass' })}>Everything works</button>
            <button className="btn" onClick={() => setAnswer({ label: 'Overall', value: 'Some keys or controls are faulty', mark: 'fail' })}>Something's faulty</button>
          </div>
        </section>
      )}
      {inputs.length > 0 && answer && <SaveBar key={answer.mark} kind="midi" name={inputs[0]} rows={rows} />}
    </div>
  )
}
