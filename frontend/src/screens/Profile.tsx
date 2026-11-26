import { useState } from 'react'
import { api, errorText, type Mode, type User } from '../api'
import { LogoutIcon, ShieldIcon, SwapIcon } from '../components/icons'
import { Avatar, Banner } from '../components/ui'
import { Link } from 'react-router-dom'
import { ROLES } from '../lib/roles'
import { LocationForm } from './Onboarding'
import { ProfileForm } from './Verify'

export function Profile({ user, onUser, onLogout, onAdmin }: {
  user: User; onUser: (u: User) => void; onLogout: () => void; onAdmin: () => void
}) {
  const [editing, setEditing] = useState(false)
  const [editingLocation, setEditingLocation] = useState(false)
  const [err, setErr] = useState('')

  async function switchTo(m: Mode) {
    setErr('')
    try { onUser(await api.setMode(m)) } catch (x) { setErr(errorText(x)) }
  }

  if (editingLocation) return (
    <div className="narrow">
      <LocationForm user={user} submitLabel="Save location" onSaved={(u) => { onUser(u); setEditingLocation(false) }} />
      <button className="btn btn-ghost btn-block" onClick={() => setEditingLocation(false)}>Cancel</button>
    </div>
  )

  if (editing) return (
    <div className="narrow">
      <ProfileForm user={user} submitLabel="Save changes" onSaved={(u) => { onUser(u); setEditing(false) }} />
      <button className="btn btn-ghost btn-block" onClick={() => setEditing(false)}>Cancel</button>
    </div>
  )

  return (
    <div className="narrow stack">
      <section className="card-panel profile-head">
        <Avatar name={user.name} src={user.avatar} size={76} />
        <div>
          <h1>{user.name}</h1>
          <p className="muted">{[user.area, user.city].filter(Boolean).join(', ') || 'Location not set'}</p>
          {user.verification_step === 'verified'
            ? <span className="verified"><ShieldIcon size={15} /> KYC verified</span>
            : <span className="muted small">{user.verification_step === 'kyc_pending' ? 'ID check in progress' : 'Not verified yet'}</span>}
        </div>
        {user.profile_completed && <button className="btn btn-secondary btn-sm" onClick={() => setEditing(true)}>Edit</button>}
      </section>
      {user.bio && <p className="card-panel bio">{user.bio}</p>}

      <section className="card-panel">
        <h2 className="panel-title"><SwapIcon size={18} /> I'm using Rentify as</h2>
        <div className="seg" role="radiogroup">
          {(['renter', 'owner'] as Mode[]).map((m) => (
            <button key={m} role="radio" aria-checked={user.mode === m} className={user.mode === m ? 'on' : ''} onClick={() => switchTo(m)}>
              {ROLES[m].emoji} {ROLES[m].name}
            </button>
          ))}
        </div>
        {err && <Banner tone="error">{err}</Banner>}
      </section>

      <section className="card-panel rows">
        <div className="row"><span className="muted">Email</span><span>{user.email}</span></div>
        <div className="row"><span className="muted">Mobile</span><span>{user.phone ? `+91 ${user.phone.replace(/(\d{5})(\d{5})/, '$1 $2')}` : 'Not added'}</span></div>
        <button className="row row-btn" onClick={() => setEditingLocation(true)}>
          <span className="muted">Location</span><span>{[user.area, user.city].filter(Boolean).join(', ') || 'Set location'} ›</span>
        </button>
        {user.verification_step !== 'verified' && (
          <Link className="row row-btn" to="/verify"><span>🛡️ {user.verification_step === 'kyc_pending' ? 'ID check in progress' : 'Verify your ID'}</span><span>›</span></Link>
        )}
        {user.is_admin && (
          <button className="row row-btn" onClick={onAdmin}><span>🛡️ KYC review queue</span><span>›</span></button>
        )}
      </section>

      <button className="btn btn-ghost btn-block danger" onClick={onLogout}><LogoutIcon size={18} /> Log out</button>
    </div>
  )
}
