import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, CATEGORIES, CATEGORY_META, errorText, needsVerification, type GeoPoint } from './api'
import { Banner, Field } from './components/ui'

export function PostForm({ at, kind, defaultArea, onDone }: { at: GeoPoint; kind: 'item' | 'request'; defaultArea: string; onDone: (path: string) => void }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [category, setCategory] = useState(CATEGORIES[0])
  const navigate = useNavigate()

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>
    setBusy(true); setErr('')
    try {
      if (kind === 'item') {
        const item = await api.createItem({
          title: f.title, description: f.description, category,
          price_per_day: Number(f.price), deposit: Number(f.deposit || 0), location: at, area_name: f.area,
        })
        for (const file of files) await api.uploadPhoto(item.id, file)
        onDone(`/items/${item.id}`)
      } else {
        const req = await api.createRequest({
          title: f.title, description: f.description, category,
          max_price_per_day: f.price ? Number(f.price) : null, radius_km: Number(f.radius || 5),
          location: at, area_name: f.area, needed_from: f.from || null, needed_to: f.to || null,
        })
        onDone(`/requests/${req.id}`)
      }
    } catch (x) {
      if (needsVerification(x)) navigate('/verify?next=/post')
      else setErr(errorText(x))
    } finally { setBusy(false) }
  }

  return (
    <form onSubmit={submit} className="card-panel form">
      <div className="onb-head left">
        <h1>{kind === 'item' ? 'List an item' : 'Ask for something'}</h1>
        <p className="muted">{kind === 'item'
          ? 'Borrowers nearby will see it, and we\'ll show you who is already looking for it.'
          : 'Lenders nearby will see your request. We\'ll also show matching items already listed.'}</p>
      </div>
      <Field label={kind === 'item' ? 'What are you renting out?' : 'What do you need?'}>
        <input name="title" required maxLength={200} placeholder={kind === 'item' ? 'e.g. Canon 200D DSLR with 50mm lens' : 'e.g. DSLR camera for a wedding'} />
      </Field>
      <div className="field">
        <span className="field-label">Category</span>
        <div className="chip-row wrap" role="radiogroup">
          {CATEGORIES.map((c) => (
            <button type="button" key={c} role="radio" aria-checked={category === c}
              className={`chip ${category === c ? 'on' : ''}`} onClick={() => setCategory(c)}>
              {CATEGORY_META[c].emoji} {CATEGORY_META[c].label}
            </button>
          ))}
        </div>
      </div>
      <Field label="Details" hint="Condition, what's included, pickup times…">
        <textarea name="description" rows={3} />
      </Field>
      {kind === 'item' ? (
        <div className="grid-2">
          <Field label="Price per day (₹)"><input name="price" type="number" min="1" step="1" required inputMode="numeric" /></Field>
          <Field label="Refundable deposit (₹)"><input name="deposit" type="number" min="0" step="1" inputMode="numeric" /></Field>
        </div>
      ) : (
        <>
          <div className="grid-2">
            <Field label="Budget per day (₹)" hint="Optional"><input name="price" type="number" min="1" inputMode="numeric" /></Field>
            <Field label="Show to lenders within">
              <select name="radius" defaultValue="5">{[2, 5, 10, 25].map((r) => <option key={r} value={r}>{r} km</option>)}</select>
            </Field>
          </div>
          <div className="grid-2">
            <Field label="From"><input name="from" type="date" /></Field>
            <Field label="To"><input name="to" type="date" /></Field>
          </div>
        </>
      )}
      {kind === 'item' && (
        <Field label="Photos" hint={files.length ? `${files.length} selected` : 'Up to 8 · JPEG, PNG or WebP · max 5 MB each'}>
          <input type="file" accept="image/jpeg,image/png,image/webp" multiple
            onChange={(e) => setFiles(Array.from(e.target.files ?? []).slice(0, 8))} />
        </Field>
      )}
      <Field label="Area" hint={`Pinned at your current map location (${at.lat.toFixed(3)}, ${at.lng.toFixed(3)}). Change it on the Map tab.`}>
        <input name="area" defaultValue={defaultArea} placeholder="e.g. Koramangala" />
      </Field>
      {err && <Banner tone="error">{err}</Banner>}
      <button className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Posting…' : kind === 'item' ? 'Publish listing' : 'Post request'}</button>
    </form>
  )
}
