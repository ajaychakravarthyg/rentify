import { useState } from 'react'
import { api, errorText, setToken, type User } from '../api'
import { HeroAnimation } from '../components/HeroAnimation'
import { Logo } from '../components/icons'
import { Banner, Field } from '../components/ui'

export function AuthScreen({ onAuthed }: { onAuthed: (u: User) => void }) {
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
    } catch (x) { setErr(errorText(x)) } finally { setBusy(false) }
  }

  return (
    <div className="auth-screen">
      <section className="auth-hero">
        <div className="auth-brand"><Logo size={40} /><span>Rentify</span></div>
        <h1>Rent anything.<br />From people nearby.</h1>
        <p>Cameras for a wedding, a drill for a weekend, a tent for a trek. Borrow from verified neighbours, or earn from things you already own.</p>
        <HeroAnimation />
        <ul className="auth-points">
          <li><span>🛡️</span> Every member is KYC-verified</li>
          <li><span>📍</span> Matched by distance</li>
          <li><span>🔁</span> Rent and lend from one account</li>
        </ul>
      </section>

      <section className="auth-panel">
        <div className="auth-card">
          <div className="auth-brand auth-brand-mobile"><Logo size={36} /><span>Rentify</span></div>
          <h2>{mode === 'login' ? 'Welcome back' : 'Create your account'}</h2>
          <p className="muted">{mode === 'login' ? 'Log in to continue.' : 'It takes about two minutes, including verification.'}</p>

          <form onSubmit={submit} className="form">
            {mode === 'register' && (
              <Field label="Full name"><input name="name" autoComplete="name" required minLength={2} /></Field>
            )}
            <Field label="Email"><input name="email" type="email" autoComplete="email" required /></Field>
            <Field label="Password" hint={mode === 'register' ? 'At least 8 characters' : undefined}>
              <input name="password" type="password" required minLength={mode === 'register' ? 8 : undefined}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
            </Field>
            {err && <Banner tone="error">{err}</Banner>}
            <button className="btn btn-primary btn-block" disabled={busy}>
              {busy ? 'Please wait…' : mode === 'login' ? 'Log in' : 'Create account'}
            </button>
          </form>

          <p className="auth-switch">
            {mode === 'login' ? "New to Rentify? " : 'Already have an account? '}
            <button className="link" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setErr('') }}>
              {mode === 'login' ? 'Create an account' : 'Log in'}
            </button>
          </p>
        </div>
      </section>
    </div>
  )
}
