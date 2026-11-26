import { useEffect, useState } from 'react'
import { MapContainer, Marker, Popup, TileLayer, useMapEvents } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import L from 'leaflet'
import icon from 'leaflet/dist/images/marker-icon.png'
import iconShadow from 'leaflet/dist/images/marker-shadow.png'
import { api, CATEGORIES, type GeoPoint, type Item, type WantedRequest } from './api'

L.Marker.prototype.options.icon = L.icon({ iconUrl: icon, shadowUrl: iconShadow, iconAnchor: [12, 41] })

const DEFAULT_CENTER: GeoPoint = { lat: 12.9716, lng: 77.5946 } // Bengaluru

function ClickToMove({ onPick }: { onPick: (p: GeoPoint) => void }) {
  useMapEvents({ click: (e) => onPick({ lat: e.latlng.lat, lng: e.latlng.lng }) })
  return null
}

type Tab = 'items' | 'wanted' | 'post'

export default function App() {
  const [center, setCenter] = useState<GeoPoint>(DEFAULT_CENTER)
  const [radius, setRadius] = useState(5)
  const [category, setCategory] = useState('')
  const [tab, setTab] = useState<Tab>('items')
  const [items, setItems] = useState<Item[]>([])
  const [wanted, setWanted] = useState<WantedRequest[]>([])
  const [error, setError] = useState('')

  useEffect(() => {
    navigator.geolocation?.getCurrentPosition((p) =>
      setCenter({ lat: p.coords.latitude, lng: p.coords.longitude }))
  }, [])

  const refresh = () => {
    setError('')
    const params = { ...center, radius_km: radius, category }
    Promise.all([api.searchItems(params), api.searchRequests(params)])
      .then(([i, w]) => { setItems(i); setWanted(w) })
      .catch((e) => setError(String(e)))
  }
  useEffect(refresh, [center, radius, category])

  return (
    <div className="app">
      <header>
        <h1>Rentify</h1>
        <p>Rent what you need from people nearby, or post what you're looking for.</p>
      </header>

      <section className="filters">
        <label>Within
          <select value={radius} onChange={(e) => setRadius(Number(e.target.value))}>
            {[1, 2, 5, 10, 25].map((r) => <option key={r} value={r}>{r} km</option>)}
          </select>
        </label>
        <label>Category
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">All</option>
            {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <span className="hint">Click the map to change location</span>
      </section>

      <div className="layout">
        <MapContainer center={[center.lat, center.lng]} zoom={13} className="map" key={`${center.lat},${center.lng}`}>
          <TileLayer attribution='&copy; OpenStreetMap' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
          <ClickToMove onPick={setCenter} />
          {items.map((i) => (
            <Marker key={`i${i.id}`} position={[i.location.lat, i.location.lng]}>
              <Popup><b>{i.title}</b><br />₹{i.price_per_day}/day</Popup>
            </Marker>
          ))}
        </MapContainer>

        <div className="panel">
          <nav>
            <button className={tab === 'items' ? 'on' : ''} onClick={() => setTab('items')}>For rent ({items.length})</button>
            <button className={tab === 'wanted' ? 'on' : ''} onClick={() => setTab('wanted')}>Wanted ({wanted.length})</button>
            <button className={tab === 'post' ? 'on' : ''} onClick={() => setTab('post')}>+ Post</button>
          </nav>
          {error && <p className="error">{error}</p>}

          {tab === 'items' && (items.length ? items.map((i) => (
            <article key={i.id} className="card">
              <h3>{i.title}</h3>
              <p>{i.category} · ₹{i.price_per_day}/day · deposit ₹{i.deposit}</p>
              <small>{i.distance_km} km away {i.area_name && `· ${i.area_name}`}</small>
            </article>
          )) : <p className="empty">Nothing listed nearby yet. Post a "wanted" request and owners will see it.</p>)}

          {tab === 'wanted' && (wanted.length ? wanted.map((w) => (
            <article key={w.id} className="card wanted">
              <h3>{w.title}</h3>
              <p>{w.category}{w.max_price_per_day ? ` · up to ₹${w.max_price_per_day}/day` : ''}</p>
              <small>{w.distance_km} km away {w.needed_from && `· from ${w.needed_from}`}</small>
            </article>
          )) : <p className="empty">No requests nearby.</p>)}

          {tab === 'post' && <PostForm at={center} onDone={() => { refresh(); setTab('items') }} />}
        </div>
      </div>
    </div>
  )
}

function PostForm({ at, onDone }: { at: GeoPoint; onDone: () => void }) {
  const [kind, setKind] = useState<'item' | 'request'>('item')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>
    setBusy(true); setErr('')
    try {
      // TODO: replace with real auth. For now each post creates a throwaway user.
      const user = await api.createUser({ name: f.name, email: f.email })
      if (kind === 'item') {
        await api.createItem({
          owner_id: user.id, title: f.title, description: f.description, category: f.category,
          price_per_day: Number(f.price), deposit: Number(f.deposit || 0), location: at, area_name: f.area,
        })
      } else {
        await api.createRequest({
          requester_id: user.id, title: f.title, description: f.description, category: f.category,
          max_price_per_day: f.price ? Number(f.price) : null, radius_km: 5, location: at, area_name: f.area,
          needed_from: f.from || null, needed_to: f.to || null,
        })
      }
      onDone()
    } catch (x) { setErr(String(x)) } finally { setBusy(false) }
  }

  return (
    <form onSubmit={submit} className="post">
      <div className="toggle">
        <button type="button" className={kind === 'item' ? 'on' : ''} onClick={() => setKind('item')}>I have something to rent</button>
        <button type="button" className={kind === 'request' ? 'on' : ''} onClick={() => setKind('request')}>I'm looking for something</button>
      </div>
      <input name="name" placeholder="Your name" required />
      <input name="email" type="email" placeholder="Email" required />
      <input name="title" placeholder={kind === 'item' ? 'e.g. Canon 200D DSLR' : 'e.g. Need a DSLR for a wedding'} required />
      <textarea name="description" placeholder="Details" />
      <select name="category" required>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
      <input name="price" type="number" min="1" placeholder={kind === 'item' ? 'Price per day (₹)' : 'Max budget per day (₹, optional)'} required={kind === 'item'} />
      {kind === 'item' && <input name="deposit" type="number" min="0" placeholder="Deposit (₹)" />}
      {kind === 'request' && <div className="dates"><input name="from" type="date" /><input name="to" type="date" /></div>}
      <input name="area" placeholder="Area (e.g. Koramangala)" />
      <small>Location: the map pin ({at.lat.toFixed(4)}, {at.lng.toFixed(4)})</small>
      {err && <p className="error">{err}</p>}
      <button disabled={busy}>{busy ? 'Posting…' : 'Post'}</button>
    </form>
  )
}
