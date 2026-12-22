// The hands-on part of the computer test: everything the spec read can't tell you — screen, keyboard, trackpad,
// speakers, mic, webcam, charging, ports, wireless, fan and condition. It runs on the machine being tested, so each
// check uses that computer's own screen, keys and so on. Every answer becomes a line in the report.
import { useEffect, useRef, useState } from 'react'
import Icon from './Icon.jsx'

const WORDS = { pass: 'Fine', check: 'Check', fail: 'Problem' }

// A row of yes/no answers that reports one result line.
function Ask({ id, label, options, value, onPick }) {
  return (
    <div className="ask">
      <span>{label}</span>
      <div className="actions">
        {options.map(([text, mark, val]) => (
          <button key={text} className={'btn' + (value?.value === val ? ' ' + (mark || 'main') + ' on' : '')} onClick={() => onPick({ label, value: val, mark })}>{text}</button>
        ))}
      </div>
    </div>
  )
}

export default function LaptopChecks({ onRows }) {
  const [res, setRes] = useState({})
  const set = (id, row) => setRes((r) => { const n = { ...r, [id]: row }; onRows(Object.values(n)); return n })

  return (
    <>
      <section className="card">
        <h2>Test the parts</h2>
        <p className="muted">The spec read above can't tell you if the screen, keys or ports actually work. Run these on this computer. Each one adds to the report.</p>
      </section>
      <ScreenCheck row={res.screen} onRow={(r) => set('screen', r)} />
      <KeyboardCheck row={res.keyboard} onRow={(r) => set('keyboard', r)} />
      <PointerCheck row={res.pointer} onRow={(r) => set('pointer', r)} />
      <SpeakerCheck row={res.speakers} onRow={(r) => set('speakers', r)} />
      <MediaCheck row={res.media} onRow={(rows) => setRes((r) => { const n = { ...r, mic: rows.mic, webcam: rows.webcam }; onRows(Object.values(n)); return n })} />
      <ChargeCheck onRow={(r) => set('charge', r)} />
      <StressCheck row={res.fan} onRow={(r) => set('fan', r)} />
      <GuidedCard title="Ports" hint="Plug a known-good device into each and watch it appear or work." items={[
        ['USB ports', 'usb'], ['HDMI / display out', 'hdmi'], ['Headphone socket', 'jack'], ['SD card reader', 'card'], ['Ethernet socket', 'eth'],
      ]} res={res} set={set} />
      <GuidedCard title="Wireless" hint="" items={[['Wi-Fi connects', 'wifi'], ['Bluetooth pairs', 'bt']]} res={res} set={set} wireless />
      <section className="card">
        <h2>Condition</h2>
        <Ask id="hinge" label="Hinge and lid" options={[['Firm', 'pass', 'Firm'], ['Loose or stiff', 'check', 'Loose or stiff'], ['Broken', 'fail', 'Broken']]} value={res.hinge} onPick={(r) => set('hinge', r)} />
        <Ask id="body" label="Casing and condition" options={[['Like new', 'pass', 'Like new'], ['Light marks', 'pass', 'Light marks'], ['Scuffs or cracks', 'check', 'Scuffs or cracks'], ['Damaged', 'fail', 'Damaged']]} value={res.body} onPick={(r) => set('body', r)} />
      </section>
    </>
  )
}

// ── Screen: full-screen colours to spot dead pixels, marks and backlight problems ──
function ScreenCheck({ row, onRow }) {
  const [on, setOn] = useState(false)
  const [i, setI] = useState(0)
  const colours = ['#FF0000', '#00FF00', '#0000FF', '#FFFFFF', '#000000', '#808080']
  const start = () => { setI(0); setOn(true); const el = document.getElementById('scr'); el?.requestFullscreen?.().catch(() => {}) }
  const done = () => { setOn(false); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}) }
  return (
    <section className="card">
      <h2>Screen</h2>
      {on && (
        <div id="scr" className="fullcolour" style={{ background: colours[i] }}
          onClick={() => { i + 1 < colours.length ? setI(i + 1) : done() }}>
          <span>Tap to change colour · look for dots, lines, marks or uneven light · Esc to stop</span>
        </div>
      )}
      <div className="card-split">
        <div className="scr-demo" aria-hidden="true"><span /><span /><span /></div>
        <div className="grow">
          <p className="muted small">Fills the screen with each colour so dead pixels and backlight patches show.</p>
          <div className="actions"><button className="btn main" onClick={start}>Full-screen colour test</button></div>
          <Ask id="screen" label="How did it look?" options={[['Perfect', 'pass', 'Clear'], ['A few marks', 'check', 'Minor marks'], ['Dead pixels, lines or patches', 'fail', 'Dead pixels, lines or uneven backlight']]} value={row} onPick={(r) => onRow({ label: 'Screen', value: r.value, mark: r.mark })} />
        </div>
      </div>
    </section>
  )
}

// ── Keyboard: every key lights as it's pressed ──
const KROWS = [
  ['Esc', 'F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9', 'F10', 'F11', 'F12'],
  ['`', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '=', '⌫'],
  ['Tab', 'q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p', '[', ']', '\\'],
  ['Caps', 'a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', ';', "'", 'Enter'],
  ['Shift', 'z', 'x', 'c', 'v', 'b', 'n', 'm', ',', '.', '/', 'Shift'],
  ['Ctrl', 'Alt', 'Space', 'Alt', 'Ctrl', '←', '↑', '↓', '→'],
]
function KeyboardCheck({ row, onRow }) {
  const [hit, setHit] = useState({})
  const [stuck, setStuck] = useState([])
  const down = useRef({})
  useEffect(() => {
    const norm = (e) => { e.preventDefault(); const k = keyLabel(e); if (!k) return; setHit((h) => ({ ...h, [k]: (h[k] || 0) + 1 })); down.current[k] = Date.now() }
    const up = (e) => { const k = keyLabel(e); if (k) delete down.current[k] }
    window.addEventListener('keydown', norm); window.addEventListener('keyup', up)
    const t = setInterval(() => { const now = Date.now(); setStuck(Object.entries(down.current).filter(([, ts]) => now - ts > 6000).map(([k]) => k)) }, 1000)
    return () => { window.removeEventListener('keydown', norm); window.removeEventListener('keyup', up); clearInterval(t) }
  }, [])
  const count = Object.keys(hit).length
  return (
    <section className="card">
      <h2>Keyboard</h2>
      <p className="muted small">Press every key. Each lights up. {count} keys pressed{stuck.length ? ' · stuck: ' + stuck.join(' ') : ''}.</p>
      <div className="kbd" role="img" aria-label="Keyboard">
        {KROWS.map((r, ri) => (
          <div key={ri} className="kbd-row">
            {r.map((k, ki) => <span key={ki} className={'kbd-key' + (down.current[k] ? ' down' : hit[k] ? ' hit' : '') + (k === 'Space' ? ' space' : '')}>{k}</span>)}
          </div>
        ))}
      </div>
      <Ask id="keyboard" label="Does every key work?" options={[['All work', 'pass', 'All keys work'], ['One sticks or repeats', 'check', 'A key sticks or double-types'], ['A key is dead', 'fail', 'A key doesn\u2019t work']]} value={row} onPick={(r) => onRow({ label: 'Keyboard', value: r.value, mark: r.mark })} />
    </section>
  )
}
function keyLabel(e) {
  const map = { ' ': 'Space', 'Control': 'Ctrl', 'Escape': 'Esc', 'Backspace': '⌫', 'CapsLock': 'Caps', 'ArrowLeft': '←', 'ArrowRight': '→', 'ArrowUp': '↑', 'ArrowDown': '↓' }
  if (map[e.key]) return map[e.key]
  if (/^F\d+$/.test(e.key)) return e.key
  if (e.key === 'Enter' || e.key === 'Tab' || e.key === 'Shift' || e.key === 'Alt') return e.key
  if (e.key.length === 1) return e.key.toLowerCase()
  return null
}

// ── Trackpad / mouse: move, click, scroll ──
function PointerCheck({ row, onRow }) {
  const [pos, setPos] = useState({ x: 50, y: 50 })
  const [did, setDid] = useState({})
  const area = useRef(null)
  const mark = (k) => setDid((d) => ({ ...d, [k]: true }))
  return (
    <section className="card">
      <h2>Trackpad / mouse</h2>
      <p className="muted small">Move the pointer in the box, left-click, right-click and scroll.</p>
      <div ref={area} className="pad-area" onMouseMove={(e) => { const r = area.current.getBoundingClientRect(); setPos({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 }); mark('move') }}
        onClick={() => mark('left')} onContextMenu={(e) => { e.preventDefault(); mark('right') }} onWheel={() => mark('scroll')}>
        <span className="pad-dot" style={{ left: pos.x + '%', top: pos.y + '%' }} />
        <div className="pad-tags">
          {[['move', 'Move'], ['left', 'Left click'], ['right', 'Right click'], ['scroll', 'Scroll']].map(([k, l]) => <span key={k} className={'tag ' + (did[k] ? 'pass' : '')}>{did[k] ? '✓ ' : ''}{l}</span>)}
        </div>
      </div>
      <Ask id="pointer" label="Does it track and click properly?" options={[['Works', 'pass', 'Tracks and clicks'], ['Jumpy or sticky', 'check', 'Jumpy or sticky'], ['Not working', 'fail', 'Doesn\u2019t work']]} value={row} onPick={(r) => onRow({ label: 'Trackpad / mouse', value: r.value, mark: r.mark })} />
    </section>
  )
}

// ── Speakers: a tone to each side ──
function SpeakerCheck({ row, onRow }) {
  const tone = (pan) => {
    try {
      const a = new (window.AudioContext || window.webkitAudioContext)(), o = a.createOscillator(), g = a.createGain(), p = a.createStereoPanner()
      o.frequency.value = 440; p.pan.value = pan; g.gain.value = 0.25
      o.connect(g); g.connect(p); p.connect(a.destination); o.start(); o.stop(a.currentTime + 1)
    } catch (e) {}
  }
  return (
    <section className="card">
      <h2>Speakers</h2>
      <div className="card-split">
        <div className="spk-demo" aria-hidden="true"><i /><i /><i /></div>
        <div className="grow">
          <div className="actions"><button className="btn" onClick={() => tone(-1)}>◀ Left</button><button className="btn" onClick={() => tone(1)}>Right ▶</button></div>
          <Ask id="speakers" label="Both sides clear?" options={[['Both clear', 'pass', 'Both sides clear'], ['Quiet or crackly', 'check', 'Quiet or crackly'], ['One or both dead', 'fail', 'A speaker is dead']]} value={row} onPick={(r) => onRow({ label: 'Speakers', value: r.value, mark: r.mark })} />
        </div>
      </div>
    </section>
  )
}

// ── Mic and webcam together (one camera stream) ──
function MediaCheck({ onRow }) {
  const video = useRef(null)
  const [level, setLevel] = useState(0)
  const [heard, setHeard] = useState(0)
  const [cam, setCam] = useState(null)
  const [error, setError] = useState('')
  const [a, setA] = useState({})
  useEffect(() => {
    let stream, ctx, raf, stop = false
    navigator.mediaDevices.getUserMedia({ video: true, audio: true }).then((s) => {
      if (stop) return s.getTracks().forEach((t) => t.stop())
      stream = s; video.current.srcObject = s
      const set = s.getVideoTracks()[0].getSettings(); setCam(set.width + ' × ' + set.height)
      ctx = new AudioContext(); const an = ctx.createAnalyser(), buf = new Uint8Array(256); ctx.createMediaStreamSource(s).connect(an)
      const tick = () => { an.getByteTimeDomainData(buf); let m = 0; for (const v of buf) m = Math.max(m, Math.abs(v - 128)); setLevel(m); setHeard((h) => Math.max(h, m)); raf = requestAnimationFrame(tick) }; tick()
    }, (e) => setError(e.name === 'NotFoundError' ? 'No webcam or microphone found.' : "Couldn't open the camera/mic: " + e.message))
    return () => { stop = true; cancelAnimationFrame(raf); stream?.getTracks().forEach((t) => t.stop()); ctx?.close() }
  }, [])
  const pick = (which, label, value, m) => setA((o) => { const n = { ...o, [which]: { label, value, mark: m } }; onRow({ mic: n.mic, webcam: n.webcam }); return n })
  return (
    <section className="card">
      <h2>Webcam and microphone</h2>
      {error && <p className="note">{error}</p>}
      <div className="card-split">
        <video ref={video} className="webcam" autoPlay playsInline muted />
        <div className="grow">
          <p className="muted small">{cam ? 'Best: ' + cam : 'Opening…'}</p>
          <span className="muted small">Microphone (talk or clap)</span>
          <div className="meter"><i style={{ width: Math.min(100, level * 1.4) + '%' }} /></div>
          <Ask id="webcam" label="Webcam picture" options={[['Clear', 'pass', 'Clear'], ['Blurry or marks', 'check', 'Blurry or marks'], ['No picture', 'fail', 'No picture']]} value={a.webcam} onPick={(r) => pick('webcam', 'Webcam', r.value, r.mark)} />
          <Ask id="mic" label="Microphone" options={[['Picks up sound', 'pass', 'Works'], ['Nothing', 'fail', 'No sound']]} value={a.mic} onPick={(r) => pick('mic', 'Microphone', r.value, r.mark)} />
        </div>
      </div>
    </section>
  )
}

// ── Charging: live from the battery ──
function ChargeCheck({ onRow }) {
  const [bat, setBat] = useState(null)
  useEffect(() => {
    let b
    navigator.getBattery?.().then((battery) => {
      b = battery
      const upd = () => { const st = { charging: battery.charging, level: Math.round(battery.level * 100) }; setBat(st); onRow({ label: 'Charging', value: battery.charging ? 'Plugged in and charging' : 'On battery (' + st.level + '%)', mark: '' }) }
      upd(); battery.addEventListener('chargingchange', upd); battery.addEventListener('levelchange', upd)
    }, () => setBat({ none: true }))
    return () => {}
  }, [])
  return (
    <section className="card">
      <h2>Charging</h2>
      {!bat ? <p className="busy"><span className="spinner" />Reading the battery…</p> : bat.none ? <p className="muted">This computer doesn't report a battery (desktop, or it's not readable).</p> : (
        <div className="charge-row">
          <div className={'batt' + (bat.charging ? ' charging' : '')}><i style={{ width: bat.level + '%' }} />{bat.charging && <span className="bolt">⚡</span>}</div>
          <p className="muted">{bat.charging ? <>Plugged in and <b>charging</b> · {bat.level}%</> : <>On battery · {bat.level}%. Plug the charger in — it should switch to charging.</>}</p>
        </div>
      )}
    </section>
  )
}

// ── Fan and heat: a short all-cores load, then staff listen/feel ──
function StressCheck({ row, onRow }) {
  const [run, setRun] = useState(false)
  const [left, setLeft] = useState(0)
  const workers = useRef([])
  const start = () => {
    setRun(true); setLeft(20)
    const code = 'onmessage=()=>{let x=0;for(;;){x+=Math.sqrt(Math.random())}}'
    const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }))
    workers.current = Array.from({ length: navigator.hardwareConcurrency || 4 }, () => { const w = new Worker(url); w.postMessage(1); return w })
    let n = 20
    const t = setInterval(() => { n--; setLeft(n); if (n <= 0) { clearInterval(t); stop() } }, 1000)
  }
  const stop = () => { workers.current.forEach((w) => w.terminate()); workers.current = []; setRun(false) }
  useEffect(() => () => stop(), [])
  return (
    <section className="card">
      <h2>Fan and heat</h2>
      <p className="muted small">Runs all cores flat out for 20 seconds. Listen for the fan spinning up and check it doesn't freeze or get dangerously hot.</p>
      {run ? (
        <div className="stress"><div className="fan" aria-hidden="true"><Icon name="refresh" size={28} /></div><p>Working… {left}s left</p></div>
      ) : (
        <div className="actions"><button className="btn main" onClick={start}>Stress for 20 seconds</button></div>
      )}
      {!run && <Ask id="fan" label="How did it cope?" options={[['Fan spun up, stayed stable', 'pass', 'Fan works, stable under load'], ['Very hot or fan noisy', 'check', 'Runs hot or noisy fan'], ['Froze or shut down', 'fail', 'Crashed under load']]} value={row} onPick={(r) => onRow({ label: 'Fan and heat', value: r.value, mark: r.mark })} />}
    </section>
  )
}

// ── Guided tick cards (ports, wireless) ──
function GuidedCard({ title, hint, items, res, set, wireless }) {
  const [online, setOnline] = useState(navigator.onLine)
  useEffect(() => { if (!wireless) return; const u = () => setOnline(navigator.onLine); window.addEventListener('online', u); window.addEventListener('offline', u); return () => { window.removeEventListener('online', u); window.removeEventListener('offline', u) } }, [wireless])
  return (
    <section className="card">
      <h2>{title}</h2>
      {hint && <p className="muted small">{hint}</p>}
      {wireless && <p className="muted small">This computer is currently {online ? 'online — Wi-Fi or Ethernet is working' : 'offline'}.</p>}
      {items.map(([label, id]) => (
        <Ask key={id} id={id} label={label} options={[['Works', 'pass', 'Works'], ['Faulty', 'fail', 'Faulty'], ['Not fitted', '', 'Not fitted']]} value={res[id]} onPick={(r) => set(id, { ...r, label })} />
      ))}
    </section>
  )
}
