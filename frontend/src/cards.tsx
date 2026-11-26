import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { CATEGORY_META, type Item, type WantedRequest } from './api'
import { PinIcon } from './components/icons'
import { Avatar } from './components/ui'

export function ItemCard({ item, children }: { item: Item; children?: ReactNode }) {
  const cat = CATEGORY_META[item.category]
  return (
    <article className="item-card">
      <Link to={`/items/${item.id}`} className="item-media" aria-label={item.title}>
        {item.photos[0]
          ? <img src={item.photos[0]} alt={item.title} loading="lazy" />
          : <span className="item-media-empty" style={{ background: `linear-gradient(135deg, ${cat?.c1 ?? '#a855f7'}, ${cat?.c2 ?? '#0ea5e9'})` }}>{cat?.emoji ?? '📦'}</span>}
        {item.distance_km !== null && <span className="badge-float" title="Approximate: exact spot is shared after booking"><PinIcon size={13} /> ≈{item.distance_km} km</span>}
        {item.photos.length > 1 && <span className="badge-float right">+{item.photos.length - 1}</span>}
      </Link>
      <div className="item-body">
        <div className="item-title-row">
          <h3><Link to={`/items/${item.id}`} className="title-link">{item.title}</Link></h3>
          <span className="price">₹{item.price_per_day}<small>/day</small></span>
        </div>
        <p className="muted small">{cat?.label ?? item.category}{item.area_name && ` · ${item.area_name}`}</p>
        <div className="item-foot">
          <span className="owner"><Avatar name={item.owner_name} size={22} /> {item.owner_name}</span>
          {item.deposit > 0 && <span className="muted small">Deposit ₹{item.deposit}</span>}
        </div>
        {children}
      </div>
    </article>
  )
}

export function RequestCard({ req, children }: { req: WantedRequest; children?: ReactNode }) {
  const cat = CATEGORY_META[req.category]
  return (
    <article className="req-card">
      <div className="req-head">
        <span className="req-emoji">{cat?.emoji ?? '📦'}</span>
        <div>
          <h3><Link to={`/requests/${req.id}`} className="title-link">{req.title}</Link></h3>
          <p className="muted small">
            <Avatar name={req.requester_name} size={18} /> {req.requester_name}
            {req.area_name && ` · ${req.area_name}`}
            {req.distance_km !== null && ` · ≈${req.distance_km} km away`}
          </p>
        </div>
      </div>
      <div className="req-tags">
        <span className="chip-static">{req.max_price_per_day ? `Up to ₹${req.max_price_per_day}/day` : 'Open budget'}</span>
        {req.needed_from && <span className="chip-static">📅 {req.needed_from}{req.needed_to ? ` → ${req.needed_to}` : ''}</span>}
        <span className="chip-static">{cat?.label ?? req.category}</span>
      </div>
      {req.description && <p className="req-desc">{req.description}</p>}
      {children}
    </article>
  )
}
