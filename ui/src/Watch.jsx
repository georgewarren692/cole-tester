// Apple Watch. A watch can't be plugged into a computer, so it's read through the iPhone it's paired with
// (engine/watch.go). Whatever it doesn't give, staff copy from its Settings. Then the checks on the watch itself.
import { useState } from 'react'
import Ask, { lineOf } from './Ask.jsx'
import Icon from './Icon.jsx'
import SaveBar from './SaveBar.jsx'
import { post, verdict } from './api.js'
import { WATCHES, byType, storageOf } from './watches.js'

const WORKS = [['Works', 'pass', 'Works'], ['Not working', 'fail', 'Not working']]
const CHECKS = [
  ['Screen', 'Raise your wrist, then look at a white and a black watch face', [['Clear', 'pass', 'Clear'], ['Lines, marks or burn-in', 'check', 'Lines, marks or burn-in'], ['Cracked or dead', 'fail', 'Cracked or dead']]],
  ['Touch', 'Swipe from every edge and tap in each corner', WORKS],
  ['Digital Crown turning', 'Scroll a list up and down', [['Smooth', 'pass', 'Works'], ['Stiff or jumpy', 'check', 'Stiff or jumpy'], ['Not working', 'fail', 'Not working']]],
  ['Digital Crown press', 'Press it to go to the apps', WORKS],
  ['Side button', 'Press it once', WORKS],
  ['Action button', 'The orange button', WORKS, (m) => m.startsWith('Ultra')],
  ['Vibration', 'Settings, Sounds & Haptics, then turn the Crown on the haptic slider', WORKS],
  ['Speaker', 'Play a ringtone in Settings, Sounds & Haptics', [['Clear', 'pass', 'Clear'], ['Quiet or crackly', 'check', 'Quiet or crackly'], ['No sound', 'fail', 'No sound']]],
  ['Microphone', 'Record a voice memo and play it back', WORKS, (m) => m !== '1st generation'],
  ['Heart sensor', 'Wear it and open Heart Rate. Green lights should show on the back', WORKS],
  ['Charging', 'Put it on its charger. The green bolt should show', [['Charges', 'pass', 'Charges'], ['Only in one position', 'check', 'Only charges in one position'], ['Won’t charge', 'fail', 'Won’t charge']]],
  ['Back glass and seal', 'Look for cracks, lifting or gaps round the edge', [['Fine', 'pass', 'No cracks or gaps'], ['Marks', 'check', 'Marked'], ['Cracked or lifting', 'fail', 'Cracked or lifting']]],
  ['Case and strap', 'Look under a light', [['Clean', 'pass', 'Clean'], ['Light marks', 'check', 'Light marks'], ['Heavy wear', 'check', 'Heavy wear']]],
]

export default function Watch() {
  const [model, setModel] = useState('')
  const [size, setSize] = useState('')
  const [link, setLink] = useState('')
  const [software, setSoftware] = useState('')
  const [battery, setBattery] = useState('')
  const [serial, setSerial] = useState('')
  const [imei, setImei] = useState('')
  const [answers, setAnswers] = useState({})
  const [found, setFound] = useState(null) // the watches the iPhone gave, and the one that's open
  const [one, setOne] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const use = (w) => {
    const m = byType(w.type)
    setOne(w)
    if (m) { setModel(m.model); setSize(m.size); setLink(m.link) }
    if (w.software) setSoftware(w.software)
    if (w.serial) setSerial(w.serial)
    if (w.imei) setImei(w.imei.replace(/\D/g, '').slice(0, 15))
    if (w.lock === 'off') setAnswers((a) => ({ ...a, 'Activation Lock': { pick: 'Not locked', value: 'Off', mark: 'pass', note: '' } }))
  }
  const read = async () => {
    setBusy(true); setError('')
    try { const list = await post('watch'); setFound(list); use(list.find((w) => w.serial && w.serial === serial) || list[0]) } catch (e) { setError(e.message) }
    setBusy(false)
  }
  const spec = WATCHES[model]
  const storage = one?.storage || storageOf(model, link)
  const sizes = Object.keys(spec?.sizes || {})
  const mm = sizes.length === 1 ? sizes[0] : size
  const name = ('Apple Watch ' + model).trim()
  const pct = +battery
  const checks = CHECKS.filter(([, , , only]) => !only || only(model))
  const ask = (label, options, hint) => (
    <div key={label}>
      <Ask label={label} options={options} row={answers[label]} onPick={(r) => setAnswers((a) => ({ ...a, [label]: r }))} />
      {hint && <p className="muted small" style={{ margin: '0 0 12px' }}>{hint}</p>}
    </div>
  )
  const untested = (label) => lineOf(label, answers[label]) || { label, value: 'Not tested', mark: 'check' }
  const rows = [
    { label: 'Model', value: name },
    mm && { label: 'Case size', value: mm + 'mm' },
    spec?.sizes[mm] && { label: 'Resolution', value: spec.sizes[mm] },
    spec && { label: 'Processor', value: 'Apple ' + spec.chip },
    storage && { label: 'Storage', value: storage },
    link && { label: 'Connection', value: link },
    software.trim() && { label: 'Software', value: 'watchOS ' + software.trim() },
    pct >= 1 && pct <= 100 ? { label: 'Battery health', value: pct + '%', mark: pct < 80 ? 'check' : 'pass' } : one?.battery ? { label: 'Battery health', value: `About ${one.battery}%`, mark: one.battery < 80 ? 'check' : 'pass' }
        : { label: 'Battery health', value: 'Not tested', mark: 'check' },
    one?.cycles >= 0 && { label: 'Charge cycles', value: String(one.cycles) },
    one?.managed && { label: 'Managed', value: 'Controlled by a company or school', mark: 'fail' },
    untested('Activation Lock'),
    ...checks.map(([label]) => untested(label)),
    serial.trim() && { label: 'Serial number', value: serial.trim() },
    imei && { label: 'IMEI', value: imei, mark: imei.length === 15 ? '' : 'check' },
  ].filter((r) => r).map((r) => ({ mark: '', ...r }))
  const v = verdict(rows)

  return (
    <div className="stack">
      <section className="card">
        <h2>Read it through an iPhone</h2>
        <ol className="steps">
          <li>Reset the watch, then pair it with the <b>shop's iPhone</b>, signed out of any Apple account. If it asks for someone's Apple account, it's locked: press <b>Locked</b> below.</li>
          <li>Plug that iPhone into this computer and unlock it. Keep the watch next to it, unlocked.</li>
          <li>Press <b>Read the watch</b>. If the watch asks, tap <b>Trust</b> and read it again.</li>
          <li>When you've finished, <b>unpair it</b> in the iPhone's Watch app. That also clears it for the next owner.</li>
        </ol>
        <div className="actions">
          <button className="btn main" onClick={read} disabled={busy}>{busy ? 'Reading…' : one ? 'Read it again' : 'Read the watch'}</button>
          {found?.length > 1 && found.map((w, i) => <button key={i} className={'btn' + (w === one ? ' on' : '')} onClick={() => use(w)}>{byType(w.type) ? 'Apple Watch ' + byType(w.type).model : 'Watch ' + (i + 1)}</button>)}
          {one && !one.note && <span className="tag pass">Read</span>}
        </div>
        {error && <p className="note" role="alert">{error}</p>}
        {one?.note && <p className="note" role="alert">{one.note}</p>}
        {one?.missing && <p className="muted small">The watch didn't give: {one.missing.split('; ').map((x) => x.split(':')[0]).join(', ')}. Fill those in below.</p>}
        {one?.lock === 'on' && <p className="note" role="alert">Find My is on for the Apple account this iPhone uses. Unpair the watch to turn it off, and make sure it isn't a customer's iPhone.</p>}
        {one && !byType(one.type) && <p className="muted small">COLE Tester doesn't know this model yet ({one.type || 'not given'}). Pick it below.</p>}
      </section>
      <section className="card">
        <h2>Which watch is it?</h2>
        <p className="muted">Filled in when it's read through an iPhone. Otherwise copy these from the watch: <b>Settings, General, About</b>, and <b>Settings, Battery, Battery Health</b>. The model and size are also printed round the back.</p>
        <div className="sku-row">
          <label className="field"><span className="muted small">Model</span>
            <select value={model} onChange={(e) => { setModel(e.target.value); setSize('') }}><option value="">Pick one</option>{Object.keys(WATCHES).map((m) => <option key={m}>{m}</option>)}</select></label>
          <label className="field"><span className="muted small">Case size</span>
            <select value={mm} onChange={(e) => setSize(e.target.value)} disabled={sizes.length < 2}><option value="">Pick one</option>{sizes.map((s) => <option key={s} value={s}>{s}mm</option>)}</select></label>
          <label className="field"><span className="muted small">Connection</span>
            <select value={link} onChange={(e) => { setLink(e.target.value); if (e.target.value === 'GPS') setImei('') }}><option value="">Not sure</option><option>GPS</option><option>GPS + Cellular</option></select></label>
          <label className="field"><span className="muted small">watchOS version</span>
            <input className="search code" value={software} maxLength={10} placeholder="11.2" onChange={(e) => setSoftware(e.target.value.replace(/[^\d.]/g, ''))} /></label>
          <label className="field"><span className="muted small">Battery health %</span>
            <input className="search code" value={battery} placeholder={one?.battery ? 'about ' + one.battery : ''} inputMode="numeric" onChange={(e) => setBattery(e.target.value.replace(/\D/g, '').slice(0, 3))} /></label>
          <label className="field"><span className="muted small">Serial number (stays on this computer)</span>
            <input className="search" value={serial} maxLength={20} autoComplete="off" spellCheck={false} onChange={(e) => setSerial(e.target.value.toUpperCase())} /></label>
          {link !== 'GPS' && <label className="field"><span className="muted small">IMEI, cellular watches only (stays on this computer)</span>
            <input className="search" value={imei} inputMode="numeric" autoComplete="off" onChange={(e) => setImei(e.target.value.replace(/\D/g, '').slice(0, 15))} /></label>}
        </div>
      </section>
      {(model || one) && (
        <>
          <section className="card">
            <h2>Lock</h2>
            {ask('Activation Lock', [['Not locked', 'pass', 'Off'], ['Locked', 'fail', "ON. It's locked to someone's Apple account. Don't buy or sell it until it's off"]],
              'Pairing it with the shop’s iPhone is the real test: if it asks for the previous owner’s Apple account, it’s locked. If it pairs without asking, it isn’t.')}
          </section>
          <section className="card">
            <h2>Checks on the watch</h2>
            {checks.map(([label, hint, options]) => ask(label, options, hint))}
          </section>
          <section className={'card verdict ' + v.tone}>
            <p className="muted small">Suggested</p>
            <h2>{v.title}</h2>
          </section>
          <SaveBar kind="watch" name={name + (mm ? ' ' + mm + 'mm' : '')} rows={rows} />
        </>
      )}
      {!model && !one && <p className="muted"><Icon name="watch" size={16} /> Pick the model to start the checks.</p>}
    </div>
  )
}
