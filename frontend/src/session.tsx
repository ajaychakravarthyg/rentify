import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { api, markSession, type User } from './api'
import { SessionContext } from './lib/session'

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUserState] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  const setUser = useCallback((u: User) => { markSession(true); setUserState(u) }, [])

  useEffect(() => {
    // The cookie (if any) is sent automatically; /me tells us who we are.
    api.me().then(setUser).catch(() => setUserState(null)).finally(() => setLoading(false))
    const onExpired = () => setUserState(null)
    window.addEventListener('rentify:logged-out', onExpired)
    return () => window.removeEventListener('rentify:logged-out', onExpired)
  }, [setUser])

  const logout = useCallback(async () => {
    markSession(false)
    try { await api.logout() } catch { /* already logged out */ }
    setUserState(null)
  }, [])

  return <SessionContext.Provider value={{ user, loading, setUser, logout }}>{children}</SessionContext.Provider>
}
