import { CATEGORIES, CATEGORY_META, type Item, type User, type WantedRequest } from '../api'
import { ItemCard, RequestCard } from '../cards'
import { Link } from 'react-router-dom'
import { SearchIcon, ShieldIcon } from '../components/icons'
import { Tilt } from '../components/Tilt'

export function Home({ user, items, wanted, q, onQ, category, onCategory, radius, onRadius, onPost, loading }: {
  user: User; items: Item[]; wanted: WantedRequest[]; q: string; onQ: (v: string) => void
  category: string; onCategory: (c: string) => void; radius: number; onRadius: (r: number) => void
  onPost: () => void; loading: boolean
}) {
  const first = user.name.split(' ')[0]
  const renter = user.mode === 'renter'
  return (
    <div className="home">
      <section className={`hero-card ${renter ? 'renter' : 'owner'}`}>
        <div className="hero-floaters" aria-hidden="true">
          {(renter ? ['📷', '⛺', '🎸', '🚲', '🎮'] : ['💰', '🏠', '🤝', '✨', '📦']).map((e, i) => (
            <span key={e} style={{ '--i': i } as React.CSSProperties}>{e}</span>
          ))}
        </div>
        <div className="hero-copy">
          <p className="hero-hi">Hi {first} 👋</p>
          <h1>{renter ? 'What do you need today?' : `${wanted.length} ${wanted.length === 1 ? 'person nearby needs' : 'people nearby need'} something`}</h1>
          <p>{renter ? 'Rent from verified neighbours, by the day.' : 'List what you own and start earning.'}</p>
        </div>
        <button className="btn btn-light hero-cta" onClick={onPost}>{renter ? 'Post a request' : 'List an item'}</button>
      </section>

      {user.verification_step !== 'verified' && (
        <Link to="/verify" className="verify-nudge">
          <ShieldIcon size={20} />
          <span>{user.verification_step === 'kyc_pending'
            ? <><b>ID check in progress.</b> Posting unlocks once it's approved.</>
            : <><b>Verify your ID</b> to post or rent. Browsing is open to everyone.</>}</span>
          <span aria-hidden="true">›</span>
        </Link>
      )}

      {renter && (
        <label className="search">
          <SearchIcon size={20} />
          <input value={q} onChange={(e) => onQ(e.target.value)} placeholder="Search cameras, tents, drills…" aria-label="Search" />
        </label>
      )}

      <div className="chip-row scroll" role="tablist" aria-label="Categories">
        <button className={`cat ${category === '' ? 'on' : ''}`} onClick={() => onCategory('')}><span>✨</span>All</button>
        {CATEGORIES.map((c) => (
          <button key={c} className={`cat ${category === c ? 'on' : ''}`} onClick={() => onCategory(c)}
            style={{ '--c1': CATEGORY_META[c].c1, '--c2': CATEGORY_META[c].c2 } as React.CSSProperties}>
            <span>{CATEGORY_META[c].emoji}</span>{CATEGORY_META[c].label}
          </button>
        ))}
      </div>

      <div className="section-head">
        <h2>{renter ? 'Available near you' : 'Wanted near you'}</h2>
        <select value={radius} onChange={(e) => onRadius(Number(e.target.value))} aria-label="Distance">
          {[2, 5, 10, 25].map((r) => <option key={r} value={r}>Within {r} km</option>)}
        </select>
      </div>

      {loading && <div className="grid">{[0, 1, 2].map((i) => <div key={i} className="skeleton" />)}</div>}

      {!loading && renter && (items.length
        ? <div className="grid">{items.map((i, n) => <Tilt key={i.id} className="stagger" style={{ '--i': n } as React.CSSProperties}><ItemCard item={i} /></Tilt>)}</div>
        : <div className="empty-state"><span className="emoji-xl">🔍</span><p>Nothing listed here yet.</p>
            <button className="btn btn-primary" onClick={onPost}>Ask lenders nearby</button></div>)}

      {!loading && !renter && (wanted.length
        ? <div className="stack">{wanted.map((w, n) => <div key={w.id} className="stagger" style={{ '--i': n } as React.CSSProperties}><RequestCard req={w} /></div>)}</div>
        : <div className="empty-state"><span className="emoji-xl">📭</span><p>No requests nearby right now.</p>
            <button className="btn btn-primary" onClick={onPost}>List an item anyway</button></div>)}
    </div>
  )
}
