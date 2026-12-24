// One question with answer buttons. The picked answer takes its colour (green, amber, red), and a note box opens so
// staff can say exactly what they saw.
// row: {pick, value, mark, note}. options: [[button text, mark, words for the report]].
export default function Ask({ label, options, row, onPick }) {
  return (
    <div className="ask">
      <span>{label}</span>
      <div className="actions">
        {options.map(([text, mark, value]) => {
          const on = row?.pick === text
          return <button key={text} type="button" aria-pressed={on} className={picked(on, mark)} onClick={() => onPick({ note: row?.note || '', pick: text, value, mark })}>{text}</button>
        })}
      </div>
      {row?.pick && (
        <input className={'ask-note ' + (row.mark || '')} value={row.note || ''} maxLength={200} aria-label={'Note about ' + label}
          placeholder={row.mark === 'fail' || row.mark === 'check' ? 'What’s wrong? This goes in the report' : 'Add a note for the report (optional)'}
          onChange={(e) => onPick({ ...row, note: e.target.value })} />
      )}
    </div>
  )
}

// The look of an answer button. Used by every test, so a picked answer looks the same everywhere.
export const picked = (on, mark) => 'btn' + (on ? ' ' + (mark || 'main') + ' on' : '')

// The report's words for an answer: what was picked, any dead parts, and the note.
export function lineOf(label, r) {
  if (!r) return null
  const dead = r.dead || []
  const value = dead.length ? 'Not working: ' + dead.join(', ') : r.value
  if (!value && !r.note) return null
  return { label, value: [value, r.note?.trim() && 'Note: ' + r.note.trim()].filter(Boolean).join('. '), mark: dead.length ? 'fail' : r.mark || '' }
}
