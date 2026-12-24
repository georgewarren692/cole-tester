// Tests that run in the older test page (controllers, wheels, keyboards, mice, sound), shown inside the app until
// each one is rebuilt here. On its Result step the page hands over its report lines, for the same SKU box, Save,
// print and PDF as every other test.
import { useEffect, useRef, useState } from 'react'
import SaveBar from './SaveBar.jsx'

export default function SuiteTest({ test }) {
  const frame = useRef(null)
  const [result, setResult] = useState(null)
  useEffect(() => {
    const hear = (e) => {
      if (e.origin === location.origin && e.source === frame.current?.contentWindow && e.data && 'suite' in e.data) setResult(e.data.suite)
    }
    addEventListener('message', hear)
    return () => removeEventListener('message', hear)
  }, [])
  return (
    <div className="stack">
      <iframe ref={frame} className={'suite' + (result ? ' short' : '')} title={test.name} src={`/suite.html?embed&cat=${test.id}`}
        allow="gamepad; microphone; clipboard-write; autoplay" />
      {result && <SaveBar kind={test.id} name={result.name} rows={result.rows} note={result.notes} />}
    </div>
  )
}
