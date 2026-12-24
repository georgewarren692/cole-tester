// Apple Watch. A watch has no data connection a computer can use, so nothing is read from it: staff pick the model,
// copy two things from its Settings and go through the checks on the wrist. The screen's resolution comes from the
// model and case size (Apple's published figures).
import { useState } from 'react'
import Ask, { lineOf } from './Ask.jsx'
import Icon from './Icon.jsx'
import SaveBar from './SaveBar.jsx'
import { verdict } from './api.js'

const S38 = { 38: '272 x 340', 42: '312 x 390' }, S40 = { 40: '324 x 394', 44: '368 x 448' }
const S41 = { 41: '352 x 430', 45: '396 x 484' }, S42 = { 42: '374 x 446', 46: '416 x 496' }
// '' = the figure isn't known here, so the report leaves it out.
export const WATCHES = {
  'Series 12': S42, 'Ultra 4': { 49: '' }, 'Series 11': S42, 'Ultra 3': { 49: '422 x 514' }, 'SE 3': S40, 'Series 10': S42,
  'Ultra 2': { 49: '410 x 502' }, 'Series 9': S41, Ultra: { 49: '410 x 502' }, 'Series 8': S41, 'SE (2nd gen)': S40, 'Series 7': S41,
  'Series 6': S40, 'SE (1st gen)': S40, 'Series 5': S40, 'Series 4': S40, 'Series 3': S38, 'Series 2': S38, 'Series 1': S38, '1st generation': S38,
}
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
  const sizes = Object.keys(WATCHES[model] || {})
  const mm = sizes.length === 1 ? sizes[0] : size
  const name = 'Apple Watch ' + model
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
    mm && WATCHES[model]?.[mm] && { label: 'Resolution', value: WATCHES[model][mm] },
    link && { label: 'Connection', value: link },
    software.trim() && { label: 'Software', value: 'watchOS ' + software.trim() },
    pct >= 1 && pct <= 100 ? { label: 'Battery health', value: pct + '%', mark: pct < 80 ? 'check' : 'pass' } : { label: 'Battery health', value: 'Not tested', mark: 'check' },
    untested('Activation Lock'),
    ...checks.map(([label]) => untested(label)),
    serial.trim() && { label: 'Serial number', value: serial.trim() },
    imei && { label: 'IMEI', value: imei, mark: imei.length === 15 ? '' : 'check' },
  ].filter((r) => r).map((r) => ({ mark: '', ...r }))
  const v = verdict(rows)

  return (
    <div className="stack">
      <section className="card">
        <h2>Which watch is it?</h2>
        <p className="muted">A computer can't read an Apple Watch, so copy these from the watch: <b>Settings, General, About</b>, and <b>Settings, Battery, Battery Health</b>. The model and size are also printed round the back.</p>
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
            <input className="search code" value={battery} inputMode="numeric" onChange={(e) => setBattery(e.target.value.replace(/\D/g, '').slice(0, 3))} /></label>
          <label className="field"><span className="muted small">Serial number (stays on this computer)</span>
            <input className="search" value={serial} maxLength={20} autoComplete="off" spellCheck={false} onChange={(e) => setSerial(e.target.value.toUpperCase())} /></label>
          {link !== 'GPS' && <label className="field"><span className="muted small">IMEI, cellular watches only (stays on this computer)</span>
            <input className="search" value={imei} inputMode="numeric" autoComplete="off" onChange={(e) => setImei(e.target.value.replace(/\D/g, '').slice(0, 15))} /></label>}
        </div>
      </section>
      {model && (
        <>
          <section className="card">
            <h2>Lock</h2>
            {ask('Activation Lock', [['Not locked', 'pass', 'Off'], ['Locked', 'fail', "ON. It's locked to someone's Apple account. Don't buy or sell it until it's off"]],
              'Best checked on a reset watch: start pairing it with an iPhone. If it asks for the previous owner’s Apple account, it’s locked.')}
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
      {!model && <p className="muted"><Icon name="watch" size={16} /> Pick the model to start the checks.</p>}
    </div>
  )
}
