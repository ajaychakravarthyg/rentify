import { useCallback, useEffect, useState } from 'react'
import { Circle, MapContainer, TileLayer } from 'react-leaflet'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api, CATEGORY_META, errorText, type Block, type Item, type WantedRequest } from '../api'
import { RequestCard } from '../cards'
import { Calendar } from '../components/Calendar'
import { isBlocked } from '../lib/dates'
import { TILE_ATTRIBUTION, TILE_URL } from '../lib/map'
import { ArrowLeftIcon, ShieldIcon } from '../components/icons'
import { Avatar, Banner } from '../components/ui'
import { useSession } from '../lib/session'

const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000) + 1
const fmt = (n: number) => n.toLocaleString('en-IN')

export function ItemPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user } = useSession()
  const [item, setItem] = useState<Item | null>(null)
  const [blocks, setBlocks] = useState<Block[]>([])
  const [matches, setMatches] = useState<WantedRequest[]>([])
  const [photo, setPhoto] = useState(0)
  const [range, setRange] = useState<[string, string] | null>(null)
  const [err, setErr] = useState('')
  const [notFound, setNotFound] = useState(false)

  const itemId = Number(id)
  const load = useCallback(() => {
    Promise.all([api.getItem(itemId), api.itemBlocks(itemId)])
      .then(([i, b]) => { setItem(i); setBlocks(b) })
      .catch((e) => (e?.status === 404 ? setNotFound(true) : setErr(errorText(e))))
  }, [itemId])
  useEffect(load, [load])

  const isOwner = !!item && user?.id === item.owner_id
  useEffect(() => { if (isOwner) api.matchingRequests(itemId).then(setMatches).catch(() => {}) }, [isOwner, itemId])

  if (notFound) return <div className="empty-state"><span className="emoji-xl">📦</span><p>This listing doesn't exist any more.</p><Link className="btn btn-primary" to="/">Browse items</Link></div>
  if (!item) return err ? <Banner tone="error">{err}</Banner> : <div className="skeleton" style={{ minHeight: 420 }} />

  const cat = CATEGORY_META[item.category]
  const rangeClashes = range ? blocksIn(range, blocks) : false
  const nights = range ? days(range[0], range[1]) : 0

  async function block() {
    if (!range) return
    setErr('')
    try { await api.addBlock(itemId, range[0], range[1]); setRange(null); load() } catch (e) { setErr(errorText(e)) }
  }
  async function unblock(b: Block) {
    try { await api.removeBlock(itemId, b.id); load() } catch (e) { setErr(errorText(e)) }
  }

  return (
    <div className="detail">
      <button className="btn btn-ghost btn-sm back" onClick={() => (history.length > 1 ? navigate(-1) : navigate('/'))}>
        <ArrowLeftIcon size={18} /> Back
      </button>

      <div className="detail-grid">
        <div className="detail-main">
          <div className="gallery">
            {item.photos.length
              ? <img src={item.photos[photo]} alt={item.title} />
              : <span className="gallery-empty">{cat?.emoji ?? '📦'}</span>}
          </div>
          {item.photos.length > 1 && (
            <div className="thumbs">{item.photos.map((p, i) => (
              <button key={p} className={i === photo ? 'on' : ''} onClick={() => setPhoto(i)} aria-label={`Photo ${i + 1}`}><img src={p} alt="" /></button>
            ))}</div>
          )}

          <section className="card-panel">
            <span className="chip-static">{cat?.emoji} {cat?.label ?? item.category}</span>
            <h1 className="detail-title">{item.title}</h1>
            <p className="muted">{item.area_name || item.owner_area}{item.distance_km !== null && ` · ≈${item.distance_km} km away`}</p>
            {item.description && <p className="detail-desc">{item.description}</p>}
          </section>

          <section className="card-panel">
            <h2 className="panel-title">{isOwner ? 'Availability: select days to block' : 'Availability'}</h2>
            <Calendar blocks={blocks} onSelect={(a, b) => setRange([a, b])} selected={range} />
            {isOwner && blocks.length > 0 && (
              <ul className="block-list">
                {blocks.map((b) => (
                  <li key={b.id}><span>🚫 {b.start_date}{b.end_date !== b.start_date && ` → ${b.end_date}`}</span>
                    {b.reason === 'owner' && <button className="link danger" onClick={() => unblock(b)}>Unblock</button>}</li>
                ))}
              </ul>
            )}
          </section>

          <section className="card-panel">
            <h2 className="panel-title">Pickup area</h2>
            <div className="mini-map">
              <MapContainer center={[item.location.lat, item.location.lng]} zoom={14} scrollWheelZoom={false} className="map-full">
                <TileLayer attribution={TILE_ATTRIBUTION} url={TILE_URL} />
                <Circle center={[item.location.lat, item.location.lng]} radius={isOwner ? 60 : 450}
                  pathOptions={{ color: '#047857', fillColor: '#10b981', fillOpacity: 0.18 }} />
              </MapContainer>
            </div>
            <p className="muted small">{isOwner ? 'Your exact location (only you can see this).' : 'Approximate area. The exact pickup spot is shared once a booking is confirmed.'}</p>
          </section>

          {isOwner && (
            <section className="card-panel">
              <h2 className="panel-title">People nearby who want something like this</h2>
              {matches.length ? <div className="stack">{matches.map((m) => <RequestCard key={m.id} req={m} />)}</div>
                : <p className="muted">No matching wanted posts right now.</p>}
            </section>
          )}
        </div>

        <aside className="detail-side">
          <section className="card-panel book-card">
            <div className="book-price">₹{fmt(item.price_per_day)}<small>/day</small></div>
            {item.deposit > 0 && <p className="muted small">+ ₹{fmt(item.deposit)} refundable deposit</p>}
            {isOwner ? (
              <>
                <Banner tone="info">This is your listing.</Banner>
                {range && <button className="btn btn-primary btn-block" onClick={block}>Block {range[0]}{range[0] !== range[1] && ` → ${range[1]}`}</button>}
              </>
            ) : (
              <>
                {range ? (
                  rangeClashes
                    ? <Banner tone="error">Not available on some of those days.</Banner>
                    : <div className="quote"><span>{nights} day{nights > 1 ? 's' : ''} × ₹{fmt(item.price_per_day)}</span><b>₹{fmt(nights * item.price_per_day)}</b></div>
                ) : <p className="muted small">Pick dates on the calendar to check availability.</p>}
                <button className="btn btn-primary btn-block" disabled title="Chat and booking are coming next">Request to book</button>
                <p className="muted small center-text">Chat & booking are coming next.</p>
              </>
            )}
            {err && <Banner tone="error">{err}</Banner>}
          </section>

          <section className="card-panel owner-card">
            <Avatar name={item.owner_name} src={item.owner_avatar} size={52} />
            <div>
              <b>{item.owner_name}</b>
              <span className="verified"><ShieldIcon size={14} /> KYC verified</span>
              <span className="muted small">{item.owner_area}{item.owner_since && ` · on Rentify since ${new Date(item.owner_since).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}`}</span>
            </div>
          </section>
        </aside>
      </div>
    </div>
  )
}

function blocksIn([a, b]: [string, string], blocks: Block[]) {
  for (let t = Date.parse(a); t <= Date.parse(b); t += 86_400_000) {
    if (isBlocked(new Date(t).toISOString().slice(0, 10), blocks)) return true
  }
  return false
}
