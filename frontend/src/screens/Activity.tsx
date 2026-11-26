import { useState } from 'react'
import type { Mode } from '../api'
import { MyListings, MyRequests } from '../MyPosts'

export function Activity({ mode, version, onChanged, onPost }: { mode: Mode; version: number; onChanged: () => void; onPost: () => void }) {
  const [view, setView] = useState<Mode>(mode)
  return (
    <div className="narrow stack">
      <div className="seg" role="tablist">
        <button role="tab" aria-selected={view === 'renter'} className={view === 'renter' ? 'on' : ''} onClick={() => setView('renter')}>My requests</button>
        <button role="tab" aria-selected={view === 'owner'} className={view === 'owner' ? 'on' : ''} onClick={() => setView('owner')}>My listings</button>
      </div>
      {view === 'renter'
        ? <MyRequests version={version} onChanged={onChanged} onAdd={onPost} />
        : <MyListings version={version} onChanged={onChanged} onAdd={onPost} />}
    </div>
  )
}
