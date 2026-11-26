import { useEffect, useRef, useState } from 'react'
import { api, errorText, type User } from '../api'
import { AuthBackground } from '../components/AuthBackground'
import { HeroAnimation } from '../components/HeroAnimation'
import { ArrowLeftIcon, Logo } from '../components/icons'
import { Banner } from '../components/ui'

/**
 * Phone-first sign-in, the pattern Indian consumer apps use:
 * number -> OTP -> (new number only) name + email. Email/password stays as a fallback.
 */
type Step = 'phone' | 'otp' | 'details' | 'email'

function FloatInput({ label, prefix, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { label: string; prefix?: string }) {
  return (
    <label className={`float ${prefix ? 'has-prefix' : ''}`}>
      {prefix && <span className="float-prefix">{prefix}</span>}
      <input placeholder=" " {...props} />
      <span className="float-label">{label}</span>
    </label>
  )
}

function OtpBoxes({ value, onChange, disabled }: { value: string; onChange: (v: string) => void; disabled?: boolean }) {
  const refs = useRef<(HTMLInputElement | null)[]>([])
  useEffect(() => { refs.current[0]?.focus() }, [])
  const set = (i: number, d: string) => {
    const digits = d.replace(/\D/g, '')
    if (digits.length > 1) { // pasted / autofilled the whole code
      onChange(digits.slice(0, 6)); refs.current[Math.min(digits.length, 6) - 1]?.focus(); return
    }
    const next = (value.slice(0, i) + digits + value.slice(i + 1)).slice(0, 6)
    onChange(next)
    if (digits && i < 5) refs.current[i + 1]?.focus()
  }
  return (
    <div className="otp-boxes" role="group" aria-label="6-digit code">
      {Array.from({ length: 6 }, (_, i) => (
        <input key={i} ref={(el) => { refs.current[i] = el }} value={value[i] ?? ''} disabled={disabled}
          inputMode="numeric" autoComplete={i === 0 ? 'one-time-code' : 'off'} maxLength={6} aria-label={`Digit ${i + 1}`}
          onChange={(e) => set(i, e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Backspace' && !value[i] && i > 0) refs.current[i - 1]?.focus() }} />
      ))}
    </div>
  )
}

export function AuthScreen({ onAuthed }: { onAuthed: (u: User) => void }) {
  const [step, setStep] = useState<Step>('phone')
  const [phone, setPhone] = useState('')
  const [code, setCode] = useState('')
  const [devCode, setDevCode] = useState<string | null>(null)
  const [resendIn, setResendIn] = useState(0)
  const [signupToken, setSignupToken] = useState('')
  // 'signup' collects name + email up front, so a new number is created right after the OTP.
  const [intent, setIntent] = useState<'login' | 'signup'>('login')
  const [pending, setPending] = useState<{ name: string; email: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  useEffect(() => {
    if (resendIn <= 0) return
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000)
    return () => clearTimeout(t)
  }, [resendIn])

  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setErr('')
    try { await fn() } catch (x) { setErr(errorText(x)) } finally { setBusy(false) }
  }
  // The API has set an httpOnly session cookie; the token in the body is for non-browser clients.
  const finish = (_token: string, u: User) => onAuthed(u)

  const sendOtp = () => run(async () => {
    const r = await api.otpRequest(phone)
    setDevCode(r.dev_code); setResendIn(r.resend_in); setCode(''); setStep('otp')
  })
  const verify = (c = code) => run(async () => {
    const r = await api.otpVerify(phone, c)
    if (r.is_new && r.signup_token) {
      if (intent === 'signup' && pending) {
        try {
          const made = await api.otpSignup({ signup_token: r.signup_token, ...pending })
          finish(made.access_token, made.user)
        } catch (x) {
          // e.g. email already used: the phone is verified, so let them fix details without a new OTP
          setSignupToken(r.signup_token); setStep('details'); throw x
        }
      } else {
        setSignupToken(r.signup_token); setStep('details')
      }
    } else if (r.access_token && r.user) {
      finish(r.access_token, r.user) // number already has an account: just log in
    }
  })
  const switchIntent = (i: 'login' | 'signup') => { setIntent(i); setErr(''); setStep('phone') }

  useEffect(() => {
    if (step === 'otp' && code.length === 6 && !busy) verify(code)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code])

  const masked = phone.length === 10 ? `+91 ${phone.slice(0, 5)} ${phone.slice(5)}` : phone

  return (
    <div className="auth2">
      <section className="auth2-hero">
        <AuthBackground />
        <div className="auth2-hero-inner">
          <div className="auth-brand light"><Logo size={38} /><span>Rentify</span></div>
          <h1>Rent anything.<br /><span className="hl">From people nearby.</span></h1>
          <p className="auth2-sub">Cameras, tents, tools, party gear. Borrow from verified neighbours, or earn from what you already own.</p>
          <HeroAnimation />
        </div>
      </section>

      <section className="auth2-panel" aria-live="polite">
        <div className="auth2-card" key={step}>
          {step !== 'phone' && (
            <button className="icon-btn" aria-label="Back" onClick={() => { setStep('phone'); setErr('') }}>
              <ArrowLeftIcon />
            </button>
          )}

          {step === 'phone' && intent === 'login' && (
            <>
              <div className="auth2-head">
                <div>
                  <h2>Login</h2>
                  <p>or <button type="button" className="link" onClick={() => switchIntent('signup')}>create an account</button></p>
                  <span className="auth2-underline" />
                </div>
                <div className="auth2-badge" aria-hidden="true"><span>📷</span><span>⛺</span><span>🔧</span><span>🎉</span></div>
              </div>
              <form className="form" onSubmit={(e) => { e.preventDefault(); setPending(null); sendOtp() }}>
                <FloatInput label="Phone number" prefix="+91" value={phone} required autoFocus
                  inputMode="numeric" autoComplete="tel-national" pattern="[6-9][0-9]{9}" maxLength={10}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))} />
                {err && <Banner tone="error">{err}</Banner>}
                <button className="btn btn-primary btn-block btn-lg" disabled={busy || phone.length !== 10}>
                  {busy ? 'Sending code…' : 'Login'}
                </button>
              </form>
              <p className="auth2-legal">By clicking on Login, you agree to our <a href="#terms">Terms</a> and <a href="#privacy">Privacy Policy</a>.</p>
              <button className="link auth2-alt" onClick={() => { setStep('email'); setErr('') }}>Use email and password instead</button>
            </>
          )}

          {step === 'phone' && intent === 'signup' && (
            <>
              <div className="auth2-head">
                <div>
                  <h2>Sign up</h2>
                  <p>or <button type="button" className="link" onClick={() => switchIntent('login')}>login to your account</button></p>
                  <span className="auth2-underline" />
                </div>
                <div className="auth2-badge" aria-hidden="true"><span>🏠</span><span>🧳</span><span>🤝</span><span>✨</span></div>
              </div>
              <form className="form" onSubmit={(e) => {
                e.preventDefault()
                const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>
                setPending({ name: f.name.trim(), email: f.email.trim() })
                sendOtp()
              }}>
                <FloatInput label="Phone number" prefix="+91" value={phone} required autoFocus
                  inputMode="numeric" autoComplete="tel-national" pattern="[6-9][0-9]{9}" maxLength={10}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))} />
                <FloatInput label="Full name" name="name" required minLength={2} autoComplete="name" defaultValue={pending?.name} />
                <FloatInput label="Email" name="email" type="email" required autoComplete="email" defaultValue={pending?.email} />
                {err && <Banner tone="error">{err}</Banner>}
                <button className="btn btn-primary btn-block btn-lg" disabled={busy || phone.length !== 10}>
                  {busy ? 'Sending code…' : 'Continue'}
                </button>
              </form>
              <p className="auth2-legal">By creating an account, you agree to our <a href="#terms">Terms</a> and <a href="#privacy">Privacy Policy</a>.</p>
            </>
          )}

          {step === 'otp' && (
            <>
              <div className="auth2-head"><div>
                <h2>Enter OTP</h2>
                <p>Sent to <b>{masked}</b> · <button type="button" className="link" onClick={() => setStep('phone')}>Edit</button></p>
                <span className="auth2-underline" />
              </div></div>
              {devCode && <Banner tone="info">🧪 <b>Dev mode:</b> no SMS provider yet, your code is <b className="mono">{devCode}</b></Banner>}
              <form className="form" onSubmit={(e) => { e.preventDefault(); verify() }}>
                <OtpBoxes value={code} onChange={setCode} disabled={busy} />
                {err && <Banner tone="error">{err}</Banner>}
                <button className="btn btn-primary btn-block btn-lg" disabled={busy || code.length !== 6}>
                  {busy ? 'Verifying…' : intent === 'signup' ? 'Verify and create account' : 'Verify and continue'}
                </button>
              </form>
              <p className="auth2-resend">
                {resendIn > 0
                  ? <>Resend code in <b>0:{String(resendIn).padStart(2, '0')}</b></>
                  : <>Didn't get it? <button className="link" onClick={sendOtp} disabled={busy}>Resend code</button></>}
              </p>
            </>
          )}

          {step === 'details' && (
            <>
              <div className="auth2-head"><div>
                <h2>Sign up</h2>
                <p><span className="verified-chip">✓ {masked} verified</span></p>
                <span className="auth2-underline" />
              </div></div>
              <form className="form" onSubmit={(e) => {
                e.preventDefault()
                const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>
                run(async () => { const r = await api.otpSignup({ signup_token: signupToken, name: f.name, email: f.email }); finish(r.access_token, r.user) })
              }}>
                <FloatInput label="Full name" name="name" required minLength={2} autoComplete="name" autoFocus defaultValue={pending?.name} />
                <FloatInput label="Email" name="email" type="email" required autoComplete="email" defaultValue={pending?.email} />
                {err && <Banner tone="error">{err}</Banner>}
                <button className="btn btn-primary btn-block btn-lg" disabled={busy}>{busy ? 'Creating account…' : 'Create account'}</button>
              </form>
              <p className="auth2-legal">Next: a short profile and ID check, so everyone on Rentify is verified.</p>
            </>
          )}

          {step === 'email' && (
            <>
              <div className="auth2-head"><div>
                <h2>Login with email</h2>
                <p>For accounts created with a password.</p>
                <span className="auth2-underline" />
              </div></div>
              <form className="form" onSubmit={(e) => {
                e.preventDefault()
                const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>
                run(async () => { const r = await api.login({ email: f.email, password: f.password }); finish(r.access_token, r.user) })
              }}>
                <FloatInput label="Email" name="email" type="email" required autoComplete="email" autoFocus />
                <FloatInput label="Password" name="password" type="password" required autoComplete="current-password" />
                {err && <Banner tone="error">{err}</Banner>}
                <button className="btn btn-primary btn-block btn-lg" disabled={busy}>{busy ? 'Logging in…' : 'Login'}</button>
              </form>
              <button className="link auth2-alt" onClick={() => { setStep('phone'); setErr('') }}>Use phone number instead</button>
            </>
          )}
        </div>
      </section>
    </div>
  )
}
