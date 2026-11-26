import { useMemo, useState } from 'react'
import type { Block } from '../api'
import { isBlocked } from '../lib/dates'

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const WEEK = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']

/**
 * Two-month availability calendar. Blocked days are struck through.
 * With onSelect, clicking two days picks a range (used by owners to block dates
 * and by renters to check availability).
 */
export function Calendar({ blocks, onSelect, selected }: {
  blocks: Block[]
  onSelect?: (start: string, end: string) => void
  selected?: [string, string] | null
}) {
  const [offset, setOffset] = useState(0)
  const [anchor, setAnchor] = useState<string | null>(null)
  const today = iso(new Date())

  const months = useMemo(() => [0, 1].map((k) => {
    const first = new Date(); first.setDate(1); first.setMonth(first.getMonth() + offset + k)
    const lead = (first.getDay() + 6) % 7 // Monday-first
    const days: (string | null)[] = Array(lead).fill(null)
    const m = first.getMonth()
    for (const d = new Date(first); d.getMonth() === m; d.setDate(d.getDate() + 1)) days.push(iso(d))
    return { label: first.toLocaleString(undefined, { month: 'long', year: 'numeric' }), days }
  }), [offset])

  function click(day: string) {
    if (!onSelect || day < today) return
    if (!anchor) { setAnchor(day); onSelect(day, day); return }
    const [a, b] = anchor <= day ? [anchor, day] : [day, anchor]
    setAnchor(null); onSelect(a, b)
  }

  return (
    <div className="cal">
      <div className="cal-nav">
        <button type="button" className="btn btn-ghost btn-sm" disabled={offset === 0} onClick={() => setOffset(offset - 1)} aria-label="Previous months">‹</button>
        <span className="muted small">{onSelect ? (anchor ? 'Now pick the last day' : 'Pick the first day') : ''}</span>
        <button type="button" className="btn btn-ghost btn-sm" disabled={offset >= 10} onClick={() => setOffset(offset + 1)} aria-label="Next months">›</button>
      </div>
      <div className="cal-months">
        {months.map((mo) => (
          <div key={mo.label} className="cal-month">
            <b>{mo.label}</b>
            <div className="cal-grid">
              {WEEK.map((w) => <span key={w} className="cal-wd">{w}</span>)}
              {mo.days.map((day, i) => {
                if (!day) return <span key={`x${i}`} />
                const blocked = isBlocked(day, blocks)
                const past = day < today
                const inSel = selected && selected[0] <= day && day <= selected[1]
                return (
                  <button type="button" key={day} disabled={past || !onSelect}
                    className={`cal-day ${blocked ? 'blocked' : ''} ${past ? 'past' : ''} ${inSel ? 'sel' : ''} ${day === today ? 'today' : ''}`}
                    aria-label={`${day}${blocked ? ', unavailable' : ''}`} onClick={() => click(day)}>
                    {Number(day.slice(8))}
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </div>
      <div className="cal-legend"><span><i className="lg-free" /> Available</span><span><i className="lg-blocked" /> Unavailable</span>
        {onSelect && <span><i className="lg-sel" /> Selected</span>}</div>
    </div>
  )
}
