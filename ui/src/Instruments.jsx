// Guitars, drums and dance mats that plug in by USB (or a USB dongle): Xbox 360, PS3, Wii U, PS4 and PS2 with an
// adapter. Every make reports its buttons differently, so staff press each part when asked: that teaches COLE Tester
// the layout and tests the part at the same time. Analog parts (whammy, tilt) must go through their whole range.
import { useEffect, useMemo, useRef, useState } from 'react'
import InputTest, { Waiting } from './InputTest.jsx'
import Icon from './Icon.jsx'
import { padName, useGamepad } from './useGamepad.js'

const GREEN = '#22C55E', RED = '#EF4444', YELLOW = '#EAB308', BLUE = '#3B82F6', ORANGE = '#F97316'

export const KINDS = {
  guitar: {
    title: 'Guitar', parts: [
      { id: 'green', label: 'Green fret', color: GREEN }, { id: 'red', label: 'Red fret', color: RED }, { id: 'yellow', label: 'Yellow fret', color: YELLOW },
      { id: 'blue', label: 'Blue fret', color: BLUE }, { id: 'orange', label: 'Orange fret', color: ORANGE },
      { id: 'up', label: 'Strum up' }, { id: 'down', label: 'Strum down' },
      { id: 'whammy', label: 'Whammy bar', analog: true, ask: 'Push the whammy bar all the way, then let go' },
      { id: 'tilt', label: 'Tilt (star power)', analog: true, ask: 'Lift the guitar neck straight up, then back down' },
      { id: 'start', label: 'Start' }, { id: 'select', label: 'Select / Back' },
    ],
  },
  drums: {
    title: 'Drums', parts: [
      { id: 'red', label: 'Red pad', color: RED }, { id: 'yellow', label: 'Yellow pad', color: YELLOW }, { id: 'blue', label: 'Blue pad', color: BLUE },
      { id: 'green', label: 'Green pad', color: GREEN }, { id: 'ycym', label: 'Yellow cymbal', color: YELLOW }, { id: 'orange', label: 'Orange cymbal', color: ORANGE },
      { id: 'kick', label: 'Kick pedal' }, { id: 'start', label: 'Start' }, { id: 'select', label: 'Select / Back' },
    ],
  },
  mat: {
    title: 'Dance mat', parts: [
      { id: 'up', label: 'Up' }, { id: 'down', label: 'Down' }, { id: 'left', label: 'Left' }, { id: 'right', label: 'Right' },
      { id: 'ul', label: 'Up-left corner' }, { id: 'ur', label: 'Up-right corner' }, { id: 'start', label: 'Start' }, { id: 'select', label: 'Select / Back' },
    ],
  },
}

// What changed since the step began: a button pressed, or an axis (or d-pad hat) moved to a new place.
function change(pad, base) {
  for (let i = 0; i < pad.buttons.length; i++) if (pad.buttons[i] > 0.5 && (base.buttons[i] ?? 0) <= 0.5) return { t: 'b', i }
  for (let i = 0; i < pad.axes.length; i++) if (Math.abs(pad.axes[i] - (base.axes[i] ?? 0)) > 0.5) return { t: 'a', i, v: pad.axes[i], rest: base.axes[i] ?? 0 }
  return null
}
const same = (a, b) => a.t === b.t && a.i === b.i && (a.t === 'b' || Math.abs(a.v - b.v) < 0.2)
const pressed = (pad, bind) => !!bind && (bind.t === 'b' ? pad.buttons[bind.i] > 0.5 : Math.abs(pad.axes[bind.i] - bind.v) < 0.2)

export default function Instruments({ start = 'guitar' }) {
  const pad = useGamepad()
  const [kind, setKind] = useState(start)
  const [binds, setBinds] = useState({})     // part -> binding
  const [skipped, setSkipped] = useState(new Set())
  const [range, setRange] = useState({})     // analog part -> {lo, hi}
  const [hits, setHits] = useState({})       // part -> times hit, for the ripple
  const base = useRef(null)
  const was = useRef({})
  const all = KINDS[kind].parts
  const parts = all.filter((p) => !skipped.has(p.id))
  const step = parts.find((p) => !binds[p.id])

  const reset = (k = kind) => { setKind(k); setBinds({}); setSkipped(new Set()); setRange({}); setHits({}); base.current = null }
  useEffect(() => { base.current = null }, [step?.id])

  useEffect(() => {
    if (!pad) return
    // Learning: wait for something new that isn't already a part.
    if (step) {
      if (!base.current) { base.current = pad; return }
      const c = change(pad, base.current)
      if (c && !Object.values(binds).some((b) => same(b, c))) {
        setBinds((b) => ({ ...b, [step.id]: c }))
        if (step.analog && c.t === 'a') setRange((r) => ({ ...r, [step.id]: { lo: Math.min(c.v, c.rest), hi: Math.max(c.v, c.rest) } }))
        setHits((h) => ({ ...h, [step.id]: (h[step.id] || 0) + 1 }))
      }
    }
    // Live: ripples on each new press, and how far each analog part has travelled.
    for (const p of parts) {
      const b = binds[p.id]
      if (!b) continue
      const on = pressed(pad, b) || (p.analog && b.t === 'a' && Math.abs(pad.axes[b.i] - b.rest) > 0.3)
      if (on && !was.current[p.id]) setHits((h) => ({ ...h, [p.id]: (h[p.id] || 0) + 1 }))
      was.current[p.id] = on
      if (p.analog && b.t === 'a') {
        const v = pad.axes[b.i]
        setRange((r) => (r[p.id] && v >= r[p.id].lo && v <= r[p.id].hi ? r : { ...r, [p.id]: { lo: Math.min(r[p.id]?.lo ?? v, v), hi: Math.max(r[p.id]?.hi ?? v, v) } }))
      }
    }
  }, [pad]) // eslint-disable-line react-hooks/exhaustive-deps

  const seen = useMemo(() => new Set(parts.filter((p) => binds[p.id] && (!p.analog || binds[p.id].t === 'b' || (range[p.id] && range[p.id].hi - range[p.id].lo > 0.9))).map((p) => p.id)), [parts, binds, range])
  const live = (id) => (pad && binds[id] ? pressed(pad, binds[id]) || (binds[id].t === 'a' && Math.abs(pad.axes[binds[id].i] - binds[id].rest) > 0.3) : false)
  const level = (id) => (pad && binds[id]?.t === 'a' ? Math.min(1, Math.abs(pad.axes[binds[id].i] - binds[id].rest) / 2) : live(id) ? 1 : 0)

  const tabs = (
    <div className="seg" role="tablist" aria-label="What is it?">
      {Object.entries(KINDS).map(([k, v]) => <button key={k} role="tab" aria-selected={kind === k} className={kind === k ? 'on' : ''} onClick={() => reset(k)}>{v.title}</button>)}
    </div>
  )

  if (!pad) {
    return (
      <div className="stack">
        {tabs}
        <Waiting icon={<Icon name="pad" size={30} />} title="Plug in the guitar, drums or dance mat" steps={[
          'Xbox 360 wired: plug it straight in. Wireless ones need the Xbox 360 wireless receiver for Windows.',
          'PS3, Wii U and PS4 ones: plug in its own USB dongle, then switch the guitar or drums on (press the PS or Home button).',
          'PS2 ones and most dance mats: use a PS2-to-USB adapter, or plug the mat\u2019s USB lead in.',
          'Press any button on it. It appears here straight away.',
        ]} />
      </div>
    )
  }

  const picture = kind === 'guitar' ? <GuitarArt live={live} level={level} hits={hits} step={step?.id} has={(id) => !skipped.has(id)} />
    : kind === 'drums' ? <DrumArt live={live} hits={hits} step={step?.id} has={(id) => !skipped.has(id)} />
    : <MatArt live={live} hits={hits} step={step?.id} has={(id) => !skipped.has(id)} />

  return (
    <div className="stack">
      {tabs}
      <InputTest key={kind} kind="instrument" name={padName(pad.id) + ' (' + KINDS[kind].title.toLowerCase() + ')'} parts={parts} seen={seen} picture={picture}
        hint={step ? (step.ask || `Press ${step.label.toLowerCase()}`) : 'Now play it: every part lights up. Check nothing sticks or double-triggers.'}
        live={step && (
          <div className="learn">
            <p className="learn-now"><span className="learn-dot" />Waiting for <b>{step.label.toLowerCase()}</b></p>
            <div className="learn-btns">
              <button className="btn small-btn2" onClick={() => setSkipped((s) => new Set(s).add(step.id))}>It hasn't got one</button>
              <button className="btn small-btn2" onClick={() => setBinds((b) => ({ ...b, [step.id]: { t: 'x' } }))}>Doesn't work</button>
            </div>
          </div>
        )}
        extra={[
          ...parts.filter((p) => binds[p.id]?.t === 'x').map((p) => ({ label: p.label, value: "Doesn't work", mark: 'fail' })),
          ...parts.filter((p) => p.analog && binds[p.id]?.t === 'a' && !seen.has(p.id)).map((p) => ({ label: p.label, value: 'Only part of its travel', mark: 'check' })),
        ]}>
        <div className="actions"><button className="btn ghost" onClick={() => reset()}><Icon name="refresh" size={16} />Start again</button></div>
      </InputTest>
    </div>
  )
}

// ── The pictures. Each part: pale when idle, bright when pressed, a pulsing outline when it's the one to press. ──

const cls = (p, live, step) => 'part-art' + (live(p) ? ' lit' : '') + (step === p ? ' ask' : '')

export function GuitarArt({ live, level, hits, step, has }) {
  const frets = [['green', GREEN], ['red', RED], ['yellow', YELLOW], ['blue', BLUE], ['orange', ORANGE]]
  const tilt = level('tilt') * -14
  return (
    <svg viewBox="0 0 560 260" className="art guitar" role="img" aria-label="Guitar">
      <g style={{ transform: `rotate(${tilt}deg)`, transformOrigin: '420px 150px', transition: 'transform .15s' }}>
        <rect x="20" y="118" width="330" height="40" rx="8" className="g-neck" />
        {[60, 110, 160, 210, 260].map((x) => <line key={x} x1={x} y1="118" x2={x} y2="158" className="g-fretline" />)}
        {frets.map(([id, c], i) => has(id) && (
          <g key={id} className={cls(id, live, step)} style={{ '--c': c }}>
            <rect x={78 + i * 50} y="124" width="34" height="28" rx="7" className="fret" />
            {hits[id] > 0 && <rect key={hits[id]} x={78 + i * 50} y="124" width="34" height="28" rx="7" className="burst" />}
          </g>
        ))}
        <path d="M340 92 C 380 60, 470 60, 520 100 C 560 130, 560 180, 515 205 C 470 232, 380 225, 340 190 C 325 175, 325 110, 340 92 Z" className="g-body" />
        <g className={'strum' + (live('up') ? ' up' : live('down') ? ' down' : '') + (step === 'up' || step === 'down' ? ' ask' : '')}>
          <rect x="398" y="128" width="62" height="22" rx="11" />
        </g>
        <g className={cls('whammy', live, step)} style={{ transform: `rotate(${level('whammy') * 22}deg)`, transformOrigin: '486px 178px', transition: 'transform .08s' }}>
          <line x1="486" y1="178" x2="548" y2="222" className="whammy" />
        </g>
        <g className={cls('start', live, step)}><circle cx="470" cy="108" r="8" className="small-btn" /></g>
        <g className={cls('select', live, step)}><circle cx="444" cy="102" r="8" className="small-btn" /></g>
      </g>
      {has('tilt') && <text x="30" y="40" className={'art-label' + (step === 'tilt' ? ' ask-text' : '')}>Tilt {Math.round(level('tilt') * 100)}%</text>}
    </svg>
  )
}

export function DrumArt({ live, hits, step, has }) {
  const pads = [['red', RED, 120, 170], ['yellow', YELLOW, 230, 120], ['blue', BLUE, 340, 120], ['green', GREEN, 450, 170]]
  const cyms = [['ycym', YELLOW, 200, 50], ['orange', ORANGE, 400, 50]]
  return (
    <svg viewBox="0 0 570 300" className="art drums" role="img" aria-label="Drum kit">
      {cyms.map(([id, c, x, y]) => has(id) && (
        <g key={id} className={cls(id, live, step)} style={{ '--c': c }}>
          <ellipse cx={x} cy={y} rx="62" ry="16" className="pad" />
          {hits[id] > 0 && <ellipse key={hits[id]} cx={x} cy={y} rx="62" ry="16" className="ripple" />}
        </g>
      ))}
      {pads.map(([id, c, x, y]) => has(id) && (
        <g key={id} className={cls(id, live, step)} style={{ '--c': c }}>
          <circle cx={x} cy={y} r="48" className="pad" />
          {hits[id] > 0 && <circle key={hits[id]} cx={x} cy={y} r="48" className="ripple" />}
        </g>
      ))}
      {has('kick') && (
        <g className={cls('kick', live, step)} style={{ '--c': '#64748B' }}>
          <rect x="245" y="235" width="80" height="44" rx="10" className="pad pedal" />
          {hits.kick > 0 && <rect key={hits.kick} x="245" y="235" width="80" height="44" rx="10" className="ripple" />}
        </g>
      )}
      <g className={cls('select', live, step)}><circle cx="40" cy="270" r="9" className="small-btn" /></g>
      <g className={cls('start', live, step)}><circle cx="70" cy="270" r="9" className="small-btn" /></g>
    </svg>
  )
}

function MatArt({ live, hits, step, has }) {
  const cells = [['ul', '↖'], ['up', '↑'], ['ur', '↗'], ['left', '←'], [null, ''], ['right', '→'], ['select', 'Sel'], ['down', '↓'], ['start', 'Start']]
  return (
    <div className="mat" role="img" aria-label="Dance mat">
      {cells.map(([id, t], i) => (
        <div key={i} className={'mat-cell' + (id && has(id) ? '' : ' blank') + (id && live(id) ? ' lit' : '') + (id && step === id ? ' ask' : '')}>
          {id && has(id) && <><span>{t}</span>{hits[id] > 0 && <i key={hits[id]} className="mat-burst" />}</>}
        </div>
      ))}
    </div>
  )
}
