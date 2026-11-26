import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api, CATEGORY_META, errorText, type Item, type WantedRequest } from '../api'
import { ItemCard } from '../cards'
import { ArrowLeftIcon } from '../components/icons'
import { Avatar, Banner } from '../components/ui'
import { useSession } from '../lib/session'

export function RequestPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user } = useSession()
  const [req, setReq] = useState<WantedRequest | null>(null)
  const [matches, setMatches] = useState<Item[]>([])
  const [err, setErr] = useState('')
  const [notFound, setNotFound] = useState(false)
  const reqId = Number(id)

  useEffect(() => {
    api.getRequest(reqId).then(setReq).catch((e) => (e?.status === 404 ? setNotFound(true) : setErr(errorText(e))))
    api.matchingItems(reqId).then(setMatches).catch(() => {})
  }, [reqId])

  if (notFound) return <div className="empty-state"><span className="emoji-xl">📭</span><p>This request was removed.</p><Link className="btn btn-primary" to="/">Home</Link></div>
  if (!req) return err ? <Banner tone="error">{err}</Banner> : <div className="skeleton" style={{ minHeight: 300 }} />
  const cat = CATEGORY_META[req.category]
  const mine = user?.id === req.requester_id

  return (
    <div className="detail narrow">
      <button className="btn btn-ghost btn-sm back" onClick={() => (history.length > 1 ? navigate(-1) : navigate('/'))}>
        <ArrowLeftIcon size={18} /> Back
      </button>
      <section className="card-panel req-detail">
        <span className="req-emoji big">{cat?.emoji ?? '📦'}</span>
        <h1 className="detail-title">{req.title}</h1>
        <div className="req-tags">
          <span className="chip-static">{req.max_price_per_day ? `Budget up to ₹${req.max_price_per_day}/day` : 'Open budget'}</span>
          {req.needed_from && <span className="chip-static">📅 {req.needed_from}{req.needed_to && ` → ${req.needed_to}`}</span>}
          <span className="chip-static">{cat?.label ?? req.category}</span>
          <span className="chip-static">Lenders within {req.radius_km} km</span>
        </div>
        {req.description && <p className="detail-desc">{req.description}</p>}
        <div className="owner-row"><Avatar name={req.requester_name} size={36} />
          <span><b>{mine ? 'You' : req.requester_name}</b><span className="muted small"> · {req.area_name || 'Nearby'}{req.distance_km !== null && ` · ≈${req.distance_km} km away`}</span></span></div>
        {!mine && <p className="muted small">Have one? List it and {req.requester_name} will see it in their matches.</p>}
      </section>
      <h2 className="section-title">{mine ? 'Items that match your request' : 'Already listed nearby'}</h2>
      {matches.length
        ? <div className="grid">{matches.map((i) => <ItemCard key={i.id} item={i} />)}</div>
        : <p className="muted">No matching items available on those dates yet.</p>}
    </div>
  )
}
