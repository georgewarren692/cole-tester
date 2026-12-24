// Kinect (Xbox 360 and Xbox One). Windows says which parts it sees and whether each works; the colour camera and
// microphones are tested live; the depth projector is checked by eye through a phone camera, which sees infrared.
import { picked } from './Ask.jsx'
import { useEffect, useRef, useState } from 'react'
import InputTest, { Waiting } from './InputTest.jsx'
import Icon from './Icon.jsx'
import { get } from './api.js'

const isKinect = (label) => /kinect|nui/i.test(label || '')

export default function Kinect() {
  const [k, setK] = useState(null)
  useEffect(() => {
    let stop = false, t
    const tick = () => get('kinect').then((d) => !stop && setK(d), () => {}).finally(() => { if (!stop) t = setTimeout(tick, 3000) })
    tick()
    return () => { stop = true; clearTimeout(t) }
  }, [])
  const parts = k?.parts || []
  if (!parts.length) {
    return (
      <Waiting icon={<Icon name="kinect" size={30} />} title={k?.checked ? 'No Kinect found yet' : 'Looking for a Kinect…'} error={k?.error} steps={[
        <>A Kinect needs Microsoft's <b>Kinect adapter for Windows</b> (a power and USB box). Plug the Kinect into it, the adapter into mains power, and its USB into a <b>USB 3</b> port (blue) for the Xbox One Kinect.</>,
        'The original Xbox 360 S and E Kinects use the same adapter idea; the first Xbox 360 Kinect came with its own power lead.',
        'Wait a minute while Windows sets it up. Its parts appear here.',
      ]} />
    )
  }
  return <KinectTest k={k} />
}

function KinectTest({ k }) {
  const video = useRef(null)
  const [cam, setCam] = useState(null)
  const [level, setLevel] = useState(0)
  const [heard, setHeard] = useState(0)
  const [ir, setIr] = useState(null)
  const [camError, setCamError] = useState('')
  const parts = k.parts
  const bad = parts.filter((p) => p.status !== 'OK')

  useEffect(() => {
    let stream, ctx, raf, stop = false
    ;(async () => {
      try {
        await navigator.mediaDevices.getUserMedia({ video: true, audio: true }).then((s) => s.getTracks().forEach((t) => t.stop()))
        const devs = await navigator.mediaDevices.enumerateDevices()
        const v = devs.find((d) => d.kind === 'videoinput' && isKinect(d.label)), a = devs.find((d) => d.kind === 'audioinput' && isKinect(d.label))
        if (!v) { setCamError("Windows hasn't made the Kinect camera available. If a part below shows a problem, unplug the adapter for 10 seconds."); return }
        stream = await navigator.mediaDevices.getUserMedia({ video: { deviceId: { exact: v.deviceId }, width: { ideal: 1920 } }, audio: a ? { deviceId: { exact: a.deviceId } } : false })
        if (stop) return stream.getTracks().forEach((t) => t.stop())
        video.current.srcObject = stream
        const set = stream.getVideoTracks()[0].getSettings()
        setCam({ name: v.label, size: set.width + ' × ' + set.height, mic: !!a })
        if (a) {
          ctx = new AudioContext()
          const an = ctx.createAnalyser(), buf = new Uint8Array(512)
          ctx.createMediaStreamSource(stream).connect(an)
          const tick = () => { an.getByteTimeDomainData(buf); let m = 0; for (const x of buf) m = Math.max(m, Math.abs(x - 128)); setLevel(m); setHeard((h) => Math.max(h, m)); raf = requestAnimationFrame(tick) }
          tick()
        }
      } catch (e) { setCamError("Couldn't open the Kinect camera: " + e.message) }
    })()
    return () => { stop = true; cancelAnimationFrame(raf); stream?.getTracks().forEach((t) => t.stop()); ctx?.close() }
  }, [])

  const seen = new Set([...(bad.length ? [] : ['windows']), ...(cam ? ['camera'] : []), ...(heard > 20 ? ['mic'] : []), ...(ir === 'pass' ? ['ir'] : [])])
  return (
    <InputTest kind="kinect" name={k.model} seen={seen}
      parts={[{ id: 'windows', label: 'All parts working in Windows' }, { id: 'camera', label: 'Colour camera' }, { id: 'mic', label: 'Microphones' }, { id: 'ir', label: 'Depth projector' }]}
      picture={
        <div className="kinect-art">
          <div className="kinect-bar"><span className="k-eye" /><span className={'k-lens' + (cam ? ' on' : '')} /><span className="k-eye" /><span className={'k-led' + (bad.length ? ' bad' : '')} /></div>
          <div className="kinect-stand" />
          <video ref={video} className="webcam" autoPlay playsInline muted hidden={!cam} />
          {camError && <p className="note">{camError}</p>}
          <ul className="k-parts">
            {parts.map((p, i) => (
              <li key={p.name + i} style={{ '--i': i }}>
                <span className={'tag ' + (p.status === 'OK' ? 'pass' : 'fail')}>{p.status === 'OK' ? 'Working' : 'Problem'}</span>{p.name}
              </li>
            ))}
          </ul>
        </div>
      }
      hint="Talk near it to test the microphones, then do the infrared check below."
      live={
        <div className="kinect-live">
          <span className="muted small">Microphones</span>
          <div className="meter"><i style={{ width: Math.min(100, level * 1.4) + '%' }} /></div>
          {cam && <p className="muted small">{cam.size}</p>}
        </div>
      }
      extra={[
        ...parts.map((p) => ({ label: p.name, value: p.status === 'OK' ? 'Working' : 'Windows reports a problem' + (p.problem ? ' (' + p.problem.replace(/^CM_PROB_/, '').toLowerCase().replace(/_/g, ' ') + ')' : ''), mark: p.status === 'OK' ? 'pass' : 'fail' })),
        cam && { label: 'Camera picture', value: cam.size },
        ir === 'fail' && { label: 'Depth projector', value: 'No infrared light seen', mark: 'fail' },
      ].filter(Boolean)}>
      <section className="card">
        <h2>Depth projector</h2>
        <p className="muted">The depth sensor works by shining infrared light, which eyes can't see but most phone front cameras can. Open a phone's selfie camera and point it at the Kinect's front.</p>
        <div className="ask">
          <span>Do you see a glow or a pattern of red dots?</span>
          <div className="actions">
            <button className={picked(ir === 'pass', 'pass')} onClick={() => setIr('pass')}>Yes</button>
            <button className={picked(ir === 'fail', 'fail')} onClick={() => setIr('fail')}>No</button>
          </div>
        </div>
      </section>
    </InputTest>
  )
}
