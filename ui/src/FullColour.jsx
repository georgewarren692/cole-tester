// Plain colours over the whole screen, edge to edge, to show dead pixels, lines and uneven light. Drawn straight into
// the page body: inside a card it would only fill the card's part of the window.
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

const COLOURS = [['Red', '#FF0000'], ['Green', '#00FF00'], ['Blue', '#0000FF'], ['White', '#FFFFFF'], ['Black', '#000000'], ['Grey', '#808080']]

export default function FullColour({ onDone }) {
  const [i, setI] = useState(0)
  const [hint, setHint] = useState(true)
  const box = useRef(null), at = useRef(0), finish = useRef(onDone)
  finish.current = onDone
  const go = (n) => { at.current += n; if (at.current < 0) at.current = 0; at.current >= COLOURS.length ? finish.current() : setI(at.current) }

  useEffect(() => {
    let was = false
    box.current.requestFullscreen?.({ navigationUI: 'hide' }).then(() => { was = true }, () => {})
    const left = () => { if (was && !document.fullscreenElement) finish.current() } // Esc leaves full screen
    const key = (e) => {
      e.preventDefault(); e.stopPropagation()
      if (e.key === 'Escape') finish.current()
      else if (e.key === 'ArrowLeft') go(-1)
      else if (!e.repeat) go(1)
    }
    document.addEventListener('fullscreenchange', left)
    window.addEventListener('keydown', key, true)
    const t = setTimeout(() => setHint(false), 3500) // the words go, so they don't hide a fault
    return () => {
      clearTimeout(t); document.removeEventListener('fullscreenchange', left); window.removeEventListener('keydown', key, true)
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
    }
  }, [])

  return createPortal(
    <div ref={box} className={'fullcolour' + (hint ? '' : ' quiet')} style={{ background: COLOURS[i][1] }} onClick={() => go(1)}>
      {hint && <span>Click or press a key for the next colour. Look for dots, lines, marks or uneven light. Esc to stop.</span>}
    </div>, document.body)
}
