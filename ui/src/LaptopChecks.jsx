// The hands-on part of the computer test: everything the spec read can't tell you. It runs on the machine being
// tested, so each check uses that computer's own screen, keys and so on. Every answer, dead part and note becomes a
// line in the report.
import { useEffect, useRef, useState } from 'react'
import Ask, { lineOf } from './Ask.jsx'
import FullColour from './FullColour.jsx'
import StressTest from './StressTest.jsx'

// Every line it can add, in report order.
const LINES = [['screen', 'Screen'], ['keyboard', 'Keyboard'], ['pointer', 'Trackpad / mouse'], ['speakers', 'Speakers'], ['webcam', 'Webcam'], ['mic', 'Microphone'],
  ['charge', 'Charging'], ['stress-cpu', 'Processor stress test'], ['stress-gpu', 'Graphics stress test'], ['stress-mem', 'Memory stress test'], ['gpuview', 'Graphics picture'], ['fan', 'Fan and heat'],
  ['usb', 'USB ports'], ['hdmi', 'HDMI / display out'], ['jack', 'Headphone socket'], ['card', 'SD card reader'], ['eth', 'Ethernet socket'], ['wifi', 'Wi-Fi'], ['bt', 'Bluetooth'], ['hinge', 'Hinge and lid'], ['body', 'Casing and condition']]

export function laptopRows(res, skip = []) {
  const rows = LINES.map(([id, label]) => lineOf(label, res[id])).filter(Boolean)
  const missed = LINES.filter(([id]) => !skip.includes(id) && !lineOf('', res[id])).map(([, l]) => l)
  return rows.length && missed.length ? [...rows, { label: 'Not tested', value: missed.join(', '), mark: '' }] : rows
}

export default function LaptopChecks({ onRows, battery, cards }) {
  const [res, setRes] = useState({})
  const set = (id, row) => setRes((r) => ({ ...r, [id]: row }))
  useEffect(() => { onRows(laptopRows(res, battery ? [] : ['charge'])) }, [res, battery])
  const ask = (id, label, options) => <Ask label={label} options={options} row={res[id]} onPick={(r) => set(id, r)} />
  const guided = (id, label) => ask(id, label, [['Works', 'pass', 'Works'], ['Loose or cuts out', 'check', 'Loose or cuts out'], ['Not working', 'fail', 'Not working'], ['Not fitted', '', 'Not fitted']])

  return (
    <>
      <section className="card">
        <h2>Test the parts</h2>
        <p className="muted">Run these on this computer. Pick an answer for each, and add a note if something's wrong. Faults and notes are listed at the bottom of the report.</p>
      </section>
      <ScreenCheck>{ask('screen', 'How did it look?', [['Perfect', 'pass', 'Clear on every colour'], ['A few marks', 'check', 'Minor marks'], ['Dead pixels, lines or patches', 'fail', 'Dead pixels, lines or uneven backlight']])}</ScreenCheck>
      <KeyboardCheck row={res.keyboard} onRow={(r) => set('keyboard', r)} />
      <PointerCheck row={res.pointer} onRow={(r) => set('pointer', r)} />
      <SpeakerCheck>{ask('speakers', 'Both sides clear?', [['Both clear', 'pass', 'Both sides clear'], ['Quiet or crackly', 'check', 'Quiet or crackly'], ['Left is dead', 'fail', 'Left speaker is dead'], ['Right is dead', 'fail', 'Right speaker is dead'], ['No sound', 'fail', 'No sound']])}</SpeakerCheck>
      <MediaCheck>
        {ask('webcam', 'Webcam picture', [['Clear', 'pass', 'Clear'], ['Blurry or marks', 'check', 'Blurry or marks'], ['No picture', 'fail', 'No picture'], ['Not fitted', '', 'Not fitted']])}
        {ask('mic', 'Microphone', [['Picks up sound', 'pass', 'Works'], ['Quiet or crackly', 'check', 'Quiet or crackly'], ['Nothing', 'fail', 'No sound'], ['Not fitted', '', 'Not fitted']])}
      </MediaCheck>
      {battery && <ChargeCheck>{ask('charge', 'Does it charge?', [['Charges, firm', 'pass', 'Charges'], ['Loose or cuts out', 'check', 'Charging port is loose or cuts out'], ['Won’t charge', 'fail', 'Won’t charge'], ['No charger to hand', '', 'Not tested, no charger']])}</ChargeCheck>}
      <StressTest res={res} set={set} cards={cards} />
      <section className="card">
        <h2>Ports</h2>
        <p className="muted small">Plug something that works into each one.</p>
        {guided('usb', 'USB ports')}{guided('hdmi', 'HDMI / display out')}{guided('jack', 'Headphone socket')}{guided('card', 'SD card reader')}{guided('eth', 'Ethernet socket')}
      </section>
      <Wireless>{guided('wifi', 'Wi-Fi connects')}{guided('bt', 'Bluetooth pairs')}</Wireless>
      <section className="card">
        <h2>Condition</h2>
        {ask('hinge', 'Hinge and lid', [['Firm', 'pass', 'Firm'], ['Loose or stiff', 'check', 'Loose or stiff'], ['Broken', 'fail', 'Broken']])}
        {ask('body', 'Casing and condition', [['Like new', 'pass', 'Like new'], ['Light marks', 'pass', 'Light marks'], ['Scuffs or cracks', 'check', 'Scuffs or cracks'], ['Damaged', 'fail', 'Damaged']])}
      </section>
    </>
  )
}

function ScreenCheck({ children }) {
  const [on, setOn] = useState(false)
  return (
    <section className="card">
      <h2>Screen</h2>
      {on && <FullColour onDone={() => setOn(false)} />}
      <div className="card-split">
        <div className="scr-demo" aria-hidden="true"><span /><span /><span /></div>
        <div className="grow">
          <p className="muted small">Fills the whole screen with each colour, so dead pixels and backlight patches show.</p>
          <div className="actions"><button className="btn main" onClick={() => setOn(true)}>Full-screen colour test</button></div>
        </div>
      </div>
      {children}
    </section>
  )
}

// ── Keyboard ── UK layout. Keys are known by where they are, so it's right whatever Shift or Caps Lock is doing.
// It only listens while the test is running: the rest of the time keys type into the notes as normal.
const L = (s) => [...s].map((c) => ['Key' + c, c])
const KROWS = [
  [['Escape', 'Esc'], ...Array.from({ length: 12 }, (_, i) => ['F' + (i + 1), 'F' + (i + 1)]), ['Delete', 'Del']],
  [['Backquote', '`'], ...[...'1234567890'].map((c) => ['Digit' + c, c]), ['Minus', '-'], ['Equal', '='], ['Backspace', 'Backspace']],
  [['Tab', 'Tab'], ...L('QWERTYUIOP'), ['BracketLeft', '['], ['BracketRight', ']'], ['Enter', 'Enter']],
  [['CapsLock', 'Caps'], ...L('ASDFGHJKL'), ['Semicolon', ';'], ['Quote', "'"], ['Backslash', '#']],
  [['ShiftLeft', 'Left Shift'], ['IntlBackslash', '\\'], ...L('ZXCVBNM'), ['Comma', ','], ['Period', '.'], ['Slash', '/'], ['ShiftRight', 'Right Shift']],
  [['ControlLeft', 'Left Ctrl'], ['MetaLeft', 'Windows'], ['AltLeft', 'Alt'], ['Space', 'Space'], ['AltRight', 'Alt Gr'], ['ControlRight', 'Right Ctrl'], ['ArrowLeft', '←'], ['ArrowUp', '↑'], ['ArrowDown', '↓'], ['ArrowRight', '→']],
]
const NAMES = Object.fromEntries(KROWS.flat())
const SPOKEN = { '←': 'Left arrow', '↑': 'Up arrow', '↓': 'Down arrow', '→': 'Right arrow' }
const said = (code) => SPOKEN[NAMES[code]] || NAMES[code]

function KeyboardCheck({ row, onRow }) {
  const [on, setOn] = useState(false)
  const [hit, setHit] = useState({})
  const [down, setDown] = useState({})
  const [stuck, setStuck] = useState([])
  const dead = row?.dead || []
  const live = useRef(); live.current = { row, onRow }
  const hits = useRef(); hits.current = hit
  useEffect(() => {
    if (!on) return
    const held = {}
    let ctrl = 0
    const press = (e) => {
      e.preventDefault(); e.stopPropagation()
      const k = e.code
      if (!k) return
      // Windows sends a made-up left Ctrl just before Alt Gr: take it back, or a dead left Ctrl would look fine.
      if (k === 'AltRight' && ctrl && e.timeStamp - ctrl < 10) { delete held.ControlLeft; setHit((h) => { const { ControlLeft, ...rest } = h; return rest }) }
      if (k === 'ControlLeft' && !e.repeat) ctrl = hits.current.ControlLeft ? 0 : e.timeStamp
      if (!held[k]) held[k] = Date.now()
      setDown({ ...held }); setHit((h) => (h[k] ? h : { ...h, [k]: true }))
      const { row: r, onRow: put } = live.current
      if (r?.dead?.includes(said(k))) put({ ...r, dead: r.dead.filter((d) => d !== said(k)) }) // it works after all
    }
    const up = (e) => { e.preventDefault(); e.stopPropagation(); delete held[e.code]; setDown({ ...held }) }
    const clear = () => { for (const k in held) delete held[k]; setDown({}) }
    window.addEventListener('keydown', press, true); window.addEventListener('keyup', up, true); window.addEventListener('blur', clear)
    const t = setInterval(() => setStuck(Object.entries(held).filter(([, at]) => Date.now() - at > 5000).map(([k]) => said(k) || k)), 1000)
    return () => { window.removeEventListener('keydown', press, true); window.removeEventListener('keyup', up, true); window.removeEventListener('blur', clear); clearInterval(t); setDown({}); setStuck([]) }
  }, [on])

  const codes = KROWS.flat().map(([c]) => c)
  const left = codes.filter((c) => !hit[c] && !dead.includes(said(c)))
  const extra = Object.keys(hit).filter((c) => !NAMES[c])
  const setDead = (list) => onRow({ ...(row || {}), dead: list, ...(list.length ? { pick: 'A key is dead', value: 'A key doesn’t work', mark: 'fail' } : row?.pick === 'A key is dead' ? { pick: null, value: '', mark: '' } : {}) })
  const flip = (code) => setDead(dead.includes(said(code)) ? dead.filter((d) => d !== said(code)) : [...dead, said(code)])
  const pick = (r) => onRow({ ...r, dead: r.pick === 'A key is dead' ? dead : [] })

  return (
    <section className="card">
      <h2>Keyboard</h2>
      <p className="muted small">Start the test and press every key: each one lights up green. If a key does nothing, <b>click it on the picture</b> to mark it dead. It turns red and goes in the report.</p>
      <div className="kbd" role="group" aria-label="Keyboard">
        {KROWS.map((r, i) => (
          <div key={i} className="kbd-row">
            {r.map(([code, label]) => <button key={code} type="button" tabIndex={-1} data-code={code} onMouseDown={(e) => e.preventDefault()} onClick={() => flip(code)} aria-label={said(code) + (dead.includes(said(code)) ? ', not working' : hit[code] ? ', works' : '')}
              className={'kbd-key' + (dead.includes(said(code)) ? ' dead' : down[code] ? ' down' : hit[code] ? ' hit' : '') + (code === 'Space' ? ' space' : '')}>{label}</button>)}
          </div>
        ))}
      </div>
      <div className="actions">
        <button className={'btn' + (on ? '' : ' main')} onClick={(e) => { e.currentTarget.blur(); setOn(!on) }}>{on ? 'Finish keyboard test' : Object.keys(hit).length ? 'Carry on testing keys' : 'Start keyboard test'}</button>
        {!on && Object.keys(hit).length > 0 && left.length > 0 && left.length < 30 && <button className="btn" onClick={() => setDead([...dead, ...left.map(said)])}>Mark the {left.length} not pressed as dead</button>}
        <span className="muted small" role="status">{on ? 'Listening. ' : ''}{codes.length - left.length - dead.length} of {codes.length} work{dead.length ? `, ${dead.length} dead` : ''}{extra.length ? `, and ${extra.length} extra` : ''}{stuck.length ? `. Held down: ${stuck.join(', ')}` : ''}</span>
      </div>
      <Ask label="Does every key work?" options={[['All work', 'pass', 'All keys work'], ['One sticks or repeats', 'check', 'A key sticks or repeats'], ['A key is dead', 'fail', 'A key doesn’t work']]} row={row} onPick={pick} />
      {dead.length > 0 && <p className="fault">In the report: not working: {dead.join(', ')}</p>}
    </section>
  )
}

// ── Trackpad / mouse ── each part ticks when it's seen, or is marked not working by hand ──
const MOVES = [['move', 'Pointer'], ['left', 'Left click'], ['right', 'Right click'], ['scroll', 'Scroll']]
function PointerCheck({ row, onRow }) {
  const [pos, setPos] = useState({ x: 50, y: 50 })
  const [did, setDid] = useState({})
  const area = useRef(null)
  const dead = row?.dead || []
  const see = (k) => { if (!did[k]) setDid((d) => ({ ...d, [k]: true })) }
  // Its own listener: React's can't stop the page scrolling away from the box.
  useEffect(() => { const el = area.current, f = (e) => { e.preventDefault(); setDid((d) => ({ ...d, scroll: true })) }; el.addEventListener('wheel', f, { passive: false }); return () => el.removeEventListener('wheel', f) }, [])
  const setDead = (list) => onRow({ ...(row || {}), dead: list, ...(list.length ? { pick: 'Part not working', value: 'Doesn’t work properly', mark: 'fail' } : row?.pick === 'Part not working' ? { pick: null, value: '', mark: '' } : {}) })
  return (
    <section className="card">
      <h2>Trackpad / mouse</h2>
      <p className="muted small">In the box: move the pointer, left-click, right-click and scroll. If one does nothing, press <b>Not working</b> under it.</p>
      <div ref={area} className="pad-area" onMouseMove={(e) => { const r = area.current.getBoundingClientRect(); setPos({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 }); see('move') }}
        onClick={() => see('left')} onContextMenu={(e) => { e.preventDefault(); see('right') }}>
        <span className="pad-dot" style={{ left: pos.x + '%', top: pos.y + '%' }} />
      </div>
      <div className="pad-parts">
        {MOVES.map(([k, l]) => {
          const bad = dead.includes(l)
          return (
            <div key={k} className={'pad-part' + (bad ? ' fail' : did[k] ? ' pass' : '')}>
              <b>{l}</b><span>{bad ? 'Not working' : did[k] ? '✓ Works' : 'Not tried yet'}</span>
              <button type="button" className={'btn small' + (bad ? ' fail on' : '')} aria-pressed={bad} aria-label={l + ' not working'} onClick={() => setDead(bad ? dead.filter((d) => d !== l) : [...dead, l])}>Not working</button>
            </div>
          )
        })}
      </div>
      <Ask label="Does it track and click properly?" options={[['Works', 'pass', 'Tracks, clicks and scrolls'], ['Jumpy or sticky', 'check', 'Jumpy or sticky'], ['Part not working', 'fail', 'Doesn’t work properly']]} row={row}
        onPick={(r) => onRow({ ...r, dead: r.pick === 'Part not working' ? dead : [] })} />
      {dead.length > 0 && <p className="fault">In the report: not working: {dead.join(', ')}</p>}
    </section>
  )
}

function SpeakerCheck({ children }) {
  const tone = (pan) => {
    const a = new AudioContext(), o = a.createOscillator(), g = a.createGain(), p = a.createStereoPanner()
    o.frequency.value = 440; p.pan.value = pan; g.gain.value = 0.25
    o.connect(g); g.connect(p); p.connect(a.destination); o.start(); o.stop(a.currentTime + 1); o.onended = () => a.close()
  }
  return (
    <section className="card">
      <h2>Speakers</h2>
      <div className="card-split">
        <div className="spk-demo" aria-hidden="true"><i /><i /><i /></div>
        <div className="actions"><button className="btn" onClick={() => tone(-1)}>◀ Play left</button><button className="btn" onClick={() => tone(1)}>Play right ▶</button></div>
      </div>
      {children}
    </section>
  )
}

// ── Mic and webcam together (one camera stream) ──
function MediaCheck({ children }) {
  const video = useRef(null)
  const [level, setLevel] = useState(0)
  const [cam, setCam] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let stream, ctx, raf, stop = false
    navigator.mediaDevices.getUserMedia({ video: true, audio: true }).then((s) => {
      if (stop) return s.getTracks().forEach((t) => t.stop())
      stream = s; video.current.srcObject = s
      const set = s.getVideoTracks()[0].getSettings(); setCam(set.width + ' × ' + set.height)
      ctx = new AudioContext(); const an = ctx.createAnalyser(), buf = new Uint8Array(256); ctx.createMediaStreamSource(s).connect(an)
      const tick = () => { an.getByteTimeDomainData(buf); let m = 0; for (const v of buf) m = Math.max(m, Math.abs(v - 128)); setLevel(m); raf = requestAnimationFrame(tick) }; tick()
    }, (e) => setError(e.name === 'NotFoundError' ? 'No webcam or microphone found.' : "Couldn't open the camera/mic: " + e.message))
    return () => { stop = true; cancelAnimationFrame(raf); stream?.getTracks().forEach((t) => t.stop()); ctx?.close() }
  }, [])
  return (
    <section className="card">
      <h2>Webcam and microphone</h2>
      {error && <p className="note">{error}</p>}
      <div className="card-split">
        <video ref={video} className="webcam" autoPlay playsInline muted />
        <div className="grow">
          <p className="muted small">{cam ? 'Picture: ' + cam : error ? '' : 'Opening…'}</p>
          <span className="muted small">Microphone (talk or clap)</span>
          <div className="meter"><i style={{ width: Math.min(100, level * 1.4) + '%' }} /></div>
        </div>
      </div>
      {children}
    </section>
  )
}

// ── Charging ── live from the battery ──
function ChargeCheck({ children }) {
  const [bat, setBat] = useState(null)
  useEffect(() => {
    let b, gone = false
    const upd = () => setBat({ charging: b.charging, level: Math.round(b.level * 100) })
    navigator.getBattery?.().then((x) => { if (gone) return; b = x; upd(); b.addEventListener('chargingchange', upd); b.addEventListener('levelchange', upd) }, () => {})
    return () => { gone = true; b?.removeEventListener('chargingchange', upd); b?.removeEventListener('levelchange', upd) }
  }, [])
  return (
    <section className="card">
      <h2>Charging</h2>
      {bat && (
        <div className="charge-row">
          <div className={'batt' + (bat.charging ? ' charging' : '')}><i style={{ width: bat.level + '%' }} />{bat.charging && <span className="bolt">⚡</span>}</div>
          <p className="muted">{bat.charging ? <>Plugged in and <b>charging</b>, {bat.level}%. Wiggle the plug gently: it should stay charging.</> : <>On battery, {bat.level}%. Plug the charger in and this should change to charging.</>}</p>
        </div>
      )}
      {children}
    </section>
  )
}

function Wireless({ children }) {
  const [online, setOnline] = useState(navigator.onLine)
  useEffect(() => { const u = () => setOnline(navigator.onLine); window.addEventListener('online', u); window.addEventListener('offline', u); return () => { window.removeEventListener('online', u); window.removeEventListener('offline', u) } }, [])
  return (
    <section className="card">
      <h2>Wireless</h2>
      <p className="muted small">This computer is {online ? 'on a network now. Unplug any network cable to be sure it’s the Wi-Fi' : 'not on a network'}.</p>
      {children}
    </section>
  )
}
