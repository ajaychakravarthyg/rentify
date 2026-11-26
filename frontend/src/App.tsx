import { useCallback, useEffect, useState } from 'react'
import { MapContainer, Marker, Popup, TileLayer, useMap, useMapEvents } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import L from 'leaflet'
import icon from 'leaflet/dist/images/marker-icon.png'
import iconShadow from 'leaflet/dist/images/marker-shadow.png'
import { api, ApiError, CATEGORIES, setToken, type GeoPoint, type Item, type User, type WantedRequest } from './api'
import { AuthForm } from './AuthForm'
import { PostForm } from './PostForm'

L.Marker.prototype.options.icon = L.icon({ iconUrl: icon, shadowUrl: iconShadow, iconAnchor: [12, 41], popupAnchor: [0, -36] })
const youIcon = L.divIcon({ className: 'you-pin', iconSize: [16, 16] })

const DEFAULT_CENTER: GeoPoint = { lat: 12.9716, lng: 77.5946 } // Bengaluru

function MapEvents({ center, onPick }: { center: GeoPoint; onPick: (p: GeoPoint) => void }) {
  const map = useMap()
  useEffect(() => { map.setView([center.lat, center.lng]) }, [map, center])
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
  const [user, setUser] = useState<User | null>(null)

  useEffect(() => {
    navigator.geolocation?.getCurrentPosition((p) =>
      setCenter({ lat: p.coords.latitude, lng: p.coords.longitude }))
    if (api.hasToken()) {
      api.me().then(setUser).catch((e) => { if (e instanceof ApiError && e.status === 401) setToken(null) })
    }
  }, [])

  const refresh = useCallback(() => {
    setError('')
    const params = { ...center, radius_km: radius, category }
    Promise.all([api.searchItems(params), api.searchRequests(params)])
      .then(([i, w]) => { setItems(i); setWanted(w) })
      .catch((e) => setError(e instanceof Error ? e.message : String(e)))
  }, [center, radius, category])
  useEffect(refresh, [refresh])

  async function remove(id: number) {
    if (!confirm('Delete this listing?')) return
    await api.deleteItem(id).then(refresh).catch((e) => setError(String(e.message ?? e)))
  }

  function logout() { setToken(null); setUser(null) }

  return (
    <div className="app">
      <header>
        <div>
          <h1>Rentify</h1>
          <p>Rent what you need from people nearby, or post what you're looking for.</p>
        </div>
        <div className="account">
          {user
            ? <>Hi, <b>{user.name}</b> <button className="link" onClick={logout}>Log out</button></>
            : <button onClick={() => setTab('post')}>Log in / Sign up</button>}
        </div>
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
        <span className="muted small">Click the map to change location</span>
      </section>

      <div className="layout">
        <MapContainer center={[center.lat, center.lng]} zoom={13} className="map">
          <TileLayer attribution='&copy; OpenStreetMap contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
          <MapEvents center={center} onPick={setCenter} />
          <Marker position={[center.lat, center.lng]} icon={youIcon} />
          {items.map((i) => (
            <Marker key={`i${i.id}`} position={[i.location.lat, i.location.lng]}>
              <Popup>
                {i.photos[0] && <img src={i.photos[0]} alt="" className="popup-img" />}
                <b>{i.title}</b><br />₹{i.price_per_day}/day
              </Popup>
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
              {i.photos.length > 0 && (
                <div className="photos">{i.photos.map((p) => <img key={p} src={p} alt={i.title} loading="lazy" />)}</div>
              )}
              <h3>{i.title}</h3>
              <p>₹{i.price_per_day}/day · deposit ₹{i.deposit}</p>
              <small className="muted">
                <span className="tag">{i.category}</span> {i.distance_km} km away{i.area_name && ` · ${i.area_name}`} · by {i.owner_name}
              </small>
              {user?.id === i.owner_id && <button className="link danger" onClick={() => remove(i.id)}>Delete</button>}
            </article>
          )) : <p className="muted">Nothing listed nearby yet. Post a "wanted" request and owners will see it.</p>)}

          {tab === 'wanted' && (wanted.length ? wanted.map((w) => (
            <article key={w.id} className="card wanted">
              <h3>{w.title}</h3>
              <p>{w.max_price_per_day ? `Budget up to ₹${w.max_price_per_day}/day` : 'Open budget'}
                {w.needed_from && ` · ${w.needed_from}${w.needed_to ? ` → ${w.needed_to}` : ''}`}</p>
              <small className="muted">
                <span className="tag">{w.category}</span> {w.distance_km} km away{w.area_name && ` · ${w.area_name}`} · by {w.requester_name}
              </small>
            </article>
          )) : <p className="muted">No requests nearby.</p>)}

          {tab === 'post' && (user
            ? <PostForm at={center} onDone={() => { refresh(); setTab('items') }} />
            : <AuthForm reason="Log in to post an item or a request." onAuthed={setUser} />)}
        </div>
      </div>
    </div>
  )
}
