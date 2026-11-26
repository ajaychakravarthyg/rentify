import { useState } from 'react'
import { api, CATEGORIES, type GeoPoint } from './api'

export function PostForm({ at, onDone }: { at: GeoPoint; onDone: () => void }) {
  const [kind, setKind] = useState<'item' | 'request'>('item')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [files, setFiles] = useState<File[]>([])

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>
    setBusy(true); setErr('')
    try {
      if (kind === 'item') {
        const item = await api.createItem({
          title: f.title, description: f.description, category: f.category,
          price_per_day: Number(f.price), deposit: Number(f.deposit || 0), location: at, area_name: f.area,
        })
        for (const file of files) await api.uploadPhoto(item.id, file)
      } else {
        await api.createRequest({
          title: f.title, description: f.description, category: f.category,
          max_price_per_day: f.price ? Number(f.price) : null, radius_km: Number(f.radius || 5),
          location: at, area_name: f.area, needed_from: f.from || null, needed_to: f.to || null,
        })
      }
      onDone()
    } catch (x) {
      setErr(x instanceof Error ? x.message : String(x))
    } finally { setBusy(false) }
  }

  return (
    <form onSubmit={submit} className="post">
      <div className="toggle">
        <button type="button" className={kind === 'item' ? 'on' : ''} onClick={() => setKind('item')}>I have something to rent</button>
        <button type="button" className={kind === 'request' ? 'on' : ''} onClick={() => setKind('request')}>I'm looking for something</button>
      </div>
      <input name="title" placeholder={kind === 'item' ? 'e.g. Canon 200D DSLR' : 'e.g. Need a DSLR for a wedding'} required />
      <textarea name="description" placeholder="Details" />
      <select name="category" required>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
      <input name="price" type="number" min="1"
        placeholder={kind === 'item' ? 'Price per day (₹)' : 'Max budget per day (₹, optional)'} required={kind === 'item'} />
      {kind === 'item' && <input name="deposit" type="number" min="0" placeholder="Deposit (₹)" />}
      {kind === 'item' && (
        <label className="file">
          Photos (JPEG/PNG/WebP, up to 5 MB each)
          <input type="file" accept="image/jpeg,image/png,image/webp" multiple
            onChange={(e) => setFiles(Array.from(e.target.files ?? []).slice(0, 8))} />
          {files.length > 0 && <small>{files.length} selected</small>}
        </label>
      )}
      {kind === 'request' && (
        <>
          <div className="dates"><input name="from" type="date" aria-label="From" /><input name="to" type="date" aria-label="To" /></div>
          <select name="radius" defaultValue="5" aria-label="Search radius">
            {[2, 5, 10, 25].map((r) => <option key={r} value={r}>Owners within {r} km</option>)}
          </select>
        </>
      )}
      <input name="area" placeholder="Area (e.g. Koramangala)" />
      <small className="muted">Location: the map pin ({at.lat.toFixed(4)}, {at.lng.toFixed(4)}). Click the map to move it.</small>
      {err && <p className="error">{err}</p>}
      <button disabled={busy}>{busy ? 'Posting…' : 'Post'}</button>
    </form>
  )
}
