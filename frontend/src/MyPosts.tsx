import { useEffect, useState } from 'react'
import { api, type Item, type WantedRequest } from './api'
import { ItemCard, RequestCard } from './cards'

/** Expandable list of matches, fetched the first time it is opened. */
function Matches<T extends { id: number }>({ id, load, label, render, empty }: {
  id: number
  load: (id: number) => Promise<T[]>  // must be stable (e.g. an api.* function)
  label: (n: number) => string
  render: (m: T) => React.ReactNode
  empty: string
}) {
  const [matches, setMatches] = useState<T[] | null>(null)
  const [open, setOpen] = useState(false)
  useEffect(() => { load(id).then(setMatches).catch(() => setMatches([])) }, [id, load])

  if (matches === null) return <p className="muted small">Checking for matches…</p>
  if (matches.length === 0) return <p className="muted small match-none">{empty}</p>
  return (
    <div className="matches">
      <button className="match-toggle" onClick={() => setOpen(!open)} aria-expanded={open}>
        {open ? '▾' : '▸'} {label(matches.length)}
      </button>
      {open && <div className="match-list">{matches.map((m) => <div key={m.id}>{render(m)}</div>)}</div>}
    </div>
  )
}

function useMine<T>(load: () => Promise<T[]>, version: number) {
  const [rows, setRows] = useState<T[] | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    load().then(setRows).catch((e) => setError(e instanceof Error ? e.message : String(e)))
  }, [load, version])
  return { rows, error }
}

export function MyListings({ version, onChanged, onAdd }: { version: number; onChanged: () => void; onAdd: () => void }) {
  const { rows, error } = useMine(api.myItems, version)
  async function remove(id: number) {
    if (!confirm('Delete this listing?')) return
    await api.deleteItem(id)
    onChanged()
  }
  if (error) return <p className="error">{error}</p>
  if (rows === null) return <p className="muted">Loading…</p>
  if (rows.length === 0) return (
    <div className="empty-state">
      <span className="emoji-xl">🏠</span>
      <p>You haven't listed anything yet.</p>
      <button className="btn btn-primary" onClick={onAdd}>+ List your first item</button>
    </div>
  )
  return <div className="stack">{rows.map((i: Item) => (
    <ItemCard key={i.id} item={i}>
      <Matches
        id={i.id} load={api.matchingRequests}
        label={(n) => `${n} ${n === 1 ? 'person wants' : 'people want'} something like this nearby`}
        empty="No matching wanted posts nearby yet."
        render={(r: WantedRequest) => <RequestCard req={r} />}
      />
      <button className="link danger" onClick={() => remove(i.id)}>Delete listing</button>
    </ItemCard>
  ))}</div>
}

export function MyRequests({ version, onChanged, onAdd }: { version: number; onChanged: () => void; onAdd: () => void }) {
  const { rows, error } = useMine(api.myRequests, version)
  async function remove(id: number) {
    if (!confirm('Remove this request?')) return
    await api.deleteRequest(id)
    onChanged()
  }
  if (error) return <p className="error">{error}</p>
  if (rows === null) return <p className="muted">Loading…</p>
  if (rows.length === 0) return (
    <div className="empty-state">
      <span className="emoji-xl">🔍</span>
      <p>Can't find what you need? Post a request and nearby owners will see it.</p>
      <button className="btn btn-primary" onClick={onAdd}>+ Post a request</button>
    </div>
  )
  return <div className="stack">{rows.map((r: WantedRequest) => (
    <RequestCard key={r.id} req={r}>
      <Matches
        id={r.id} load={api.matchingItems}
        label={(n) => `${n} matching ${n === 1 ? 'item' : 'items'} available`}
        empty={`No matching items within ${r.radius_km} km yet. We'll keep looking.`}
        render={(i: Item) => <ItemCard item={i} />}
      />
      <button className="link danger" onClick={() => remove(r.id)}>Remove request</button>
    </RequestCard>
  ))}</div>
}
