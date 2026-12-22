// Drives and memory cards: health from Windows, then a size and speed check that proves it holds what it says.
import { useEffect, useState } from 'react'
import Icon from './Icon.jsx'
import Result from './Result.jsx'
import SaveBar from './SaveBar.jsx'
import { get, post } from './api.js'

const gb = (b) => (b / 1e9).toFixed(1) + ' GB'

function Check({ c, letter }) {
  if (!c) return null
  const busy = c.phase === 'writing' || c.phase === 'reading'
  const pct = c.total ? Math.round((c.done / c.total) * 100) : 0
  return (
    <div className="drivecheck">
      {busy && (
        <>
          <p className="busy"><span className="spinner" />{c.phase === 'writing' ? 'Writing test data' : 'Reading it back'}: {gb(c.done)} of {gb(c.total)}
            {c.phase === 'writing' && c.write > 0 && <> · {c.write.toFixed(0)} MB/s</>}{c.phase === 'reading' && c.read > 0 && <> · {c.read.toFixed(0)} MB/s</>}</p>
          <div className="bar"><span style={{ width: (c.phase === 'reading' ? 50 + pct / 2 : pct / 2) + '%' }} /></div>
          <div className="actions"><button className="btn ghost" onClick={() => post('drivestop', { letter })}>Stop</button></div>
        </>
      )}
      {c.phase === 'stopped' && <p className="muted">Stopped. The test files have been removed.</p>}
      {c.phase === 'error' && <p className="note">{c.message}</p>}
    </div>
  )
}

export default function Drives() {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let stop = false, t
    const tick = () => get('drives').then((d) => !stop && setData(d), () => {}).finally(() => { if (!stop) t = setTimeout(tick, 1500) })
    tick()
    return () => { stop = true; clearTimeout(t) }
  }, [])
  const run = (letter, full) => { setError(''); post('drivecheck', { letter, full }).catch((e) => setError(e.message)) }
  const list = data?.drives || []

  return (
    <div className="stack">
      {error && <p className="note" role="alert">{error}</p>}
      {list.map((d) => {
        const letter = d.id.slice(6), c = data.checks?.[letter], busy = c && (c.phase === 'writing' || c.phase === 'reading')
        return (
          <div className="stack" key={d.id}>
            <Result d={d} />
            <section className="card">
              <h2>Real size and speed</h2>
              <p className="muted">Writes test files into its free space, reads them back, then deletes them. Files already on it aren't touched. The full check proves a fake (a small chip sold as a big one) but can take an hour on a big drive.</p>
              <Check c={c} letter={letter} />
              {!busy && (
                <div className="actions">
                  <button className="btn main" onClick={() => run(letter, false)}>Quick check (1 GB)</button>
                  <button className="btn" onClick={() => run(letter, true)}>Full size check</button>
                </div>
              )}
            </section>
            {!busy && <SaveBar key={d.rows.length} kind="drive" name={d.name} rows={d.rows} />}
          </div>
        )
      })}
      <section className="card">
        <h2>{list.length ? 'Plug in another' : data ? 'No drive found yet' : 'Looking for drives…'}</h2>
        <ol className="steps">
          <li>Plug in the USB stick, external drive, or memory card (in a card reader).</li>
          <li>It appears here in a few seconds. The Windows drive is never shown.</li>
          <li>Health and wear need COLE Tester opened as administrator on some drives; memory cards don't report them at all.</li>
        </ol>
        {data?.error && <p className="note">{data.error}</p>}
      </section>
    </div>
  )
}
