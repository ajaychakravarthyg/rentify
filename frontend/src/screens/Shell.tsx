import { useCallback, useEffect, useState } from 'react'
import { api, errorText, type GeoPoint, type Item, type Mode, type User, type WantedRequest } from '../api'
import { HomeIcon, ListIcon, Logo, MapIcon, PinIcon, PlusIcon, UserIcon } from '../components/icons'
import { Avatar, Banner } from '../components/ui'
import { PostForm } from '../PostForm'
import { Activity } from './Activity'
import { AdminKyc } from './AdminKyc'
import { Home } from './Home'
import { MapView } from './MapView'
import { Profile } from './Profile'

type Tab = 'home' | 'map' | 'post' | 'activity' | 'profile' | 'admin'
const DEFAULT_CENTER: GeoPoint = { lat: 12.9716, lng: 77.5946 } // Bengaluru

export function Shell({ user, onUser, onLogout }: { user: User; onUser: (u: User) => void; onLogout: () => void }) {
  const mode = user.mode as Mode
  const [tab, setTab] = useState<Tab>('home')
  const [center, setCenter] = useState<GeoPoint>(DEFAULT_CENTER)
  const [located, setLocated] = useState(false)
  const [radius, setRadius] = useState(10)
  const [category, setCategory] = useState('')
  const [q, setQ] = useState('')
  const [items, setItems] = useState<Item[]>([])
  const [wanted, setWanted] = useState<WantedRequest[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [version, setVersion] = useState(0)

  useEffect(() => {
    navigator.geolocation?.getCurrentPosition(
      (p) => { setCenter({ lat: p.coords.latitude, lng: p.coords.longitude }); setLocated(true) },
      () => {}, { timeout: 8000 },
    )
  }, [])

  const load = useCallback(() => {
    setError('')
    const params = { ...center, radius_km: radius, category }
    Promise.all([api.searchItems({ ...params, q: q.trim() || undefined }), api.searchRequests(params)])
      .then(([i, w]) => { setItems(i); setWanted(w) })
      .catch((e) => setError(errorText(e)))
      .finally(() => setLoading(false))
  }, [center, radius, category, q])

  useEffect(() => {
    const t = setTimeout(load, 250) // debounce typing in search
    return () => clearTimeout(t)
  }, [load, version])

  const changed = () => setVersion((v) => v + 1)
  async function switchMode(m: Mode) {
    if (m === mode) return
    try { onUser(await api.setMode(m)) } catch (e) { setError(errorText(e)) }
  }

  const nav: { id: Tab; label: string; icon: React.ReactNode }[] = [
    { id: 'home', label: 'Home', icon: <HomeIcon /> },
    { id: 'map', label: 'Map', icon: <MapIcon /> },
    { id: 'post', label: mode === 'owner' ? 'List' : 'Request', icon: <PlusIcon /> },
    { id: 'activity', label: 'Activity', icon: <ListIcon /> },
    { id: 'profile', label: 'Profile', icon: <UserIcon /> },
  ]

  return (
    <div className="shell" data-mode={mode}>
      <aside className="sidebar">
        <div className="auth-brand"><Logo size={32} /><span>Rentify</span></div>
        <nav>
          {nav.map((n) => (
            <button key={n.id} className={`side-link ${tab === n.id ? 'on' : ''}`} onClick={() => setTab(n.id)}
              aria-current={tab === n.id ? 'page' : undefined}>
              {n.icon}<span>{n.id === 'post' ? (mode === 'owner' ? 'List an item' : 'Post a request') : n.label}</span>
            </button>
          ))}
        </nav>
        <div className="side-user"><Avatar name={user.name} src={user.avatar} size={36} /><div><b>{user.name}</b><span className="muted small">{mode === 'owner' ? 'Owner' : 'Renter'}</span></div></div>
      </aside>

      <div className="main">
        <header className="topbar">
          <button className="loc" onClick={() => setTab('map')} title="Change location on the map">
            <PinIcon size={18} />
            <span><b>{located ? 'Current location' : user.area || 'Bengaluru'}</b><small>{user.city}</small></span>
          </button>
          <div className="seg seg-sm" role="radiogroup" aria-label="Mode">
            {(['renter', 'owner'] as Mode[]).map((m) => (
              <button key={m} role="radio" aria-checked={mode === m} className={mode === m ? 'on' : ''} onClick={() => switchMode(m)}>
                {m === 'renter' ? 'Renter' : 'Owner'}
              </button>
            ))}
          </div>
          <button className="topbar-avatar" onClick={() => setTab('profile')} aria-label="Profile"><Avatar name={user.name} src={user.avatar} size={34} /></button>
        </header>

        <main className={`content ${tab === 'map' ? 'content-map' : ''}`}>
          {error && <Banner tone="error">{error}</Banner>}
          {tab === 'home' && (
            <Home user={user} items={items} wanted={wanted} q={q} onQ={setQ} category={category} onCategory={setCategory}
              radius={radius} onRadius={setRadius} onPost={() => setTab('post')} loading={loading} />
          )}
          {tab === 'map' && (
            <MapView mode={mode} center={center} onCenter={(p) => { setCenter(p); setLocated(true) }}
              items={items} wanted={wanted} radius={radius} onRadius={setRadius} />
          )}
          {tab === 'post' && (
            <div className="narrow">
              <PostForm key={mode} at={center} kind={mode === 'owner' ? 'item' : 'request'} defaultArea={user.area}
                onDone={() => { changed(); setTab('activity') }} />
            </div>
          )}
          {tab === 'activity' && <Activity key={mode} mode={mode} version={version} onChanged={changed} onPost={() => setTab('post')} />}
          {tab === 'profile' && <Profile user={user} onUser={onUser} onLogout={onLogout} onAdmin={() => setTab('admin')} />}
          {tab === 'admin' && user.is_admin && <AdminKyc onBack={() => setTab('profile')} />}
        </main>

        <nav className="bottom-nav" aria-label="Main">
          {nav.map((n) => (
            <button key={n.id} className={`${tab === n.id ? 'on' : ''} ${n.id === 'post' ? 'fab' : ''}`} onClick={() => setTab(n.id)}
              aria-current={tab === n.id ? 'page' : undefined}>
              <span className="nav-icon">{n.icon}</span><span className="nav-label">{n.label}</span>
            </button>
          ))}
        </nav>
      </div>
    </div>
  )
}
