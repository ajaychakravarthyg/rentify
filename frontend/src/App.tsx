import { useCallback, useEffect, useState } from 'react'
import { MapContainer, Marker, Popup, TileLayer, useMap, useMapEvents } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import L from 'leaflet'
import icon from 'leaflet/dist/images/marker-icon.png'
import iconShadow from 'leaflet/dist/images/marker-shadow.png'
import {
  api, ApiError, CATEGORIES, loadMode, saveMode, setToken,
  type GeoPoint, type Item, type Mode, type User, type WantedRequest,
} from './api'
import { AuthForm } from './AuthForm'
import { ItemCard, RequestCard } from './cards'
import { MyListings, MyRequests } from './MyPosts'
import { PostForm } from './PostForm'

L.Marker.prototype.options.icon = L.icon({ iconUrl: icon, shadowUrl: iconShadow, iconAnchor: [12, 41], popupAnchor: [0, -36] })
const youIcon = L.divIcon({ className: 'you-pin', iconSize: [16, 16] })
const wantIcon = L.divIcon({ className: 'want-pin', iconSize: [22, 22], popupAnchor: [0, -10] })

const DEFAULT_CENTER: GeoPoint = { lat: 12.9716, lng: 77.5946 } // Bengaluru

function MapEvents({ center, onPick }: { center: GeoPoint; onPick: (p: GeoPoint) => void }) {
  const map = useMap()
  useEffect(() => { map.setView([center.lat, center.lng]) }, [map, center])
  useMapEvents({ click: (e) => onPick({ lat: e.latlng.lat, lng: e.latlng.lng }) })
  return null
}

type Tab = 'browse' | 'mine' | 'post'

const MODES: Record<Mode, { label: string; hint: string; tabs: Record<Tab, string> }> = {
  renter: {
    label: 'Renter',
    hint: 'Find things to rent near you, or ask for what you need.',
    tabs: { browse: 'For rent', mine: 'My requests', post: '+ Request' },
  },
  owner: {
    label: 'Owner',
    hint: 'See what people nearby are looking for, and earn from things you own.',
    tabs: { browse: 'Wanted nearby', mine: 'My listings', post: '+ List item' },
  },
}

export default function App() {
  const [mode, setModeState] = useState<Mode>(loadMode)
  const [center, setCenter] = useState<GeoPoint>(DEFAULT_CENTER)
  const [radius, setRadius] = useState(5)
  const [category, setCategory] = useState('')
  const [tab, setTab] = useState<Tab>('browse')
  const [items, setItems] = useState<Item[]>([])
  const [wanted, setWanted] = useState<WantedRequest[]>([])
  const [error, setError] = useState('')
  const [user, setUser] = useState<User | null>(null)
  const [version, setVersion] = useState(0) // bump to reload lists after a change

  function setMode(m: Mode) {
    setModeState(m); saveMode(m); setTab('browse')
  }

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
  useEffect(refresh, [refresh, version])

  const changed = () => setVersion((v) => v + 1)
  const logout = () => { setToken(null); setUser(null); setTab('browse') }
  const cfg = MODES[mode]
  const browseCount = mode === 'renter' ? items.length : wanted.length

  return (
    <div className="app" data-mode={mode}>
      <header>
        <div>
          <h1>Rentify</h1>
          <p className="muted">{cfg.hint}</p>
        </div>
        <div className="header-right">
          <div className="mode-switch" role="radiogroup" aria-label="Mode">
            {(Object.keys(MODES) as Mode[]).map((m) => (
              <button key={m} role="radio" aria-checked={mode === m} className={mode === m ? 'on' : ''}
                data-m={m} onClick={() => setMode(m)}>
                {MODES[m].label}
              </button>
            ))}
          </div>
          <div className="account">
            {user
              ? <>Hi, <b>{user.name}</b> <button className="link" onClick={logout}>Log out</button></>
              : <button onClick={() => setTab('mine')}>Log in / Sign up</button>}
          </div>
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
          {mode === 'renter' && items.map((i) => (
            <Marker key={`i${i.id}`} position={[i.location.lat, i.location.lng]}>
              <Popup>
                {i.photos[0] && <img src={i.photos[0]} alt="" className="popup-img" />}
                <b>{i.title}</b><br />₹{i.price_per_day}/day
              </Popup>
            </Marker>
          ))}
          {mode === 'owner' && wanted.map((w) => (
            <Marker key={`w${w.id}`} position={[w.location.lat, w.location.lng]} icon={wantIcon}>
              <Popup>
                <b>{w.title}</b><br />
                {w.max_price_per_day ? `Up to ₹${w.max_price_per_day}/day` : 'Open budget'}
              </Popup>
            </Marker>
          ))}
        </MapContainer>

        <div className="panel">
          <nav>
            {(Object.keys(cfg.tabs) as Tab[]).map((t) => (
              <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>
                {cfg.tabs[t]}{t === 'browse' ? ` (${browseCount})` : ''}
              </button>
            ))}
          </nav>
          {error && <p className="error">{error}</p>}

          {tab === 'browse' && mode === 'renter' && (items.length
            ? items.map((i) => <ItemCard key={i.id} item={i} />)
            : <p className="muted">Nothing listed nearby yet. Post a request and owners will see it.</p>)}

          {tab === 'browse' && mode === 'owner' && (wanted.length
            ? wanted.map((w) => <RequestCard key={w.id} req={w} />)
            : <p className="muted">No one nearby is asking for anything right now. List an item so renters can find it.</p>)}

          {tab !== 'browse' && !user && (
            <AuthForm
              reason={mode === 'renter' ? 'Log in to post and track your requests.' : 'Log in to list items and manage your listings.'}
              onAuthed={(u) => { setUser(u); changed() }}
            />
          )}

          {tab === 'mine' && user && (mode === 'renter'
            ? <MyRequests version={version} onChanged={changed} onAdd={() => setTab('post')} />
            : <MyListings version={version} onChanged={changed} onAdd={() => setTab('post')} />)}

          {tab === 'post' && user && (
            <PostForm key={mode} at={center} kind={mode === 'owner' ? 'item' : 'request'}
              onDone={() => { changed(); setTab('mine') }} />
          )}
        </div>
      </div>
    </div>
  )
}
