// Toy portals (Skylanders, Disney Infinity, Lego Dimensions), Buzz! buzzers, and PlayStation Move and Navigation.
import { useEffect, useRef, useState } from 'react'
import InputTest, { Waiting } from './InputTest.jsx'
import Icon from './Icon.jsx'
import { openHid, watchHid } from './hid.js'
import { BUZZ, BUZZ_KEYS, buzzButtons, buzzLights, MOVE, moveBattery, moveInput, moveSet, openPortal, PORTALS, startNav } from './toys.js'

const bytes = (e) => new Uint8Array(e.data.buffer, e.data.byteOffset, e.data.byteLength)

// useHid keeps one device of a kind open: found already, when plugged in, or after Connect is pressed.
function useHid(filters, setup) {
  const [dev, setDev] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const current = useRef(null)
  const connect = async (ask) => {
    setError(''); setBusy(true)
    try {
      const d = await openHid(filters, ask)
      if (d) { current.current?.cleanup?.(); const cleanup = await setup(d); current.current = { d, cleanup }; setDev(d) }
    } catch (e) { if (ask) setError("Couldn't talk to it: " + e.message) }
    setBusy(false)
  }
  useEffect(() => {
    connect(false)
    const stop = watchHid(filters, (type) => { if (type === 'connect') connect(false); else { current.current?.cleanup?.(); current.current = null; setDev(null) } })
    return () => { stop(); current.current?.cleanup?.() }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return { dev, error, busy, connect }
}

// ── Toy portals ──
export function Portals() {
  const [portal, setPortal] = useState(null)
  const [figures, setFigures] = useState({}) // slot -> {id, at}
  const [events, setEvents] = useState([])
  const [seen, setSeen] = useState(new Set())
  const [glow, setGlow] = useState('#F5C518')
  const [answer, setAnswer] = useState(null)
  const { dev, error, busy, connect } = useHid(PORTALS, async (d) => {
    setFigures({}); setEvents([]); setSeen(new Set())
    const p = await openPortal(d, (ev) => {
      setEvents((e) => [ev, ...e].slice(0, 6))
      if (ev.type === 'added') { setFigures((f) => ({ ...f, [ev.slot]: { id: ev.id } })); setSeen((s) => new Set([...s, 'place', 'slot' + ev.slot])) }
      if (ev.type === 'read') { setFigures((f) => ({ ...f, [ev.slot]: { ...f[ev.slot], id: ev.id } })); setSeen((s) => new Set([...s, 'read'])) }
      if (ev.type === 'removed') { setFigures((f) => { const n = { ...f }; delete n[ev.slot]; return n }); setSeen((s) => new Set([...s, 'remove'])) }
    })
    setPortal(p)
    p.light(245, 197, 24).catch(() => {})
    return () => p.close()
  })
  if (!dev || !portal) {
    return <Waiting icon={<Icon name="portal" size={30} />} title="Plug in the portal" error={error} steps={[
      'Skylanders (PS3, Wii, Wii U, PS4), Disney Infinity or Lego Dimensions: plug its USB lead into this computer.',
      'Xbox portals are wireless and need their Xbox: test those on the console.',
      'Have a figure or two ready.',
    ]} action={<button className="btn main" onClick={() => connect(true)} disabled={busy}>{busy ? 'Connecting…' : 'Connect'}</button>} />
  }
  const skylanders = portal.slots === 1
  const parts = [{ id: 'lights', label: 'Lights' }, { id: 'place', label: 'Sees a figure' }, ...(skylanders ? [{ id: 'read', label: 'Reads a figure' }] : [1, 2, 3].map((n) => ({ id: 'slot' + n, label: (n === 1 ? 'Middle' : n === 2 ? 'Left' : 'Right') + ' pad' }))), { id: 'remove', label: 'Sees it taken off' }]
  const colours = [['Red', 255, 0, 0], ['Green', 0, 255, 0], ['Blue', 0, 80, 255], ['White', 255, 255, 255]]
  return (
    <InputTest kind="portal" name={portal.kind} parts={parts} seen={new Set([...seen, ...(answer === 'pass' ? ['lights'] : [])])}
      picture={
        <div className={'portal-art' + (Object.keys(figures).length ? ' has' : '')} style={{ '--glow': glow }}>
          <div className="portal-ring"><span /><span /><span /></div>
          <div className="portal-figs">{Object.entries(figures).map(([slot, f]) => <div key={slot} className="fig"><Icon name="user" size={22} /><small>{f.id != null ? 'ID ' + f.id : 'Pad ' + slot}</small></div>)}</div>
        </div>
      }
      hint={skylanders ? 'Put a figure on, wait for it to be read, then take it off.' : 'Put a figure on each pad, then take one off.'}
      live={<ul className="events">{events.map((e, i) => <li key={i}>{e.type === 'added' ? 'Figure placed' : e.type === 'read' ? 'Figure read, ID ' + e.id : 'Figure removed'}{e.slot != null && !skylanders ? ', pad ' + e.slot : ''}</li>)}</ul>}
      extra={answer === 'fail' ? [{ label: 'Lights', value: "Don't light up", mark: 'fail' }] : []}>
      <section className="card">
        <h2>Lights</h2>
        <div className="ask">
          <div className="actions">{colours.map(([n, r, g, b]) => <button key={n} className="btn" onClick={() => { setGlow(`rgb(${r},${g},${b})`); portal.light(r, g, b) }}><span className="swatch" style={{ background: `rgb(${r},${g},${b})` }} />{n}</button>)}</div>
          <div className="actions">
            <span>Does it light up?</span>
            <button className={'btn' + (answer === 'pass' ? ' main' : '')} onClick={() => setAnswer('pass')}>Yes</button>
            <button className={'btn' + (answer === 'fail' ? ' main' : '')} onClick={() => setAnswer('fail')}>No</button>
          </div>
        </div>
      </section>
    </InputTest>
  )
}

// ── Buzz! buzzers ──
const BUZZ_COLOURS = { red: '#EF4444', yellow: '#EAB308', green: '#22C55E', orange: '#F97316', blue: '#3B82F6' }
export function Buzz() {
  const [state, setState] = useState([{}, {}, {}, {}])
  const [seen, setSeen] = useState(new Set())
  const [lights, setLights] = useState([false, false, false, false])
  const [answer, setAnswer] = useState(null)
  const { dev, error, busy, connect } = useHid(BUZZ, async (d) => {
    const l = (e) => {
      const b = buzzButtons(bytes(e))
      setState(b)
      const add = []
      b.forEach((h, i) => BUZZ_KEYS.forEach((k) => h[k] && add.push(i + k)))
      if (add.length) setSeen((s) => new Set([...s, ...add]))
    }
    d.addEventListener('inputreport', l)
    return () => d.removeEventListener('inputreport', l)
  })
  const flash = async () => { for (let i = 0; i < 4; i++) { const on = [0, 1, 2, 3].map((j) => j === i); setLights(on); await buzzLights(dev, on).catch(() => {}); await new Promise((r) => setTimeout(r, 300)) } setLights([false, false, false, false]); buzzLights(dev, [false, false, false, false]).catch(() => {}) }
  if (!dev) {
    return <Waiting icon={<Icon name="buzz" size={30} />} title="Plug in the Buzz! buzzers" error={error} steps={[
      'Plug the buzzers\u2019 USB lead (or the wireless receiver) into this computer.',
      'Wireless buzzers: put batteries in and press a button on each.',
    ]} action={<button className="btn main" onClick={() => connect(true)} disabled={busy}>{busy ? 'Connecting…' : 'Connect'}</button>} />
  }
  const parts = [0, 1, 2, 3].flatMap((i) => BUZZ_KEYS.map((k) => ({ id: i + k, label: `${i + 1}: ${k}` })))
  return (
    <InputTest kind="buzz" name="Buzz! buzzers" parts={[...parts, { id: 'lights', label: 'Buzzer lights' }]} seen={new Set([...seen, ...(answer === 'pass' ? ['lights'] : [])])}
      picture={
        <div className="buzz-art">
          {state.map((h, i) => (
            <div key={i} className="buzzer">
              <span className={'buzz-red' + (h.red ? ' lit' : '') + (lights[i] ? ' glow' : '')} />
              {BUZZ_KEYS.slice(1).reverse().map((k) => <span key={k} className={'buzz-key' + (h[k] ? ' lit' : '') + (seen.has(i + k) ? ' done' : '')} style={{ '--c': BUZZ_COLOURS[k] }} />)}
              <small>{i + 1}</small>
            </div>
          ))}
        </div>
      }
      hint="Press every button on all four handsets."
      extra={answer === 'fail' ? [{ label: 'Buzzer lights', value: "Don't all light up", mark: 'fail' }] : []}>
      <section className="card">
        <div className="ask">
          <span>Buzzer lights</span>
          <div className="actions">
            <button className="btn" onClick={flash}>Light each one</button>
            <button className={'btn' + (answer === 'pass' ? ' main' : '')} onClick={() => setAnswer('pass')}>All lit</button>
            <button className={'btn' + (answer === 'fail' ? ' main' : '')} onClick={() => setAnswer('fail')}>Some didn't</button>
          </div>
        </div>
      </section>
    </InputTest>
  )
}

// ── PlayStation Move and Navigation ──
const MOVE_PARTS = [['triangle', 'Triangle'], ['circle', 'Circle'], ['cross', 'Cross'], ['square', 'Square'], ['move', 'Move button'], ['t', 'Trigger'], ['ps', 'PS'], ['select', 'Select'], ['start', 'Start'], ['motion', 'Motion sensor'], ['ball', 'Light'], ['rumble', 'Rumble']]
const NAV_PARTS = [['up', 'Up'], ['down', 'Down'], ['left', 'Left'], ['right', 'Right'], ['cross', 'Cross'], ['circle', 'Circle'], ['l1', 'L1'], ['l2', 'L2'], ['l3', 'Stick press'], ['ps', 'PS'], ['stick', 'Stick']]
export function Move() {
  const [inp, setInp] = useState(null)
  const [seen, setSeen] = useState(new Set())
  const [ball, setBall] = useState('#7C3AED')
  const [confirm, setConfirm] = useState({})
  const ranges = useRef({})
  const { dev, error, busy, connect } = useHid(MOVE, async (d) => {
    const nav = d.productId === 0x042f
    setSeen(new Set()); ranges.current = {}
    if (nav) await startNav(d)
    else moveSet(d, 124, 58, 237, 0)
    const l = (e) => {
      if (e.reportId !== 0x01) return
      const i = moveInput(nav, bytes(e))
      setInp(i)
      const add = Object.entries(i).filter(([k, v]) => typeof v === 'number' && !['sx', 'sy', 'battery'].includes(k) && (k === 't' ? v > 0.9 : v === 1)).map(([k]) => k)
      const grow = (k, v) => { if (!Number.isFinite(v)) return 0; const r = (ranges.current[k] ||= { lo: v, hi: v }); r.lo = Math.min(r.lo, v); r.hi = Math.max(r.hi, v); return r.hi - r.lo }
      if (!nav && i.accel.every((v, n) => grow('a' + n, v) > 3000)) add.push('motion')
      if (nav && grow('sx', i.sx) > 1.4 && grow('sy', i.sy) > 1.4) add.push('stick')
      if (add.length) setSeen((s) => new Set([...s, ...add]))
    }
    d.addEventListener('inputreport', l)
    return () => { d.removeEventListener('inputreport', l); if (!nav) moveSet(d, 0, 0, 0, 0) }
  })
  if (!dev || !inp) {
    return <Waiting icon={<Icon name="move" size={30} />} title="Plug in the Move or Navigation controller" error={error} steps={[
      'Plug it into this computer with a mini-USB (or micro-USB for newer Move controllers) data cable.',
      'Press the PS button.',
    ]} action={<button className="btn main" onClick={() => connect(true)} disabled={busy}>{busy ? 'Connecting…' : 'Connect'}</button>} />
  }
  const nav = dev.productId === 0x042f
  const list = (nav ? NAV_PARTS : MOVE_PARTS).map(([id, label]) => ({ id, label }))
  const battery = !nav && moveBattery(inp.battery)
  const all = new Set([...seen, ...Object.keys(confirm).filter((k) => confirm[k] === 'pass')])
  const colour = (c, r, g, b) => { setBall(c); moveSet(dev, r, g, b, 0) }
  return (
    <InputTest kind="move" name={nav ? 'PlayStation Move Navigation controller' : 'PlayStation Move motion controller'} parts={list} seen={all}
      picture={nav ? <NavArt i={inp} /> : <MoveArt i={inp} ball={ball} />}
      hint="Press every button and wave it around."
      live={battery && <dl className="mini-facts"><div><dt>Battery</dt><dd>{battery}</dd></div></dl>}
      extra={[battery && { label: 'Battery', value: battery }, ...Object.entries(confirm).filter(([, v]) => v === 'fail').map(([k]) => ({ label: k === 'ball' ? 'Light' : 'Rumble', value: "Doesn't work", mark: 'fail' }))].filter(Boolean)}>
      {!nav && (
        <section className="card">
          <h2>Check by hand</h2>
          <div className="ask"><span>Light</span><div className="actions">
            {[['#EF4444', 255, 0, 0], ['#22C55E', 0, 255, 0], ['#3B82F6', 0, 0, 255]].map(([c, r, g, b]) => <button key={c} className="btn" onClick={() => colour(c, r, g, b)}><span className="swatch" style={{ background: c }} /></button>)}
            <button className={'btn' + (confirm.ball === 'pass' ? ' main' : '')} onClick={() => setConfirm((c) => ({ ...c, ball: 'pass' }))}>Works</button>
            <button className={'btn' + (confirm.ball === 'fail' ? ' main' : '')} onClick={() => setConfirm((c) => ({ ...c, ball: 'fail' }))}>Doesn't</button>
          </div></div>
          <div className="ask"><span>Rumble</span><div className="actions">
            <button className="btn" onClick={() => { moveSet(dev, 124, 58, 237, 255); setTimeout(() => moveSet(dev, 124, 58, 237, 0), 700) }}>Buzz</button>
            <button className={'btn' + (confirm.rumble === 'pass' ? ' main' : '')} onClick={() => setConfirm((c) => ({ ...c, rumble: 'pass' }))}>Works</button>
            <button className={'btn' + (confirm.rumble === 'fail' ? ' main' : '')} onClick={() => setConfirm((c) => ({ ...c, rumble: 'fail' }))}>Doesn't</button>
          </div></div>
        </section>
      )}
    </InputTest>
  )
}

const lit = (v) => (v ? ' lit' : '')
function MoveArt({ i, ball }) {
  const tilt = Math.max(-35, Math.min(35, (i.accel[0] / 4500) * 35))
  return (
    <svg viewBox="0 0 140 380" className="art remote" role="img" aria-label="Move controller" style={{ transform: `rotate(${tilt}deg)` }}>
      <circle cx="70" cy="58" r="48" className="move-ball" style={{ fill: ball, filter: `drop-shadow(0 0 18px ${ball})` }} />
      <rect x="40" y="100" width="60" height="270" rx="26" className="r-body" />
      <g className={'r-btn big' + lit(i.move)}><ellipse cx="70" cy="140" rx="20" ry="14" /></g>
      {[['triangle', 50, 185, '△'], ['circle', 90, 185, '○'], ['square', 50, 220, '□'], ['cross', 90, 220, '✕']].map(([k, x, y, t]) => <g key={k} className={'r-btn' + lit(i[k])}><circle cx={x} cy={y} r="13" /><text x={x} y={y + 5} textAnchor="middle">{t}</text></g>)}
      <g className={'r-btn' + lit(i.ps)}><circle cx="70" cy="260" r="11" /><text x="70" y="264" textAnchor="middle">PS</text></g>
      <g className={'r-btn' + lit(i.select)}><rect x="30" y="250" width="10" height="24" rx="5" /></g>
      <g className={'r-btn' + lit(i.start)}><rect x="100" y="250" width="10" height="24" rx="5" /></g>
      <rect x="100" y="140" width="10" height="70" rx="5" className="r-trigger" style={{ fill: `color-mix(in srgb, #F5C518 ${Math.round(i.t * 100)}%, #CBD2DC)` }} />
    </svg>
  )
}
function NavArt({ i }) {
  return (
    <div className="ext-art nav">
      <div className="nc-btns"><span className={'pill' + lit(i.l1)}>L1</span><span className={'pill' + lit(i.l2)}>L2</span></div>
      <div className="cl-row">
        <div className="cl-dpad">{['up', 'left', 'right', 'down'].map((k) => <span key={k} className={'d' + k + lit(i[k])} />)}</div>
        <div className="stick-view"><span className={'stick-dot' + lit(i.l3)} style={{ transform: `translate(${i.sx * 34}px, ${-i.sy * 34}px)` }} /></div>
      </div>
      <div className="nc-btns"><span className={'pill' + lit(i.cross)}>✕</span><span className={'pill' + lit(i.circle)}>○</span><span className={'pill' + lit(i.ps)}>PS</span></div>
    </div>
  )
}
