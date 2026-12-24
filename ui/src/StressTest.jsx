// Stress test: works the processor, graphics card and memory flat out, checks their answers stay right and that they
// don't slow down, and gets the fan going so staff can listen to it.
import { useEffect, useRef, useState } from 'react'
import Ask from './Ask.jsx'
import Icon from './Icon.jsx'
import { startGpu } from './gpu.js'

const PARTS = [['cpu', 'Processor'], ['gpu', 'Graphics card'], ['mem', 'Memory']]
const TIMES = [[30, '30 seconds'], [120, '2 minutes'], [300, '5 minutes'], [600, '10 minutes']]
const words = (s) => (s >= 60 ? Math.floor(s / 60) + ' min' + (s % 60 ? ' ' + (s % 60) + ' s' : '') : s + ' s')

// How much of its early speed it still has at the end. The first two readings are left out while it warms up.
export function held(rates) {
  const r = rates.slice(2)
  if (r.length < 8) return null
  const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length
  return Math.min(100, Math.round((100 * mean(r.slice(-4))) / mean(r.slice(0, 4))))
}

// The report line for each part, from what was measured.
export function stressRow(id, m, secs) {
  const ran = 'Ran flat out for ' + words(secs)
  if (m.error) return { value: m.error, mark: 'check' }
  if (id === 'gpu') {
    if (m.lost) return { value: `${m.name || 'Graphics card'}: crashed after ${words(secs)} under load`, mark: 'fail' }
    if (m.software) return { value: 'The graphics card wasn’t used. Its driver may be missing or broken', mark: 'check' }
  }
  if (m.bad) return { value: `${ran}, with ${m.bad.toLocaleString('en-GB')} errors`, mark: 'fail' }
  if (id === 'mem') return m.mb ? { value: `${(m.mb / 1024).toLocaleString('en-GB', { maximumFractionDigits: 1 })} GB filled and read back, no errors`, mark: 'pass' } : { value: 'Didn’t finish. Run it for longer', mark: 'check' }
  if (!m.rates.length) return { value: 'Didn’t finish. Run it for longer', mark: 'check' }
  const h = held(m.rates), name = id === 'gpu' && m.name ? m.name + ': ' : ''
  if (h != null && h < 60) return { value: `${name}${ran}, no errors, but slowed to ${h}% speed. It may be overheating`, mark: 'check' }
  return { value: `${name}${ran}, no errors${h != null ? `, kept ${h}% speed` : ''}`, mark: 'pass' }
}

export default function StressTest({ res, set, cards }) {
  const [what, setWhat] = useState('all')
  const [secs, setSecs] = useState(120)
  const [run, setRun] = useState(null) // {ids, secs, left}
  const [live, setLive] = useState({})
  const canvas = useRef(null), job = useRef(null)

  const start = () => { const ids = what === 'all' ? PARTS.map(([id]) => id) : [what]; setLive({}); setRun({ ids, secs, left: secs }) }

  useEffect(() => {
    if (!run || job.current) return
    const { ids, secs: total } = run
    const m = Object.fromEntries(ids.map((id) => [id, { rates: [], bad: 0, mb: 0 }]))
    const workers = [], began = performance.now()
    let gpu = null, counts = 0
    const worker = (id, msg, got) => {
      const w = new Worker(new URL('./stress.worker.js', import.meta.url), { type: 'module' })
      w.onmessage = (e) => got(e.data)
      w.onerror = () => { m[id].error = 'The test wouldn’t start' }
      w.postMessage(msg); workers.push(w)
    }
    const finish = () => {
      if (!job.current) return
      job.current = null
      clearInterval(timer); workers.forEach((w) => w.terminate()); gpu?.stop?.()
      const ran = Math.min(total, Math.round((performance.now() - began) / 1000))
      for (const id of ids) if (ran >= 5 || m[id].error || m[id].lost) set('stress-' + id, stressRow(id, m[id], ran))
      setRun(null)
    }
    // The graphics card first, before every core is busy.
    if (m.gpu) {
      gpu = startGpu(canvas.current, (t) => { m.gpu.rates.push(t.rate); m.gpu.bad = t.bad; m.gpu.fps = t.fps }, () => { m.gpu.lost = true; finish() })
      Object.assign(m.gpu, { error: gpu.error, name: gpu.name, software: gpu.software })
    }
    if (m.cpu) for (let i = 0; i < (navigator.hardwareConcurrency || 4); i++) worker('cpu', { type: 'cpu' }, (d) => { counts += d.n; m.cpu.bad += Math.max(0, d.bad - (workers[i].bad || 0)); workers[i].bad = d.bad })
    if (m.mem) worker('mem', { type: 'mem', bytes: Math.max(0.5, Math.min(2, (navigator.deviceMemory || 4) / 4)) * 1024 ** 3 }, (d) => { m.mem.mb = d.mb; m.mem.bad = d.bad })
    let last = began
    const timer = setInterval(() => {
      const now = performance.now(), left = Math.max(0, Math.ceil(total - (now - began) / 1000))
      if (m.cpu && counts) m.cpu.rates.push(counts / (now - last))
      counts = 0; last = now
      setLive(Object.fromEntries(ids.map((id) => [id, { ...m[id], held: held(m[id].rates) }])))
      setRun((r) => r && { ...r, left })
      if (!left) finish()
    }, 1000)
    job.current = finish
  }, [run])
  useEffect(() => () => job.current?.(), [])

  const says = (id, l) => !l ? 'Starting…' : l.error ? l.error : l.bad ? l.bad + ' errors' :
    id === 'mem' ? (l.mb ? l.mb.toLocaleString('en-GB') + ' MB checked, no errors' : 'Filling…') :
    !l.rates.length ? 'Warming up…' : (l.held == null ? 'Flat out, no errors' : `Flat out, ${l.held}% speed, no errors`)
  const tested = PARTS.filter(([id]) => res['stress-' + id])

  return (
    <section className="card stress-card">
      <h2>Stress test: processor, graphics, memory and fan</h2>
      <p className="muted small">Works the parts flat out, checks they don't make mistakes or slow down, and heats it up so the fan has to spin. Plug the charger in first.</p>
      {run ? (
        <>
          {run.ids.includes('gpu') && <canvas ref={canvas} className="gpu-view" width="1280" height="720" role="img" aria-label="Graphics test picture" />}
          <div className="stress">
            <div className="fan" aria-hidden="true"><Icon name="fan" size={30} /></div>
            <div className="grow">
              <div className="bar"><span style={{ width: 100 - (100 * run.left) / run.secs + '%' }} /></div>
              <p role="timer"><b>{words(run.left)} left.</b> {run.ids.includes('gpu') ? 'Watch the picture for flicker, blocks or odd colours. ' : ''}Listen for the fan.</p>
            </div>
            <button className="btn" onClick={() => job.current?.()}>Stop</button>
          </div>
          <ul className="stress-live">{run.ids.map((id) => <li key={id} className={live[id]?.bad ? 'fail' : ''}><b>{PARTS.find((p) => p[0] === id)[1]}</b><span>{says(id, live[id])}</span></li>)}</ul>
        </>
      ) : (
        <>
          <div className="stress-pick">
            <div className="seg" role="group" aria-label="What to stress">{[['all', 'Everything'], ...PARTS].map(([id, l]) => <button key={id} type="button" aria-pressed={what === id} className={what === id ? 'on' : ''} onClick={() => setWhat(id)}>{l}</button>)}</div>
            <label className="field"><span className="sr">How long</span><select value={secs} onChange={(e) => setSecs(+e.target.value)}>{TIMES.map(([s, l]) => <option key={s} value={s}>{l}</option>)}</select></label>
            <button className="btn main" onClick={start}>Start stress test</button>
          </div>
          {tested.length > 0 && <ul className="stress-live">{tested.map(([id, l]) => <li key={id} className={res['stress-' + id].mark}><b>{l}</b><span>{res['stress-' + id].value}</span></li>)}</ul>}
          {cards > 1 && <p className="muted small">This computer has {cards} graphics chips. The test uses the faster one, and the report names it.</p>}
        </>
      )}
      <Ask label="Graphics picture" options={[['Smooth and clean', 'pass', 'Smooth and clean'], ['Flickers or stutters', 'check', 'Flickers or stutters'], ['Blocks, lines or wrong colours', 'fail', 'Blocks, lines or wrong colours']]} row={res.gpuview} onPick={(r) => set('gpuview', r)} />
      <Ask label="Fan and heat" options={[['Fan speeds up, stays stable', 'pass', 'Fan speeds up, stays stable'], ['Noisy or very hot', 'check', 'Noisy fan or runs very hot'], ['Fan doesn’t spin', 'fail', 'Fan doesn’t spin'], ['Froze or shut down', 'fail', 'Froze or shut down under load'], ['No fan', '', 'No fan fitted']]} row={res.fan} onPick={(r) => set('fan', r)} />
    </section>
  )
}
