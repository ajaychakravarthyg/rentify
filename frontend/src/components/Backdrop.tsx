/** Soft, slowly drifting colour blobs plus a few floating items behind every screen. Decorative only. */
const FLOATERS = ['📷', '⛺', '🎸', '🚲', '🎉', '🔧', '🛋️', '🎮']

export function Backdrop() {
  return (
    <div className="backdrop" aria-hidden="true">
      <span className="blob b1" /><span className="blob b2" /><span className="blob b3" /><span className="blob b4" />
      {FLOATERS.map((e, i) => (
        <span key={i} className="floater" style={{ '--i': i } as React.CSSProperties}>{e}</span>
      ))}
    </div>
  )
}

/** A one-off confetti burst (e.g. when verification succeeds). */
export function Confetti({ pieces = 28 }: { pieces?: number }) {
  return (
    <div className="burst" aria-hidden="true">
      {Array.from({ length: pieces }, (_, i) => (
        <span key={i} style={{ '--i': i, '--n': pieces } as React.CSSProperties} />
      ))}
    </div>
  )
}
