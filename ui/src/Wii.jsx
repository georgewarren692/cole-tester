// Wii Remotes (and Wii Remote Plus), with whatever is plugged in: Nunchuk, Classic Controller, guitar, drums,
// DJ turntable. Also the Balance Board, which connects by Bluetooth like a Wii Remote.
import { picked } from './Ask.jsx'
import { useEffect, useRef, useState } from 'react'
import InputTest, { Waiting } from './InputTest.jsx'
import Icon from './Icon.jsx'
import { DrumArt, GuitarArt } from './Instruments.jsx'
import { openHid, watchHid } from './hid.js'
import { EXT_NAMES, startWiimote, WII } from './wii.js'

const REMOTE = [
  ['up', 'Up'], ['down', 'Down'], ['left', 'Left'], ['right', 'Right'], ['a', 'A'], ['b', 'B (trigger)'],
  ['one', '1'], ['two', '2'], ['minus', 'Minus'], ['home', 'Home'], ['plus', 'Plus'],
]
const EXTRA = {
  nunchuk: [['n.c', 'Nunchuk C'], ['n.z', 'Nunchuk Z'], ['n.stick', 'Nunchuk stick'], ['n.motion', 'Nunchuk motion']],
  classic: [['c.a', 'A'], ['c.b', 'B'], ['c.x', 'X'], ['c.y', 'Y'], ['c.l', 'L'], ['c.r', 'R'], ['c.zl', 'ZL'], ['c.zr', 'ZR'],
    ['c.dup', 'D-pad up'], ['c.ddown', 'D-pad down'], ['c.dleft', 'D-pad left'], ['c.dright', 'D-pad right'],
    ['c.minus', 'Minus'], ['c.home', 'Home'], ['c.plus', 'Plus'], ['c.lstick', 'Left stick'], ['c.rstick', 'Right stick']],
  guitar: [['g.green', 'Green fret'], ['g.red', 'Red fret'], ['g.yellow', 'Yellow fret'], ['g.blue', 'Blue fret'], ['g.orange', 'Orange fret'],
    ['g.up', 'Strum up'], ['g.down', 'Strum down'], ['g.whammy', 'Whammy bar'], ['g.plus', 'Plus'], ['g.minus', 'Minus'], ['g.stick', 'Stick']],
  drums: [['d.red', 'Red pad'], ['d.yellow', 'Yellow cymbal'], ['d.blue', 'Blue pad'], ['d.orange', 'Orange cymbal'], ['d.green', 'Green pad'],
    ['d.kick', 'Kick pedal'], ['d.plus', 'Plus'], ['d.minus', 'Minus']],
  dj: [['j.lgreen', 'Left green'], ['j.lred', 'Left red'], ['j.lblue', 'Left blue'], ['j.rgreen', 'Right green'], ['j.rred', 'Right red'], ['j.rblue', 'Right blue'],
    ['j.euphoria', 'Euphoria'], ['j.lturn', 'Left turntable'], ['j.rturn', 'Right turntable'], ['j.xfade', 'Crossfader'], ['j.effect', 'Effect dial'], ['j.plus', 'Plus'], ['j.minus', 'Minus']],
  board: [['tl', 'Front left sensor'], ['tr', 'Front right sensor'], ['bl', 'Back left sensor'], ['br', 'Back right sensor'], ['a', 'Power button']],
}

export default function Wii() {
  const [w, setW] = useState(null)
  const [st, setSt] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [seen, setSeen] = useState(new Set())
  const [confirm, setConfirm] = useState({})
  const ranges = useRef({})
  const remote = useRef(null)

  const connect = async (ask) => {
    setError(''); setBusy(true)
    try {
      const dev = await openHid(WII, ask)
      if (!dev) { setBusy(false); return }
      remote.current?.close()
      setSeen(new Set()); setConfirm({}); ranges.current = {}
      const r = await startWiimote(dev, setSt)
      remote.current = r
      setW(r)
    } catch (e) { setError(ask ? "Couldn't talk to it: " + e.message + '. Turn it off and on (press 1 and 2), then try again.' : '') }
    setBusy(false)
  }
  useEffect(() => {
    connect(false)
    const stop = watchHid(WII, (type) => { if (type === 'connect') connect(false); else { remote.current = null; setW(null); setSt(null) } })
    return () => { stop(); remote.current?.close() }
  }, [])

  // Each report: mark whatever is being used as tested.
  useEffect(() => {
    if (!st) return
    const add = []
    const grow = (k, v) => { if (!Number.isFinite(v)) return 0; const r = (ranges.current[k] ||= { lo: v, hi: v }); r.lo = Math.min(r.lo, v); r.hi = Math.max(r.hi, v); return r.hi - r.lo }
    const isBoard = st.ext === 'board'
    for (const [k] of REMOTE) if (st.buttons[k]) add.push(k)
    if (!isBoard) {
      if (Math.min(grow('ax', st.accel[0]), grow('ay', st.accel[1]), grow('az', st.accel[2])) > 40) add.push('motion')
      if (st.ir.length) add.push('ir')
    }
    const e = st.ex || {}
    if (st.ext === 'nunchuk') {
      if (e.c) add.push('n.c'); if (e.z) add.push('n.z')
      if (grow('nx', e.sx) > 1.3 && grow('ny', e.sy) > 1.3) add.push('n.stick')
      if (Math.min(grow('nax', e.ax), grow('nay', e.ay), grow('naz', e.az)) > 40) add.push('n.motion')
    } else if (st.ext === 'classic') {
      for (const k of ['a', 'b', 'x', 'y', 'l', 'r', 'zl', 'zr', 'dup', 'ddown', 'dleft', 'dright', 'minus', 'home', 'plus']) if (e[k]) add.push('c.' + k)
      if (grow('lx', e.lx) > 1.4 && grow('ly', e.ly) > 1.4) add.push('c.lstick')
      if (grow('rx', e.rx) > 1.4 && grow('ry', e.ry) > 1.4) add.push('c.rstick')
    } else if (st.ext === 'guitar') {
      for (const k of ['green', 'red', 'yellow', 'blue', 'orange', 'up', 'down', 'plus', 'minus']) if (e[k]) add.push('g.' + k)
      if (grow('wh', e.whammy) > 0.8) add.push('g.whammy')
      if (grow('gx', e.sx) > 1.3 && grow('gy', e.sy) > 1.3) add.push('g.stick')
    } else if (st.ext === 'drums') {
      for (const k of ['red', 'yellow', 'blue', 'orange', 'green', 'kick', 'plus', 'minus']) if (e[k]) add.push('d.' + k)
    } else if (st.ext === 'dj') {
      for (const k of ['lgreen', 'lred', 'lblue', 'rgreen', 'rred', 'rblue', 'euphoria', 'plus', 'minus']) if (e[k]) add.push('j.' + k)
      if (grow('lt', e.lturn) > 0.4) add.push('j.lturn'); if (grow('rt', e.rturn) > 0.4) add.push('j.rturn')
      if (grow('xf', e.xfade) > 0.8) add.push('j.xfade'); if (grow('ef', e.effect) > 0.5) add.push('j.effect')
    } else if (isBoard) {
      const [tr, br, tl, bl] = st.kg
      if (tl > 4) add.push('tl'); if (tr > 4) add.push('tr'); if (bl > 4) add.push('bl'); if (br > 4) add.push('br')
    }
    if (add.some((k) => !seen.has(k))) setSeen((s) => new Set([...s, ...add]))
  }, [st]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!w || !st) {
    return (
      <Waiting icon={<Icon name="wii" size={30} />} title="Connect a Wii Remote or Balance Board" error={error} steps={[
        <>Open Windows <b>Settings, Bluetooth &amp; devices, Add device, Bluetooth</b>.</>,
        <>Press the red <b>SYNC</b> button (under the battery cover; on a Balance Board, next to the batteries).</>,
        <>Pick <b>Nintendo RVL-CNT-01</b> (or RVL-WBC-01 for a Balance Board). If it asks for a PIN, leave it empty and press Connect.</>,
        <>Once paired, press <b>1 and 2</b> together to wake it, then press Connect below. Plug any Nunchuk, Classic Controller, guitar or drums into it first.</>,
      ]} action={<button className="btn main" onClick={() => connect(true)} disabled={busy}>{busy ? 'Connecting…' : 'Connect'}</button>} />
    )
  }

  const isBoard = st.ext === 'board'
  const parts = isBoard ? EXTRA.board.map(([id, label]) => ({ id, label }))
    : [...REMOTE, ['motion', 'Motion sensor'], ['ir', 'Pointer camera'], ['rumble', 'Rumble'], ['lights', 'Lights'], ...(EXTRA[st.ext] || [])].map(([id, label]) => ({ id, label }))
  const allSeen = new Set([...seen, ...Object.keys(confirm).filter((k) => confirm[k] === 'pass')])
  const name = isBoard ? 'Wii Balance Board' : (st.plus ? 'Wii Remote Plus' : 'Wii Remote') + (st.ext && st.ext !== 'other' ? ' with ' + EXT_NAMES[st.ext] : '')
  const ask = (id, label, doIt) => (
    <div className="ask">
      <span>{label}</span>
      <div className="actions">
        {doIt}
        <button className={picked(confirm[id] === 'pass', 'pass')} onClick={() => setConfirm((c) => ({ ...c, [id]: 'pass' }))}>Works</button>
        <button className={picked(confirm[id] === 'fail', 'fail')} onClick={() => setConfirm((c) => ({ ...c, [id]: 'fail' }))}>Doesn't</button>
      </div>
    </div>
  )
  const total = st.kg.reduce((a, b) => a + b, 0)

  return (
    <InputTest kind="wii" name={name} parts={parts} seen={allSeen}
      picture={isBoard ? <BoardArt kg={st.kg} /> : (
        <div className="wii-art">
          <RemoteArt st={st} />
          {st.ext === 'nunchuk' && <NunchukArt e={st.ex} />}
          {st.ext === 'classic' && <ClassicArt e={st.ex} />}
          {st.ext === 'guitar' && <div className="ext-art"><GuitarArt live={(k) => !!st.ex[k === 'select' ? 'minus' : k === 'start' ? 'plus' : k]} level={(k) => (k === 'whammy' ? st.ex.whammy || 0 : 0)} hits={{}} has={(k) => k !== 'tilt'} /></div>}
          {st.ext === 'drums' && <div className="ext-art"><DrumArt live={(k) => !!st.ex[k === 'ycym' ? 'yellow' : k === 'select' ? 'minus' : k === 'start' ? 'plus' : k]} hits={{}} has={(k) => k !== 'yellow'} /></div>}
          {st.ext === 'dj' && <DjArt e={st.ex} />}
          {st.ext === 'other' && <p className="muted">Something is plugged in that COLE Tester doesn't know ({st.extId || 'no answer'}).</p>}
          <IrArt dots={st.ir} />
        </div>
      )}
      hint={isBoard ? 'Stand on each corner in turn, then press the power button.' : 'Press every button, wave it around, and point a TV remote at the front while pressing a button.'}
      live={isBoard ? <p className="big-num">{total.toFixed(1)} <small>kg</small></p> : (
        <dl className="mini-facts">
          <div><dt>Battery</dt><dd>{st.battery == null ? '…' : st.battery + '%'}{st.low ? ' (low)' : ''}</dd></div>
          <div><dt>Plugged in</dt><dd>{st.ext ? EXT_NAMES[st.ext] : 'Nothing'}</dd></div>
        </dl>
      )}
      extra={[
        !isBoard && st.battery != null && { label: 'Battery', value: st.battery + '%' + (st.low ? ', low' : ''), mark: st.low ? 'check' : '' },
        ...Object.entries(confirm).filter(([, v]) => v === 'fail').map(([k]) => ({ label: k === 'rumble' ? 'Rumble' : 'Lights', value: "Doesn't work", mark: 'fail' })),
      ].filter(Boolean)}>
      {!isBoard && (
        <section className="card">
          <h2>Check by hand</h2>
          {ask('rumble', 'Rumble', <button className="btn" onClick={() => { w.setRumble(true); setTimeout(() => w.setRumble(false), 700) }}>Buzz</button>)}
          {ask('lights', 'Lights', <button className="btn" onClick={async () => { for (const n of [1, 2, 4, 8, 15, 1]) { await w.setLeds(n); await new Promise((r) => setTimeout(r, 220)) } }}>Flash them</button>)}
          <p className="muted small">The speaker isn't tested. Check it on a Wii if it matters.</p>
        </section>
      )}
    </InputTest>
  )
}

// ── Pictures ──

const on = (v) => (v ? ' lit' : '')

function RemoteArt({ st }) {
  const b = st.buttons, roll = Math.max(-28, Math.min(28, (st.accel[0] - 128) * 1.1)), pitch = Math.max(-20, Math.min(20, (st.accel[1] - 128) * 0.6))
  return (
    <svg viewBox="0 0 140 380" className="art remote" role="img" aria-label="Wii Remote" style={{ transform: `rotate(${roll}deg) translateY(${pitch}px)` }}>
      <rect x="20" y="10" width="100" height="360" rx="34" className="r-body" />
      <g className={'r-btn' + on(b.up)}><rect x="60" y="40" width="20" height="22" rx="4" /></g>
      <g className={'r-btn' + on(b.down)}><rect x="60" y="82" width="20" height="22" rx="4" /></g>
      <g className={'r-btn' + on(b.left)}><rect x="38" y="62" width="22" height="20" rx="4" /></g>
      <g className={'r-btn' + on(b.right)}><rect x="80" y="62" width="22" height="20" rx="4" /></g>
      <rect x="60" y="62" width="20" height="20" className="r-dpad-mid" />
      <g className={'r-btn big' + on(b.a)}><circle cx="70" cy="140" r="20" /><text x="70" y="146" textAnchor="middle">A</text></g>
      <g className={'r-btn' + on(b.minus)}><circle cx="42" cy="200" r="10" /><text x="42" y="204" textAnchor="middle">−</text></g>
      <g className={'r-btn' + on(b.home)}><circle cx="70" cy="200" r="11" /><text x="70" y="204" textAnchor="middle">⌂</text></g>
      <g className={'r-btn' + on(b.plus)}><circle cx="98" cy="200" r="10" /><text x="98" y="204" textAnchor="middle">+</text></g>
      <g className={'r-btn' + on(b.one)}><circle cx="70" cy="270" r="15" /><text x="70" y="275" textAnchor="middle">1</text></g>
      <g className={'r-btn' + on(b.two)}><circle cx="70" cy="310" r="15" /><text x="70" y="315" textAnchor="middle">2</text></g>
      {b.b ? <rect x="12" y="110" width="8" height="60" rx="4" className="r-trigger lit" /> : <rect x="12" y="110" width="8" height="60" rx="4" className="r-trigger" />}
      {[0, 1, 2, 3].map((i) => <circle key={i} cx={46 + i * 16} cy="350" r="4" className={'r-led' + ((1 << i) & 15 ? '' : '')} />)}
    </svg>
  )
}

function Stick({ x, y, label }) {
  return (
    <div className="stick-view" aria-label={label}>
      <span className="stick-dot" style={{ transform: `translate(${Math.max(-1, Math.min(1, x || 0)) * 34}px, ${-Math.max(-1, Math.min(1, y || 0)) * 34}px)` }} />
    </div>
  )
}

function NunchukArt({ e }) {
  return (
    <div className="ext-art nunchuk">
      <Stick x={e.sx} y={e.sy} label="Nunchuk stick" />
      <div className="nc-btns"><span className={'pill' + on(e.c)}>C</span><span className={'pill wide' + on(e.z)}>Z</span></div>
      <p className="muted small">Nunchuk</p>
    </div>
  )
}

function ClassicArt({ e }) {
  return (
    <div className="ext-art classic">
      <div className="cl-top">{['zl', 'l', 'r', 'zr'].map((k) => <span key={k} className={'pill' + on(e[k])}>{k.toUpperCase()}</span>)}</div>
      <div className="cl-row">
        <div className="cl-dpad">{['dup', 'dleft', 'dright', 'ddown'].map((k) => <span key={k} className={k + on(e[k])} />)}</div>
        <div className="cl-mid">{['minus', 'home', 'plus'].map((k) => <span key={k} className={'dot-btn' + on(e[k])} />)}</div>
        <div className="cl-face">{['x', 'y', 'a', 'b'].map((k) => <span key={k} className={'f-' + k + on(e[k])}>{k.toUpperCase()}</span>)}</div>
      </div>
      <div className="cl-row sticks"><Stick x={e.lx} y={e.ly} label="Left stick" /><Stick x={e.rx} y={e.ry} label="Right stick" /></div>
    </div>
  )
}

function DjArt({ e }) {
  const deg = useRef({ l: 0, r: 0 })
  deg.current.l += (e.lturn || 0) * 30
  deg.current.r += (e.rturn || 0) * 30
  return (
    <div className="ext-art dj">
      <div className="dj-decks">
        <div className="deck" style={{ transform: `rotate(${deg.current.l}deg)` }}><i /></div>
        <div className="deck" style={{ transform: `rotate(${deg.current.r}deg)` }}><i /></div>
      </div>
      <div className="dj-row">
        {['lgreen', 'lred', 'lblue'].map((k) => <span key={k} className={'pill ' + k.slice(1) + on(e[k])} />)}
        <div className="xfade"><span style={{ left: `${(e.xfade || 0) * 100}%` }} /></div>
        {['rgreen', 'rred', 'rblue'].map((k) => <span key={k} className={'pill ' + k.slice(1) + on(e[k])} />)}
      </div>
      <span className={'pill euph' + on(e.euphoria)}>Euphoria</span>
    </div>
  )
}

function IrArt({ dots }) {
  return (
    <div className="ir-art" aria-label={dots.length + ' infrared dots seen'}>
      {dots.map(([x, y], i) => <span key={i} className="ir-dot" style={{ left: `${100 - (x / 1023) * 100}%`, top: `${(y / 767) * 100}%` }} />)}
      <small>Pointer camera</small>
    </div>
  )
}

function BoardArt({ kg }) {
  const [tr, br, tl, bl] = kg, total = tr + br + tl + bl || 1
  const cx = ((tr + br - tl - bl) / total) * 45, cy = ((bl + br - tl - tr) / total) * 30
  const corner = (v, x, y) => <div className="bb-corner" style={{ left: x, top: y }}><span style={{ height: Math.min(100, (v / 40) * 100) + '%' }} /><small>{v.toFixed(1)} kg</small></div>
  return (
    <div className="board" role="img" aria-label="Balance Board">
      <div className="bb-top">
        {corner(tl, '6%', '10%')}{corner(tr, '82%', '10%')}{corner(bl, '6%', '58%')}{corner(br, '82%', '58%')}
        <span className="bb-dot" style={{ transform: `translate(${cx}%, ${cy}%)`, opacity: total > 3 ? 1 : 0.25 }} />
      </div>
    </div>
  )
}
