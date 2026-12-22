// Phones and cameras: what the engine has read, and what to do to get one read.
import { useState } from 'react'
import Icon from './Icon.jsx'
import Diagnostic from './Diagnostic.jsx'
import PhoneChecks, { rowsOf } from './PhoneChecks.jsx'
import SensorChecks from './SensorChecks.jsx'
import SaveBar from './SaveBar.jsx'
import BatteryEntry, { batteryRows } from './BatteryEntry.jsx'
import ImeiEntry, { imeiRows } from './ImeiEntry.jsx'
import { act } from './api.js'

export default function Devices({ test, state }) {
  const [looking, setLooking] = useState(false)
  const list = (state?.devices || []).filter((d) => d.kind === test.kind)
  const tests = state?.phoneTests || {}
  const [sensor, setSensor] = useState({})
  const [manual, setManual] = useState(false)
  const [battery, setBattery] = useState({})
  const [imei, setImei] = useState({})
  const again = () => { setLooking(true); act('again').finally(() => setTimeout(() => setLooking(false), 4000)) }
  return (
    <div className="stack">
      {list.map((d) => test.kind === 'phone' ? (
        <Diagnostic key={d.id} d={d} extra={[...batteryRows(battery[d.id], d.id.startsWith('android:')), ...imeiRows(imei[d.id]), ...rowsOf(tests[d.id])]}>
          {(d.asks || []).includes('battery') && <BatteryEntry d={d} value={battery[d.id]} onChange={(b) => setBattery((x) => ({ ...x, [d.id]: b }))} />}
          {(d.asks || []).includes('imei') && <ImeiEntry value={imei[d.id]} onChange={(b) => setImei((x) => ({ ...x, [d.id]: b }))} />}
          <PhoneChecks device={d.id} session={tests[d.id]} />
        </Diagnostic>
      ) : (
        <Diagnostic key={d.id} d={d} extra={sensor[d.id] || []}><SensorChecks onRows={(rows) => setSensor((s) => ({ ...s, [d.id]: rows }))} /></Diagnostic>
      ))}
      {test.kind === 'phone' && (manual || tests.manual) && (
        <>
          <PhoneChecks device="manual" session={tests.manual} />
          {rowsOf(tests.manual).length > 0 && <SaveBar kind="phone" name={tests.manual?.phone || 'Phone'} rows={rowsOf(tests.manual)} />}
        </>
      )}
      <section className="card">
        <h2>{list.length ? 'Plug in another' : test.kind === 'camera' ? 'No camera found yet' : 'No phone found yet'}</h2>
        {test.kind === 'camera' ? (
          <ol className="steps">
            <li>Take <b>one new photo</b> with the camera, saved as a normal JPEG.</li>
            <li>Plug the camera in and switch it on, or put its memory card in a card reader.</li>
            <li>Wait up to a minute. Most Nikon, Sony, Pentax and newer Fujifilm cameras give a count; most Canons don't.</li>
          </ol>
        ) : (
          <div className="two">
            <div>
              <h3>iPhone or iPad</h3>
              <p>{state?.apple ? <>Unlock it, plug it in and tap <b>Trust</b>, then type its passcode.</> : <>This computer needs Apple's free <b>Apple Devices</b> app. Get it from the Microsoft Store and open it once.</>}</p>
            </div>
            <div>
              <h3>Android</h3>
              {state?.android === 'ready' ? (
                <p>In Settings, About phone, tap Build number 7 times. Then in Developer options turn on <b>USB debugging</b>, plug it in and tap <b>Allow</b>. Turn it off again afterwards.</p>
              ) : state?.android === 'getting' ? (
                <p className="busy"><span className="spinner" />Getting Google's Android tool…</p>
              ) : (
                <>
                  <p>{state?.android === 'failed' ? "The Android tool didn't download. Check the internet and try again." : "This computer needs Google's free Android tool. It downloads once, straight from Google."}</p>
                  <button className="btn" onClick={() => act('android')}>Get the Android tool</button>
                </>
              )}
            </div>
          </div>
        )}
        <div className="actions">
          {test.kind === 'phone' && !manual && !tests.manual && <button className="btn" onClick={() => setManual(true)}><Icon name="qr" size={16} />Test a phone without a cable</button>}
          <button className="btn" onClick={again} disabled={looking}><Icon name="refresh" size={16} />{looking ? 'Looking again…' : 'Check again'}</button>
        </div>
        {test.kind === 'phone' && <p className="muted small">COLE Tester can't tell whether a phone is stolen, blacklisted or on finance. Check that separately.</p>}
      </section>
    </div>
  )
}
