import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { Logo } from './components/icons'
import { AdminRoute, ActivityRoute, HomeRoute, MapRoute, PostRoute, ProfileRoute } from './routes'
import { AuthScreen } from './screens/AuthScreen'
import { ItemPage } from './screens/ItemPage'
import { NotFound } from './screens/NotFound'
import { Onboarding } from './screens/Onboarding'
import { RequestPage } from './screens/RequestPage'
import { Shell } from './screens/Shell'
import { Verify } from './screens/Verify'
import { useSession } from './lib/session'
import { SessionProvider } from './session'

function Splash() {
  return <div className="splash"><Logo size={56} /></div>
}

/** Logged in + onboarding finished, otherwise redirect to the right step. */
function RequireReady({ children }: { children: React.ReactNode }) {
  const { user, loading } = useSession()
  const location = useLocation()
  if (loading) return <Splash />
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  if (user.onboarding_step !== 'done') return <Navigate to="/onboarding" replace />
  return <>{children}</>
}

function LoginRoute() {
  const { user, loading, setUser } = useSession()
  const location = useLocation()
  const navigate = useNavigate()
  if (loading) return <Splash />
  if (user) {
    const from = (location.state as { from?: string } | null)?.from
    return <Navigate to={user.onboarding_step === 'done' ? from || '/' : '/onboarding'} replace />
  }
  return <AuthScreen onAuthed={(u) => { setUser(u); navigate(u.onboarding_step === 'done' ? '/' : '/onboarding', { replace: true }) }} />
}

function OnboardingRoute() {
  const { user, loading, setUser, logout } = useSession()
  if (loading) return <Splash />
  if (!user) return <Navigate to="/login" replace />
  if (user.onboarding_step === 'done') return <Navigate to="/" replace />
  return <Onboarding user={user} onUser={setUser} onLogout={logout} />
}

export default function App() {
  return (
    <BrowserRouter>
      <SessionProvider>
        <Routes>
          <Route path="/login" element={<LoginRoute />} />
          <Route path="/onboarding" element={<OnboardingRoute />} />
          <Route element={<RequireReady><Shell /></RequireReady>}>
            <Route index element={<HomeRoute />} />
            <Route path="map" element={<MapRoute />} />
            <Route path="post" element={<PostRoute />} />
            <Route path="activity" element={<ActivityRoute />} />
            <Route path="profile" element={<ProfileRoute />} />
            <Route path="admin/kyc" element={<AdminRoute />} />
            <Route path="verify" element={<Verify />} />
            <Route path="items/:id" element={<ItemPage />} />
            <Route path="requests/:id" element={<RequestPage />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </SessionProvider>
    </BrowserRouter>
  )
}
