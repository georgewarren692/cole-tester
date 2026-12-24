// The printed report. Only drawn while printing, straight into the page body, so the screens don't print with it.
import { createPortal } from 'react-dom'
import { faultsOf, verdict } from './api.js'

const WORDS = { pass: 'Fine', check: 'Check', fail: 'Problem' }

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
            <tr key={i} className={r.mark || undefined}><th>{r.label}</th><td>{r.value}</td><td className={'r-mark ' + (r.mark || '')}>{WORDS[r.mark] || ''}</td></tr>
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
