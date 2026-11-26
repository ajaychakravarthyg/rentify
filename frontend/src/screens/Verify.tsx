import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { api, errorText, type DocType, type User } from '../api'
import { CameraIcon, ClockIcon, ShieldIcon } from '../components/icons'
import { Confetti } from '../components/Backdrop'
import { Avatar, Banner, Field, Steps } from '../components/ui'
import { useSession } from '../lib/session'

const STEP_INDEX = { profile: 0, kyc: 1, kyc_pending: 2, verified: 3 } as const

/**
 * ID verification, asked for only when the user posts or rents something.
 * /verify?next=/post sends them back to what they were doing once verified.
 */
export function Verify() {
  const { user: maybeUser, setUser } = useSession()
  const user = maybeUser as User
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const next = params.get('next')?.startsWith('/') ? params.get('next')! : '/'
  const step = user.verification_step

  if (step === 'verified') {
    return (
      <div className="narrow">
        <div className="card-panel center celebrate">
          <Confetti />
          <span className="onb-icon success pop-big"><ShieldIcon size={28} /></span>
          <h1>You're verified 🎉</h1>
          <p className="muted">You can now post items, ask for things and rent on Rentify.</p>
          <button className="btn btn-primary" onClick={() => navigate(next, { replace: true })}>Continue</button>
        </div>
      </div>
    )
  }

  return (
    <div className="narrow stack">
      <div className="verify-intro">
        <span className="onb-icon"><ShieldIcon size={26} /></span>
        <div>
          <h1>Verify your ID</h1>
          <p className="muted">Needed once, before you post or rent, so everyone on Rentify knows who they are dealing with.
            Browsing never needs it. <Link to={next}>Not now</Link></p>
        </div>
      </div>
      <Steps current={STEP_INDEX[step]} labels={['Your details', 'ID document', 'Review']} />
      {step === 'profile' && <ProfileForm user={user} onSaved={setUser} submitLabel="Continue to ID" />}
      {step === 'kyc' && <KycForm user={user} onSubmitted={setUser} />}
      {step === 'kyc_pending' && <KycPending onUser={setUser} next={next} />}
    </div>
  )
}

export function ProfileForm({ user, onSaved, submitLabel = 'Continue' }: { user: User; onSaved: (u: User) => void; submitLabel?: string }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [avatar, setAvatar] = useState(user.avatar)

  async function pickAvatar(file: File | undefined) {
    if (!file) return
    setErr('')
    try { const u = await api.uploadAvatar(file); setAvatar(u.avatar) } catch (x) { setErr(errorText(x)) }
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>
    setBusy(true); setErr('')
    try {
      onSaved(await api.updateProfile({ name: f.name, phone: user.phone_verified ? undefined : f.phone, city: f.city, area: f.area, bio: f.bio }))
    } catch (x) { setErr(errorText(x)) } finally { setBusy(false) }
  }

  return (
    <form className="card-panel form" onSubmit={submit}>
      <div className="onb-head">
        <h1>{submitLabel === 'Save changes' ? 'Edit profile' : 'Your details'}</h1>
        <p className="muted">This is what lenders and borrowers see when you contact them.</p>
      </div>
      <div className="avatar-pick">
        <Avatar name={user.name} src={avatar} size={84} />
        <label className="btn btn-secondary btn-sm">
          <CameraIcon size={18} /> {avatar ? 'Change photo' : 'Add photo'}
          <input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => pickAvatar(e.target.files?.[0])} />
        </label>
      </div>
      <Field label="Full name"><input name="name" defaultValue={user.name} required minLength={2} autoComplete="name" /></Field>
      <Field label="Mobile number" hint={user.phone_verified ? 'Verified with OTP' : '10-digit Indian mobile number'}>
        <div className="input-prefix"><span>+91</span>
          {user.phone_verified
            ? <input value={user.phone ?? ''} readOnly aria-readonly="true" className="readonly" />
            : <input name="phone" defaultValue={user.phone ?? ''} inputMode="numeric" pattern="[6-9][0-9]{9}" maxLength={10} required autoComplete="tel-national" />}
        </div>
      </Field>
      <div className="grid-2">
        <Field label="City"><input name="city" defaultValue={user.city || 'Bengaluru'} required minLength={2} /></Field>
        <Field label="Area / locality"><input name="area" defaultValue={user.area} placeholder="e.g. Koramangala" required minLength={2} /></Field>
      </div>
      <Field label="About you" hint="Optional. A line or two helps build trust.">
        <textarea name="bio" defaultValue={user.bio} maxLength={500} rows={3} placeholder="e.g. Photographer, happy to lend my gear on weekdays." />
      </Field>
      {err && <Banner tone="error">{err}</Banner>}
      <button className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Saving…' : submitLabel}</button>
    </form>
  )
}

const DOCS: { id: DocType; label: string; hint: string; placeholder: string }[] = [
  { id: 'aadhaar', label: 'Aadhaar', hint: '12 digits', placeholder: 'XXXX XXXX XXXX' },
  { id: 'pan', label: 'PAN card', hint: 'e.g. ABCDE1234F', placeholder: 'ABCDE1234F' },
  { id: 'driving_licence', label: 'Driving licence', hint: 'e.g. KA0120190012345', placeholder: 'KA0120190012345' },
  { id: 'passport', label: 'Passport', hint: 'e.g. K1234567', placeholder: 'K1234567' },
]

function ImagePick({ name, label, capture, icon }: { name: string; label: string; capture?: 'user' | 'environment'; icon: string }) {
  const [preview, setPreview] = useState<string | null>(null)
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])
  return (
    <label className={`image-pick ${preview ? 'has' : ''}`}>
      {preview ? <img src={preview} alt="" /> : <span className="image-pick-empty"><span className="emoji">{icon}</span>{label}</span>}
      <input type="file" name={name} accept="image/jpeg,image/png,image/webp" capture={capture} required
        onChange={(e) => { const f = e.target.files?.[0]; setPreview(f ? URL.createObjectURL(f) : null) }} />
      {preview && <span className="image-pick-change">Change</span>}
    </label>
  )
}

function KycForm({ user, onSubmitted }: { user: User; onSubmitted: (u: User) => void }) {
  const [doc, setDoc] = useState<DocType>('aadhaar')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const meta = DOCS.find((d) => d.id === doc)!

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    fd.set('doc_type', doc)
    setBusy(true); setErr('')
    try { onSubmitted(await api.submitKyc(fd)) } catch (x) { setErr(errorText(x)) } finally { setBusy(false) }
  }

  return (
    <form className="card-panel form" onSubmit={submit}>
      <div className="onb-head">
        <span className="onb-icon"><ShieldIcon size={28} /></span>
        <h1>Your ID document</h1>
        <p className="muted">Choose one document. It takes about a minute.</p>
      </div>
      {user.kyc_status === 'rejected' && (
        <Banner tone="error"><b>Your last submission wasn't approved.</b> {user.kyc_rejection_reason ?? ''} Please try again.</Banner>
      )}

      <div className="field">
        <span className="field-label">ID document</span>
        <div className="choice-grid" role="radiogroup">
          {DOCS.map((d) => (
            <button type="button" key={d.id} role="radio" aria-checked={doc === d.id}
              className={`choice ${doc === d.id ? 'on' : ''}`} onClick={() => setDoc(d.id)}>{d.label}</button>
          ))}
        </div>
      </div>
      <Field label={`${meta.label} number`} hint={meta.hint}>
        <input name="doc_number" key={doc} placeholder={meta.placeholder} required autoComplete="off"
          inputMode={doc === 'aadhaar' ? 'numeric' : 'text'} style={{ textTransform: doc === 'aadhaar' ? undefined : 'uppercase' }} />
      </Field>
      <div className="grid-2">
        <Field label="Name as on document"><input name="name_on_doc" defaultValue={user.name} required minLength={2} /></Field>
        <Field label="Date of birth"><input name="dob" type="date" required max={new Date().toISOString().slice(0, 10)} /></Field>
      </div>
      <div className="grid-2">
        <div className="field"><span className="field-label">Photo of the document</span>
          <ImagePick name="doc_front" label="Front side" icon="🪪" capture="environment" /></div>
        <div className="field"><span className="field-label">Selfie</span>
          <ImagePick name="selfie" label="Take a selfie" icon="🤳" capture="user" /></div>
      </div>
      <Banner tone="info">
        🔒 We keep only the <b>last 4 digits</b> of your ID number. Your photos are stored privately and seen only by our verification team.
      </Banner>
      {err && <Banner tone="error">{err}</Banner>}
      <button className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Uploading…' : 'Submit for verification'}</button>
    </form>
  )
}

function KycPending({ onUser, next }: { onUser: (u: User) => void; next: string }) {
  const [checking, setChecking] = useState(false)
  const check = async () => {
    setChecking(true)
    try { onUser(await api.me()) } finally { setChecking(false) }
  }
  useEffect(() => {
    const t = setInterval(() => { api.me().then(onUser).catch(() => {}) }, 15000)
    return () => clearInterval(t)
  }, [onUser])
  return (
    <div className="card-panel center">
      <span className="pending-icon"><ClockIcon size={40} /></span>
      <h1>Verification in progress</h1>
      <p className="muted">We're checking your documents. This usually takes less than 24 hours, and this page updates by itself.
        Meanwhile you can keep browsing.</p>
      <div className="btn-row">
        <Link className="btn btn-ghost" to={next === '/post' ? '/' : next}>Keep browsing</Link>
        <button className="btn btn-secondary" onClick={check} disabled={checking}>{checking ? 'Checking…' : 'Check status'}</button>
      </div>
    </div>
  )
}

