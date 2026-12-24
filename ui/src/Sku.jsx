// The SKU box on every test, and whether COLE has the test yet.
import { useEffect, useState } from 'react'
import { get } from './api.js'

// Type it or scan the label's barcode (a scanner types it and presses Enter).
export function SkuBox({ value, onChange, onEnter }) {
  return (
    <label className="field sku-box">
      <span className="muted small">SKU (type or scan it, or add it later in History)</span>
      <input className="search" value={value} maxLength={20} autoComplete="off" spellCheck={false} placeholder="WC056651"
        onChange={(e) => onChange(e.target.value.toUpperCase())} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); onEnter?.() } }} />
    </label>
  )
}

// Follows a test that was just saved until COLE has it.
export function useSent(saved) {
  const [test, setTest] = useState(null)
  useEffect(() => {
    setTest(null)
    if (saved?.cole !== 'waiting') return
    const t = setInterval(() => get('history/one?id=' + saved.id).then((s) => { if (s) setTest(s); if (s && s.cole !== 'waiting') clearInterval(t) }, () => {}), 1000)
    return () => clearInterval(t)
  }, [saved])
  return test
}

export function ColeStatus({ test }) {
  if (test.cole === 'sent') return <span className="tag pass">Sent to COLE{test.coleNote ? ': ' + test.coleNote : '. Used when ' + test.sku + ' arrives'}</span>
  if (test.cole === 'refused') return <span className="tag fail">COLE didn't take it: {test.coleNote}</span>
  if (test.cole === 'waiting') return <span className="tag check">Waiting to send to COLE</span>
  if (test.cole === 'sku') return <span className="tag check">Waiting for SKU</span>
  return null
}
