import { useState } from 'react'
import { api, errorText, type Mode, type User } from '../api'
import { Logo, LogoutIcon, PinIcon } from '../components/icons'
import { Backdrop } from '../components/Backdrop'
import { Banner, Field, Steps } from '../components/ui'
import { CITY_NAMES, currentPosition, nearestCity } from '../lib/cities'

/** Quick start after login: where are you (optional) -> renter or owner. No ID check here. */
export function Onboarding({ user, onUser, onLogout }: { user: User; onUser: (u: User) => void; onLogout: () => void }) {
  const [step, setStep] = useState<'location' | 'role'>(user.city ? 'role' : 'location')
  return (
    <div className="onboarding">
      <Backdrop />
      <header className="onb-top">
        <div className="auth-brand"><Logo size={30} /><span>Rentify</span></div>
        <button className="btn btn-ghost btn-sm" onClick={onLogout}><LogoutIcon size={18} /> Log out</button>
      </header>
      <div className="onb-body">
        <Steps current={step === 'location' ? 0 : 1} labels={['Your location', 'Your role']} />
        <div key={step} className="page-enter">
        {step === 'location' && (
          <LocationForm user={user} onSaved={(u) => { onUser(u); setStep('role') }} onSkip={() => setStep('role')} />
        )}
        {step === 'role' && <RolePicker onPicked={onUser} />}
        </div>
      </div>
    </div>
  )
}

export function LocationForm({ user, onSaved, onSkip, submitLabel = 'Continue' }: {
  user: User; onSaved: (u: User) => void; onSkip?: () => void; submitLabel?: string
}) {
  const [city, setCity] = useState(user.city)
  const [area, setArea] = useState(user.area)
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null)
  const [detecting, setDetecting] = useState(false)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [err, setErr] = useState('')

  async function detect() {
    setDetecting(true); setErr(''); setNote('')
    try {
      const pos = await currentPosition()
      const c = { lat: pos.coords.latitude, lng: pos.coords.longitude }
      setCoords(c)
      const found = nearestCity(c.lat, c.lng)
      if (found) { setCity(found); setNote(`📍 Detected ${found}. Add your area for better matches.`) }
      else setNote('📍 Location found, but no city nearby in our list. Please type your city.')
    } catch (x) { setErr(errorText(x)) } finally { setDetecting(false) }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true); setErr('')
    try { onSaved(await api.setLocation({ city, area, ...(coords ?? {}) })) } catch (x) { setErr(errorText(x)) } finally { setBusy(false) }
  }

  return (
    <form className="card-panel form" onSubmit={save}>
      <div className="onb-head">
        <span className="onb-icon"><PinIcon size={28} /></span>
        <h1>Where are you?</h1>
        <p className="muted">We show items and requests near you. Your exact location is never shown to others.</p>
      </div>
      <button type="button" className="btn btn-secondary btn-block" onClick={detect} disabled={detecting}>
        <PinIcon size={18} /> {detecting ? 'Detecting…' : 'Use my current location'}
      </button>
      {note && <Banner tone="info">{note}</Banner>}
      <div className="or-sep"><span>or enter it yourself</span></div>
      <div className="grid-2">
        <Field label="City">
          <input value={city} onChange={(e) => setCity(e.target.value)} list="city-list" required minLength={2} autoComplete="address-level2" placeholder="e.g. Bengaluru" />
          <datalist id="city-list">{CITY_NAMES.map((c) => <option key={c} value={c} />)}</datalist>
        </Field>
        <Field label="Area / locality" hint="Optional">
          <input value={area} onChange={(e) => setArea(e.target.value)} maxLength={100} placeholder="e.g. Koramangala" />
        </Field>
      </div>
      {err && <Banner tone="error">{err}</Banner>}
      <button className="btn btn-primary btn-block" disabled={busy || city.trim().length < 2}>{busy ? 'Saving…' : submitLabel}</button>
      {onSkip && <button type="button" className="link skip" onClick={onSkip}>Skip for now</button>}
    </form>
  )
}

export function RolePicker({ onPicked, current }: { onPicked: (u: User) => void; current?: Mode | null }) {
  const [choice, setChoice] = useState<Mode | null>(current ?? null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const roles: { id: Mode; emoji: string; title: string; text: string }[] = [
    { id: 'renter', emoji: '🧳', title: 'I want to rent', text: 'Find things nearby for a day or a week, and post what you need.' },
    { id: 'owner', emoji: '🏠', title: 'I want to lend', text: 'Earn from things you own and see what people nearby are looking for.' },
  ]
  async function go() {
    if (!choice) return
    setBusy(true); setErr('')
    try { onPicked(await api.setMode(choice)) } catch (x) { setErr(errorText(x)) } finally { setBusy(false) }
  }
  return (
    <div className="card-panel">
      <div className="onb-head">
        <h1>How will you use Rentify?</h1>
        <p className="muted">You can switch any time from your profile.</p>
      </div>
      <div className="role-grid" role="radiogroup">
        {roles.map((r) => (
          <button key={r.id} role="radio" aria-checked={choice === r.id}
            className={`role-card ${r.id} ${choice === r.id ? 'on' : ''}`} onClick={() => setChoice(r.id)}>
            <span className="role-emoji">{r.emoji}</span>
            <b>{r.title}</b>
            <span>{r.text}</span>
          </button>
        ))}
      </div>
      {err && <Banner tone="error">{err}</Banner>}
      <button className="btn btn-primary btn-block" disabled={!choice || busy} onClick={go}>
        {busy ? 'Saving…' : 'Continue'}
      </button>
    </div>
  )
}
