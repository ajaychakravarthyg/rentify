import { useState } from 'react'
import { api, setToken, type User } from './api'

export function AuthForm({ onAuthed, reason }: { onAuthed: (u: User) => void; reason?: string }) {
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>
    setBusy(true); setErr('')
    try {
      const res = mode === 'login'
        ? await api.login({ email: f.email, password: f.password })
        : await api.register({ name: f.name, email: f.email, password: f.password })
      setToken(res.access_token)
      onAuthed(res.user)
    } catch (x) {
      setErr(x instanceof Error ? x.message : String(x))
    } finally { setBusy(false) }
  }

  return (
    <form onSubmit={submit} className="post auth">
      {reason && <p className="muted">{reason}</p>}
      <div className="toggle">
        <button type="button" className={mode === 'login' ? 'on' : ''} onClick={() => setMode('login')}>Log in</button>
        <button type="button" className={mode === 'register' ? 'on' : ''} onClick={() => setMode('register')}>Sign up</button>
      </div>
      {mode === 'register' && <input name="name" placeholder="Your name" autoComplete="name" required />}
      <input name="email" type="email" placeholder="Email" autoComplete="email" required />
      <input name="password" type="password" placeholder={mode === 'register' ? 'Password (8+ characters)' : 'Password'}
        autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={mode === 'register' ? 8 : undefined} required />
      {err && <p className="error">{err}</p>}
      <button disabled={busy}>{busy ? 'Please wait…' : mode === 'login' ? 'Log in' : 'Create account'}</button>
    </form>
  )
}
