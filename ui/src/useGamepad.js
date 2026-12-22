// The first controller that's plugged in, read every frame: its buttons and sticks.
import { useEffect, useRef, useState } from 'react'

export function useGamepad() {
  const [pad, setPad] = useState(null)
  const raf = useRef(0)
  useEffect(() => {
    const tick = () => {
      const p = [...(navigator.getGamepads?.() || [])].find(Boolean)
      setPad(p ? { id: p.id, index: p.index, buttons: p.buttons.map((b) => b.value), axes: [...p.axes], ts: p.timestamp } : null)
      raf.current = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(raf.current)
  }, [])
  return pad
}

// Tidy controller names: "Guitar Hero (Vendor: 12ba Product: 0100)" → "Guitar Hero".
export const padName = (id) => (id || '').replace(/\s*\(.*?Vendor.*$/i, '').replace(/\s*\(STANDARD GAMEPAD.*$/i, '').trim() || 'Controller'
