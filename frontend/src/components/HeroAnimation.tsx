import { useEffect, useState } from 'react'

/** Looping illustration of the core story: find nearby → ask the owner → book → done. */
const SCENES = ['Find it nearby', 'Ask the owner', 'Book it', 'Done!'] as const
const SCENE_MS = 3200

function useReducedMotion() {
  const [reduced] = useState(() => {
    try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches } catch { return false }
  })
  return reduced
}

export function HeroAnimation() {
  const reduced = useReducedMotion()
  const [scene, setScene] = useState(0)

  useEffect(() => {
    if (reduced) return
    const t = setInterval(() => setScene((s) => (s + 1) % SCENES.length), SCENE_MS)
    return () => clearInterval(t)
  }, [reduced])

  return (
    <div className="hero-anim" aria-hidden="true">
      <div className="phone">
        <div className="phone-notch" />
        <div className="phone-screen" key={scene}>
          {scene === 0 && (
            <div className="scene">
              <div className="scene-search">🔍 DSLR camera · Koramangala</div>
              {[
                ['📷', 'Canon DSLR', '₹600/day', '1.2 km', 'linear-gradient(135deg,#7c3aed,#db2777)'],
                ['⛺', 'Camping tent', '₹250/day', '1.8 km', 'linear-gradient(135deg,#10b981,#0ea5e9)'],
                ['🔊', 'Party speaker', '₹400/day', '2.4 km', 'linear-gradient(135deg,#f59e0b,#fb7185)'],
              ].map(([e, t, p, d, c], i) => (
                <div className="mini-card pop" style={{ animationDelay: `${150 + i * 220}ms` }} key={t}>
                  <span className="mini-thumb" style={{ background: c }}>{e}</span>
                  <span className="mini-text"><b>{t}</b><small>{p} · {d}</small></span>
                </div>
              ))}
            </div>
          )}
          {scene === 1 && (
            <div className="scene chat">
              <div className="chat-head"><span className="mini-thumb" style={{ background: 'linear-gradient(135deg,#f59e0b,#db2777)' }}>P</span><b>Priya</b><small>Lender · verified ✓</small></div>
              <div className="bubble me pop" style={{ animationDelay: '150ms' }}>Hi! Is the DSLR free this Sat–Sun?</div>
              <div className="bubble them typing pop" style={{ animationDelay: '900ms' }}><i /><i /><i /></div>
              <div className="bubble them pop" style={{ animationDelay: '1700ms' }}>Yes 🙂 ₹600/day. Pickup in Indiranagar.</div>
            </div>
          )}
          {scene === 2 && (
            <div className="scene book">
              <div className="book-item pop"><span className="mini-thumb big" style={{ background: 'linear-gradient(135deg,#7c3aed,#db2777)' }}>📷</span><b>Canon DSLR</b></div>
              <div className="book-row pop" style={{ animationDelay: '200ms' }}><span>Dates</span><b>Sat 6 – Sun 7 Dec</b></div>
              <div className="book-row pop" style={{ animationDelay: '350ms' }}><span>2 days × ₹600</span><b>₹1,200</b></div>
              <div className="book-row pop" style={{ animationDelay: '500ms' }}><span>Refundable deposit</span><b>₹5,000</b></div>
              <div className="book-btn pop" style={{ animationDelay: '800ms' }}>Book now</div>
              <span className="tap" />
            </div>
          )}
          {scene === 3 && (
            <div className="scene done">
              <div className="check pop">✓</div>
              <b className="pop" style={{ animationDelay: '250ms' }}>Booked!</b>
              <small className="pop" style={{ animationDelay: '400ms' }}>Pickup Sat, 10 AM with Priya</small>
              {Array.from({ length: 12 }, (_, i) => (
                <span key={i} className="confetti" style={{ '--i': i } as React.CSSProperties} />
              ))}
            </div>
          )}
        </div>
      </div>
      <ol className="scene-steps">
        {SCENES.map((s, i) => (
          <li key={s} className={i === scene ? 'on' : ''}>{s}</li>
        ))}
      </ol>
    </div>
  )
}
