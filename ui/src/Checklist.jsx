// E-readers, streaming sticks and smart speakers: pick the model, then go through its checks (checklists.js).
// Kobos and older Kindles can fill in their own details when plugged in (engine/ereader.go), and Fire Sticks and Rokus
// over the shop network (engine/stream.go).
import { useState } from 'react'
import Ask, { lineOf } from './Ask.jsx'
import Icon from './Icon.jsx'
import SaveBar from './SaveBar.jsx'
import { act, post, verdict } from './api.js'
import { LISTS, NONE } from './checklists.js'

const OTHER = 'Something else'

export default function Checklist({ id, state }) {
  const list = LISTS[id]
  const [model, setModel] = useState('')
  const [other, setOther] = useState('')
  const [storage, setStorage] = useState('')
  const [software, setSoftware] = useState('')
  const [serial, setSerial] = useState('')
  const [answers, setAnswers] = useState({})
  const [read, setRead] = useState(null)
  // Another model has other questions, so its answers start again.
  const pick = (name) => { setModel(name); setAnswers({}) }
  // What the stick gave replaces what's typed. A name that isn't in the list goes in as something else.
  const use = (d) => {
    const got = (label) => d.rows.find((r) => r.label === label)?.value || ''
    const name = d.name.replace(/^Amazon /, '')
    setRead(d)
    if (list.models.some((m) => m.name === name)) pick(name)
    else if (/ or /.test(name)) pick('')
    else if (name === 'Kindle') { if (!list.models.find((m) => m.name === model)?.amazon) pick('') } // it doesn't say which, so staff pick
    else { pick(OTHER); setOther(d.name) }
    if (list.storage) setStorage(got('Storage'))
    setSoftware(got('Software')); setSerial(got('Serial number'))
  }
  const shared = / or |^Kindle$/.test(read?.name) // one answer for more than one model: picking which keeps what was read
  const m = list.models.find((x) => x.name === model) || (model === OTHER ? { name: other.trim(), group: '', any: true } : null)
  const name = m && (m.any ? m.name : list.maker(m) + m.name)
  const checks = m ? list.checks.filter(([, , , only]) => !only || only(m)) : []
  const readRows = (read?.rows || []).filter((r) => !/^(Model|Software|Serial number)$/.test(r.label) && !(list.storage && r.label === 'Storage'))
  const rows = m ? [
    { label: 'Model', value: name },
    m.size && { label: 'Screen size', value: m.size },
    storage && { label: 'Storage', value: storage },
    ...readRows,
    software.trim() && { label: 'Software', value: (/^[\d.]+$/.test(software.trim()) ? list.softwareLabel : '') + software.trim() },
    m.old && { label: 'Amazon support', value: 'Ended in May 2026. It can’t buy or download books, and once it’s reset it can’t be signed in to again', mark: 'check' },
    ...checks.filter(([label]) => answers[label]?.mark !== NONE).map(([label]) => lineOf(label, answers[label]) || { label, value: 'Not tested', mark: 'check' }),
    serial.trim() && { label: 'Serial number', value: serial.trim() },
  ].filter(Boolean).map((r) => ({ mark: '', ...r })) : []
  const v = verdict(rows)

  return (
    <div className="stack">
      {list.read === 'ereader' && <ReadEreader read={read} onRead={use} />}
      {list.read === 'stream' && <ReadStream android={state?.android} vega={m?.vega} read={read} onRead={use} />}
      <section className="card">
        <h2>Which one is it?</h2>
        <p className="muted">{list.where}</p>
        <div className="sku-row">
          <label className="field"><span className="muted small">Model</span>
            <select value={model} onChange={(e) => { pick(e.target.value); if (!shared) setRead(null) }}>
              <option value="">Pick one</option>
              {[...new Set(list.models.map((x) => x.group))].map((g) => (
                <optgroup key={g} label={g}>{list.models.filter((x) => x.group === g).map((x) => <option key={x.name}>{x.name}</option>)}</optgroup>
              ))}
              <option>{OTHER}</option>
            </select></label>
          {model === OTHER && <label className="field"><span className="muted small">Make and model</span>
            <input className="search" value={other} maxLength={80} onChange={(e) => setOther(e.target.value)} /></label>}
          {list.storage && <label className="field"><span className="muted small">Storage</span>
            <select value={storage} onChange={(e) => setStorage(e.target.value)}><option value="">Not sure</option>{list.storage.map((s) => <option key={s}>{s}</option>)}</select></label>}
          {list.software && <label className="field"><span className="muted small">{list.software}</span>
            <input className="search" value={software} maxLength={40} onChange={(e) => setSoftware(e.target.value)} /></label>}
          <label className="field"><span className="muted small">Serial number (stays on this computer)</span>
            <input className="search" value={serial} maxLength={30} autoComplete="off" spellCheck={false} onChange={(e) => setSerial(e.target.value.toUpperCase())} /></label>
        </div>
        {read && !m && read.name === 'Kindle' && <p className="note" role="alert">It doesn’t say which Kindle it is, so pick the model.</p>}
        {read && !m && read.name !== 'Kindle' && <p className="note" role="alert">It’s a {read.name.replace(/^Amazon /, '')}. They give the same code, so pick which one it is.</p>}
      </section>
      {m?.old && (
        <p className="note" role="alert"><b>Don’t reset or deregister this Kindle.</b> Amazon stopped supporting Kindles from 2012 and earlier in May 2026. Once it’s reset, nobody can sign in to it again.</p>
      )}
      {name ? (
        <>
          <section className="card">
            <h2>Checks</h2>
            {checks.map(([label, hint, options]) => (
              <div key={label}>
                <Ask label={label} options={options} row={answers[label]} onPick={(r) => setAnswers((a) => ({ ...a, [label]: r }))} />
                <p className="muted small" style={{ margin: '0 0 12px' }}>{hint}</p>
              </div>
            ))}
          </section>
          <section className={'card verdict ' + v.tone}>
            <p className="muted small">Suggested</p>
            <h2>{v.title}</h2>
            <p className="muted small">{list.foot}</p>
          </section>
          <SaveBar kind={list.kind} name={name} rows={rows} />
        </>
      ) : <p className="muted"><Icon name={list.icon} size={16} /> {model === OTHER ? 'Type what it is to start the checks.' : 'Pick the model to start the checks.'}</p>}
    </div>
  )
}

// Reading a Kobo or an older Kindle over its cable. Optional: the checks work without it.
function ReadEreader({ read, onRead }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const go = async () => {
    setBusy(true); setError('')
    try { onRead(await post('ereader')) } catch (e) { setError(e.message) }
    setBusy(false)
  }
  return (
    <section className="card">
      <h2>Fill in its details (optional)</h2>
      <p className="muted">Plug it into this computer, unlock it, and tap <b>Connect</b> if it asks. A Kobo gives its model, storage and software. A Kindle from before 2024 gives its storage and software. Newer Kindles and other makes have to be typed in.</p>
      <div className="actions">
        <button className="btn main" onClick={go} disabled={busy}>{busy ? 'Reading…' : read ? 'Read it again' : 'Read it'}</button>
        {read && <span className="tag pass">Read</span>}
      </div>
      {error && <p className="note" role="alert">{error}</p>}
    </section>
  )
}

// Reading a stick from the address its TV shows. Optional: the checks work without it.
function ReadStream({ android, vega, read, onRead }) {
  const [address, setAddress] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const go = async () => {
    setBusy(true); setError('')
    try { onRead(await post('stream', { address })) } catch (e) { setError(e.message) }
    setBusy(false)
  }
  return (
    <section className="card">
      <h2>Fill in its details (optional)</h2>
      {vega ? <p className="muted">This Fire Stick runs Amazon’s newer Vega system, which can’t be read. Do the checks below.</p> : (
        <>
          <p className="muted">Fire Sticks and Rokus can give their own details over the shop Wi-Fi. The stick has to be set up and signed in first. The 2025 Fire TV Stick 4K Select and the 2026 Fire Sticks can’t be read.</p>
          <ol className="steps">
            <li><b>Fire Stick:</b> in Settings, My Fire TV, About, press the top line 7 times. Go back to Developer Options and turn on <b>ADB debugging</b>. The address is in About, Network.</li>
            <li><b>Roku or Now TV:</b> the address is in Settings, Network, About. Nothing to turn on.</li>
            <li>Type the address and press <b>Read it</b>. If the TV asks to allow debugging, choose Allow.</li>
          </ol>
          <div className="actions">
            <input className="search code" style={{ width: 170 }} value={address} placeholder="192.168.1.50" maxLength={15} aria-label="Address shown on the TV"
              onChange={(e) => setAddress(e.target.value.replace(/[^\d.]/g, ''))} onKeyDown={(e) => e.key === 'Enter' && address && !busy && go()} />
            <button className="btn main" onClick={go} disabled={busy || !address}>{busy ? 'Reading…' : read ? 'Read it again' : 'Read it'}</button>
            {read && <span className="tag pass">Read</span>}
            {android !== 'ready' && <button className="btn" onClick={() => act('android')} disabled={android === 'getting'}>{android === 'getting' ? 'Getting the Android tool…' : 'Get the Android tool (needed for Fire Sticks)'}</button>}
          </div>
          {error && <p className="note" role="alert">{error}</p>}
        </>
      )}
    </section>
  )
}
