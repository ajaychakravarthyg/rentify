/** Thin adapters: read shared shell state and render each page. */
import { useNavigate } from 'react-router-dom'
import { Activity } from './screens/Activity'
import { AdminKyc } from './screens/AdminKyc'
import { Home } from './screens/Home'
import { MapView } from './screens/MapView'
import { Profile } from './screens/Profile'
import { useShell } from './lib/shell'
import { VerifyGate } from './components/VerifyGate'
import { PostForm } from './PostForm'
import { useSession } from './lib/session'

export function HomeRoute() {
  const s = useShell(); const navigate = useNavigate()
  return <Home user={s.user} items={s.items} wanted={s.wanted} q={s.q} onQ={s.setQ} category={s.category}
    onCategory={s.setCategory} radius={s.radius} onRadius={s.setRadius} onPost={() => navigate('/post')} loading={s.loading} />
}

export function MapRoute() {
  const s = useShell()
  return <MapView mode={s.mode} center={s.center} onCenter={s.setCenter} items={s.items} wanted={s.wanted}
    radius={s.radius} onRadius={s.setRadius} />
}

export function PostRoute() {
  const s = useShell(); const navigate = useNavigate()
  if (s.user.verification_step !== 'verified') {
    return <div className="narrow"><VerifyGate user={s.user} next="/post" action={s.mode === 'owner' ? 'list items' : 'post requests'} /></div>
  }
  return (
    <div className="narrow">
      <PostForm key={s.mode} at={s.center} kind={s.mode === 'owner' ? 'item' : 'request'} defaultArea={s.user.area}
        onDone={(path) => { s.changed(); navigate(path) }} />
    </div>
  )
}

export function ActivityRoute() {
  const s = useShell(); const navigate = useNavigate()
  return <Activity key={s.mode} mode={s.mode} version={s.version} onChanged={s.changed} onPost={() => navigate('/post')} />
}

export function ProfileRoute() {
  const s = useShell(); const navigate = useNavigate(); const { setUser, logout } = useSession()
  return <Profile user={s.user} onUser={setUser} onLogout={async () => { await logout(); navigate('/login') }}
    onAdmin={() => navigate('/admin/kyc')} />
}

export function AdminRoute() {
  const s = useShell(); const navigate = useNavigate()
  if (!s.user.is_admin) return <p className="muted">Admins only.</p>
  return <AdminKyc onBack={() => navigate('/profile')} />
}
