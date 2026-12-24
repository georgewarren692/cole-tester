// Getting a report out: print it, or save it as a PDF (for a computer with no printer). printing is true while the
// report has to be on the page.
import { useEffect, useState } from 'react'
import { desktop } from './api.js'

const drawn = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))

export function useReport() {
  const [printing, setPrinting] = useState(false)
  const print = async () => {
    setPrinting(true)
    const done = () => { setPrinting(false); window.removeEventListener('afterprint', done) }
    window.addEventListener('afterprint', done)
    await drawn(); window.print()
  }
  // Gives {path} once saved, {} if staff closed the save box.
  const pdf = async (name) => {
    if (!desktop?.savePdf) { await print(); return {} }
    setPrinting(true)
    await drawn()
    try {
      const r = await desktop.savePdf(name + ' test report ' + new Date().toLocaleDateString('en-GB').replaceAll('/', '-'))
      if (r?.error) throw new Error(r.error)
      return r || {}
    } finally { setPrinting(false) }
  }
  return { printing, print, pdf }
}

// Whether this computer has a real printer: true, false, or null when it isn't known.
export function useHasPrinter() {
  const [has, setHas] = useState(null)
  useEffect(() => { desktop?.printers?.().then((p) => setHas(p.length > 0), () => {}) }, [])
  return has
}
