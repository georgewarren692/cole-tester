// Webcams and USB microphones: the picture, its sharpness and resolution, and the microphone level.
import { useEffect, useRef, useState } from 'react'
import SaveBar from './SaveBar.jsx'

export default function Webcam() {
  const [cams, setCams] = useState([])
  const [mics, setMics] = useState([])
  const [cam, setCam] = useState('')
  const [mic, setMic] = useState('')
  const [info, setInfo] = useState('')
  const [level, setLevel] = useState(0)
  const [loudest, setLoudest] = useState(0)
  const [error, setError] = useState('')
  const [answers, setAnswers] = useState({})
  const video = useRef(null)

  const list = () => navigator.mediaDevices.enumerateDevices().then((d) => {
    setCams(d.filter((x) => x.kind === 'videoinput'))
    setMics(d.filter((x) => x.kind === 'audioinput'))
  })
  useEffect(() => { list(); navigator.mediaDevices.ondevicechange = list; return () => { navigator.mediaDevices.ondevicechange = null } }, [])

  useEffect(() => {
    let stream, ctx, raf, stop = false
    setError(''); setLoudest(0)
    navigator.mediaDevices.getUserMedia({
      video: cam ? { deviceId: { exact: cam }, width: { ideal: 3840 }, height: { ideal: 2160 } } : { width: { ideal: 3840 } },
      audio: mic ? { deviceId: { exact: mic } } : true,
    }).then((s) => {
      if (stop) { s.getTracks().forEach((t) => t.stop()); return }
      stream = s
      video.current.srcObject = s
      const v = s.getVideoTracks()[0], set = v.getSettings()
      setInfo(`${set.width} × ${set.height}${set.frameRate ? ', ' + Math.round(set.frameRate) + ' fps' : ''}`)
      if (!cam) setCam(set.deviceId || '')
      list() // names only show once allowed
      ctx = new AudioContext()
      const an = ctx.createAnalyser(), buf = new Uint8Array(512)
      ctx.createMediaStreamSource(s).connect(an)
      const tick = () => { an.getByteTimeDomainData(buf); let m = 0; for (const x of buf) m = Math.max(m, Math.abs(x - 128)); setLevel(m); setLoudest((l) => Math.max(l, m)); raf = requestAnimationFrame(tick) }
      tick()
    }, (e) => setError(e.name === 'NotFoundError' ? 'No webcam found. Plug one in.' : e.name === 'NotReadableError' ? 'Another app is using the camera. Close it and try again.' : "Couldn't open the camera: " + e.message))
    return () => { stop = true; cancelAnimationFrame(raf); stream?.getTracks().forEach((t) => t.stop()); ctx?.close() }
  }, [cam, mic])

  const camName = cams.find((c) => c.deviceId === cam)?.label || 'Webcam'
  const ask = (id, label, opts) => (
    <div className="ask">
      <span>{label}</span>
      <div className="actions">{opts.map(([text, mark, value]) => (
        <button key={text} className={'btn' + (answers[id]?.value === value ? ' main' : '')} onClick={() => setAnswers((a) => ({ ...a, [id]: { label, value, mark } }))}>{text}</button>
      ))}</div>
    </div>
  )
  const rows = [
    { label: 'Webcam', value: camName },
    info && { label: 'Picture', value: info },
    { label: 'Microphone level', value: loudest > 20 ? 'Picks up sound' : 'Nothing heard yet', mark: loudest > 20 ? 'pass' : 'check' },
    ...Object.values(answers),
  ].filter(Boolean)

  return (
    <div className="stack">
      <section className="card">
        <div className="two">
          <label className="field"><span className="muted small">Camera</span>
            <select value={cam} onChange={(e) => setCam(e.target.value)}>{cams.map((c, i) => <option key={c.deviceId || i} value={c.deviceId}>{c.label || 'Camera ' + (i + 1)}</option>)}</select></label>
          <label className="field"><span className="muted small">Microphone</span>
            <select value={mic} onChange={(e) => setMic(e.target.value)}><option value="">Default</option>{mics.map((c, i) => <option key={c.deviceId || i} value={c.deviceId}>{c.label || 'Microphone ' + (i + 1)}</option>)}</select></label>
        </div>
        {error && <p className="note" role="alert">{error}</p>}
        <video ref={video} className="webcam" autoPlay playsInline muted />
        <p className="muted small">{info ? 'Best it gives: ' + info : 'Opening the camera…'}</p>
        <span className="muted small">Microphone: talk or clap</span>
        <div className="meter"><i style={{ width: Math.min(100, level * 1.4) + '%' }} /></div>
      </section>
      <section className="card">
        <h2>Check</h2>
        {ask('pic', 'Picture', [['Sharp and clear', 'pass', 'Sharp and clear'], ['Blurry, spots or lines', 'check', 'Blurry, spots or lines'], ['No picture', 'fail', 'No picture']])}
        {ask('mic', 'Microphone', [['Works', 'pass', 'Works'], ['Not working', 'fail', 'Not working'], ['Hasn\'t got one', '', 'Not fitted']])}
      </section>
      {Object.keys(answers).length > 0 && <SaveBar kind="webcam" name={camName} rows={rows} />}
    </div>
  )
}
