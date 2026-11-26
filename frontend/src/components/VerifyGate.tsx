import { Link } from 'react-router-dom'
import type { User } from '../api'
import { ClockIcon, ShieldIcon } from './icons'

/** Shown instead of an action (post / rent) until the user is verified. */
export function VerifyGate({ user, next, action }: { user: User; next: string; action: string }) {
  const pending = user.verification_step === 'kyc_pending'
  return (
    <div className="card-panel center verify-gate">
      <span className="onb-icon">{pending ? <ClockIcon size={28} /> : <ShieldIcon size={28} />}</span>
      <h1>{pending ? 'Your ID is being checked' : `Verify your ID to ${action}`}</h1>
      <p className="muted">
        {pending
          ? "We'll unlock posting as soon as it's approved, usually within 24 hours. You can keep browsing meanwhile."
          : 'A one-time check that keeps Rentify safe for lenders and borrowers. It takes about two minutes.'}
      </p>
      {pending
        ? <Link className="btn btn-secondary" to="/">Keep browsing</Link>
        : <Link className="btn btn-primary" to={`/verify?next=${encodeURIComponent(next)}`}>Verify now</Link>}
    </div>
  )
}
