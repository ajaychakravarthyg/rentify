import { useCallback, useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { api, errorText, type GeoPoint, type Item, type Mode, type User, type WantedRequest } from '../api'
import { HomeIcon, ListIcon, Logo, MapIcon, PinIcon, PlusIcon, UserIcon } from '../components/icons'
import { Backdrop } from '../components/Backdrop'
import { Avatar, Banner } from '../components/ui'
import { useSession } from '../lib/session'
import type { ShellCtx } from '../lib/shell'

const DEFAULT_CENTER: GeoPoint = { lat: 12.9716, lng: 77.5946 } // Bengaluru


export function Shell() {
  const { user: maybeUser, setUser } = useSession()
  const user = maybeUser as User // guarded by RequireReady
  const mode = user.mode as Mode
  const location = useLocation()
  // Start from the user's saved location (if any), then refine with live GPS.
  const [center, setCenterState] = useState<GeoPoint>(
    user.home_lat != null && user.home_lng != null ? { lat: user.home_lat, lng: user.home_lng } : DEFAULT_CENTER)
  const [located, setLocated] = useState(false)
  const [radius, setRadius] = useState(10)
  const [category, setCategory] = useState('')
  const [q, setQ] = useState('')
  const [items, setItems] = useState<Item[]>([])
  const [wanted, setWanted] = useState<WantedRequest[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [version, setVersion] = useState(0)

  const setCenter = useCallback((p: GeoPoint) => { setCenterState(p); setLocated(true) }, [])

  useEffect(() => {
    navigator.geolocation?.getCurrentPosition(
      (p) => setCenter({ lat: p.coords.latitude, lng: p.coords.longitude }), () => {}, { timeout: 8000 })
  }, [setCenter])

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

  useEffect(() => { window.scrollTo(0, 0) }, [location.pathname])

  async function switchMode(m: Mode) {
    if (m === mode) return
    try { setUser(await api.setMode(m)) } catch (e) { setError(errorText(e)) }
  }

  const ctx: ShellCtx = {
    user, mode, center, setCenter, radius, setRadius, category, setCategory, q, setQ,
    items, wanted, loading, version, changed: () => setVersion((v) => v + 1),
  }
  const nav = [
    { to: '/', label: 'Home', icon: <HomeIcon />, end: true },
    { to: '/map', label: 'Map', icon: <MapIcon /> },
    { to: '/post', label: mode === 'owner' ? 'List' : 'Request', long: mode === 'owner' ? 'List an item' : 'Post a request', icon: <PlusIcon />, fab: true },
    { to: '/activity', label: 'Activity', icon: <ListIcon /> },
    { to: '/profile', label: 'Profile', icon: <UserIcon /> },
  ]
  const onMap = location.pathname === '/map'

  return (
    <div className="shell" data-mode={mode}>
      <Backdrop />
      <aside className="sidebar">
        <Link to="/" className="auth-brand"><Logo size={32} /><span>Rentify</span></Link>
        <nav>
          {nav.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => `side-link ${isActive ? 'on' : ''}`}>
              {n.icon}<span>{n.long ?? n.label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="side-user"><Avatar name={user.name} src={user.avatar} size={36} />
          <div><b>{user.name}</b><span className="muted small">{mode === 'owner' ? 'Owner' : 'Renter'}</span></div></div>
      </aside>

      <div className="main">
        <header className="topbar">
          <Link className="loc" to="/map" title="Change location on the map">
            <PinIcon size={18} />
            <span><b>{located ? 'Current location' : user.area || user.city || 'Set your location'}</b><small>{user.area ? user.city : 'India'}</small></span>
          </Link>
          <div className="seg seg-sm" role="radiogroup" aria-label="Mode">
            {(['renter', 'owner'] as Mode[]).map((m) => (
              <button key={m} role="radio" aria-checked={mode === m} className={mode === m ? 'on' : ''} onClick={() => switchMode(m)}>
                {m === 'renter' ? 'Renter' : 'Owner'}
              </button>
            ))}
          </div>
          <Link className="topbar-avatar" to="/profile" aria-label="Profile"><Avatar name={user.name} src={user.avatar} size={34} /></Link>
        </header>

        <main className={`content ${onMap ? 'content-map' : ''}`}>
          {error && <Banner tone="error">{error}</Banner>}
          {/* keyed by path so each page animates in */}
          <div key={location.pathname} className="page-enter"><Outlet context={ctx} /></div>
        </main>

        <nav className="bottom-nav" aria-label="Main">
          {nav.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => `${isActive ? 'on' : ''} ${n.fab ? 'fab' : ''}`}>
              <span className="nav-icon">{n.icon}</span><span className="nav-label">{n.label}</span>
            </NavLink>
          ))}
        </nav>
      </div>
    </div>
  )
}
