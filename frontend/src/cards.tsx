import type { ReactNode } from 'react'
import type { Item, WantedRequest } from './api'

const away = (d: number | null) => (d === null ? '' : `${d} km away · `)

export function ItemCard({ item, children }: { item: Item; children?: ReactNode }) {
  return (
    <article className="card">
      {item.photos.length > 0 && (
        <div className="photos">{item.photos.map((p) => <img key={p} src={p} alt={item.title} loading="lazy" />)}</div>
      )}
      <h3>{item.title}</h3>
      <p>₹{item.price_per_day}/day · deposit ₹{item.deposit}</p>
      <small className="muted">
        <span className="tag">{item.category}</span> {away(item.distance_km)}{item.area_name && `${item.area_name} · `}by {item.owner_name}
      </small>
      {children}
    </article>
  )
}

export function RequestCard({ req, children }: { req: WantedRequest; children?: ReactNode }) {
  return (
    <article className="card wanted">
      <h3>{req.title}</h3>
      <p>
        {req.max_price_per_day ? `Budget up to ₹${req.max_price_per_day}/day` : 'Open budget'}
        {req.needed_from && ` · ${req.needed_from}${req.needed_to ? ` → ${req.needed_to}` : ''}`}
      </p>
      <small className="muted">
        <span className="tag">{req.category}</span> {away(req.distance_km)}{req.area_name && `${req.area_name} · `}by {req.requester_name}
      </small>
      {children}
    </article>
  )
}
