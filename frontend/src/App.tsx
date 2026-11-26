import { useEffect, useState } from 'react'
import { api, ApiError, setToken, type User } from './api'
import { Logo } from './components/icons'
import { AuthScreen } from './screens/AuthScreen'
import { Onboarding } from './screens/Onboarding'
import { Shell } from './screens/Shell'

export default function App() {
  const [user, setUser] = useState<User | null>(null)
  const [booting, setBooting] = useState(api.hasToken())

  useEffect(() => {
    if (!api.hasToken()) return
    api.me()
      .then(setUser)
      .catch((e) => { if (e instanceof ApiError && e.status === 401) setToken(null) })
      .finally(() => setBooting(false))
  }, [])

  const logout = () => { setToken(null); setUser(null) }

  useEffect(() => {
    const onExpired = () => setUser(null)
    window.addEventListener('rentify:logged-out', onExpired)
    return () => window.removeEventListener('rentify:logged-out', onExpired)
  }, [])

  if (booting) return <div className="splash"><Logo size={56} /></div>
  if (!user) return <AuthScreen onAuthed={setUser} />
  if (user.onboarding_step !== 'done') return <Onboarding user={user} onUser={setUser} onLogout={logout} />
  return <Shell user={user} onUser={setUser} onLogout={logout} />
}
