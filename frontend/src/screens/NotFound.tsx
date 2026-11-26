import { Link } from 'react-router-dom'

export function NotFound() {
  return (
    <div className="empty-state">
      <span className="emoji-xl">🧭</span>
      <p>We couldn't find that page.</p>
      <Link className="btn btn-primary" to="/">Back to home</Link>
    </div>
  )
}
