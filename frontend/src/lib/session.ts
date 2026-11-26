import { createContext, useContext } from 'react'
import type { User } from '../api'

export type Session = {
  user: User | null
  loading: boolean
  setUser: (u: User) => void
  logout: () => Promise<void>
}

export const SessionContext = createContext<Session | null>(null)

export function useSession() {
  const s = useContext(SessionContext)
  if (!s) throw new Error('useSession outside SessionProvider')
  return s
}
