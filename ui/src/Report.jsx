// The printed report. Only drawn while printing, straight into the page body, so the screens don't print with it.
import { createPortal } from 'react-dom'
import { faultsOf, verdict } from './api.js'

// The result column: a green tick, a red cross, "Check", or "Unchecked" for a part nobody tested. Plain facts
// (the processor, the serial number) have nothing to judge, so theirs is blank. Drawn, so every printer shows them.
function Mark({ row }) {
  if (/^Not (tested|tried)/.test(row.label) || /^Not (tested|tried)/.test(row.value)) return <span className="r-un">Unchecked</span>
  if (row.mark === 'pass') return <svg viewBox="0 0 20 20" role="img" aria-label="Passed"><path d="M3 10.5l4.5 4.5L17 5" stroke="#15803D" /></svg>
  if (row.mark === 'fail') return <svg viewBox="0 0 20 20" role="img" aria-label="Failed"><path d="M4 4l12 12M16 4L4 16" stroke="#B91C1C" /></svg>
  return row.mark === 'check' ? 'Check' : null
}

export default function Report({ test, printing }) {
  if (!printing) return null
  const v = verdict(test.rows || [])
  const faults = faultsOf(test.rows)
  const when = test.when ? new Date(test.when) : new Date()
  return createPortal(
    <div className="report">
      <header>
        <div><b>New &amp; Used Trading Ltd</b><span>Test report</span></div>
        <div className="r-meta">{when.toLocaleString('en-GB', { dateStyle: 'long', timeStyle: 'short' })}{test.staff ? <><br />Tested by {test.staff}</> : null}</div>
      </header>
      <h1>{test.name}</h1>
      <p className={'r-verdict ' + v.tone}>{test.verdict || v.title}</p>
      <table>
        <tbody>
          {(test.rows || []).map((r, i) => (
            <tr key={i} className={r.mark || undefined}><th>{r.label}</th><td>{r.value}</td><td className={'r-mark ' + (r.mark || '')}><Mark row={r} /></td></tr>
          ))}
        </tbody>
      </table>
      {(faults.length > 0 || test.notes) && (
        <section className="r-faults">
          <h2>Faults and notes</h2>
          {faults.map((r, i) => <p key={i} className={r.mark}><b>{r.label}:</b> {r.value}</p>)}
          {test.notes && <p className={'notes ' + (faults.some((r) => r.mark === 'fail') ? 'fail' : 'check')}><b>Notes:</b> {test.notes}</p>}
        </section>
      )}
      <footer>Checked with COLE Tester. Stolen, blacklisted or finance status is not part of this test.</footer>
    </div>,
    document.body,
  )
}
