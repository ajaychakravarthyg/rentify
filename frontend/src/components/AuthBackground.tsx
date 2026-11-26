/**
 * Decorative login background: a faint neighbourhood map with pins linked by moving
 * dashed routes (people nearby connecting), plus see-through outlines of rentable
 * things drifting upward. Pure SVG + CSS; hidden from screen readers; still under
 * prefers-reduced-motion.
 */
const S = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }

const THINGS: { d: React.ReactNode; x: number; size: number; dur: number; delay: number }[] = [
  { x: 6, size: 64, dur: 26, delay: -4, d: <><path d="M6 14h7l3-4h12l3 4h7v22H6z" /><circle cx="22" cy="25" r="7" /><circle cx="33" cy="18" r="1.2" /></> },
  { x: 22, size: 72, dur: 32, delay: -18, d: <><path d="M4 38 22 8l18 30z" /><path d="M22 8v30M16 38l6-10 6 10" /></> },
  { x: 38, size: 70, dur: 29, delay: -9, d: <><circle cx="11" cy="30" r="8" /><circle cx="35" cy="30" r="8" /><path d="M11 30l8-14h10l6 14M19 16l-3-5h-4M29 16l3-6h4M19 16l5 14" /></> },
  { x: 54, size: 60, dur: 24, delay: -14, d: <><path d="M6 18h22v10H6zM28 21h8v4h-8M12 28v10h6V28M36 23h4" /></> },
  { x: 68, size: 66, dur: 30, delay: -2, d: <><path d="M28 6l6 6-14 14-6-6zM14 20l-8 8 6 6 8-8M30 4l8 8" /><circle cx="10" cy="34" r="1" /></> },
  { x: 82, size: 58, dur: 27, delay: -21, d: <><rect x="10" y="4" width="20" height="34" rx="3" /><circle cx="20" cy="26" r="6" /><circle cx="20" cy="12" r="3" /></> },
  { x: 14, size: 56, dur: 34, delay: -27, d: <><path d="M6 30V14h30v16zM2 34h38l-3 4H5z" /></> },
  { x: 47, size: 62, dur: 36, delay: -30, d: <><path d="M8 24v10h28V24M6 24a4 4 0 0 1 8 0v4h16v-4a4 4 0 0 1 8 0M10 34v4M34 34v4M12 24v-8a4 4 0 0 1 4-4h12a4 4 0 0 1 4 4v8" /></> },
  { x: 76, size: 70, dur: 31, delay: -11, d: <><path d="M22 4v6M6 22a16 16 0 0 1 32 0zM22 22v12a4 4 0 0 1-8 0" /></> },
  { x: 92, size: 54, dur: 28, delay: -16, d: <><path d="M10 16h24a8 8 0 0 1 0 16c-3 0-5-2-6-4H16c-1 2-3 4-6 4a8 8 0 0 1 0-16zM12 22v6M9 25h6" /><circle cx="30" cy="23" r="1" /><circle cx="33" cy="27" r="1" /></> },
]

// Kept to the right half so they never sit on the headline or the phone mock-up.
const PINS = [[64, 16], [80, 42], [92, 22], [74, 80], [58, 60], [90, 70]] as const
const ROUTES = [[0, 1], [1, 2], [1, 4], [4, 3], [1, 5]] as const

export function AuthBackground() {
  return (
    <div className="auth-bg" aria-hidden="true">
      <svg className="auth-map" viewBox="0 0 100 100" preserveAspectRatio="none">
        <defs>
          <pattern id="streets" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(-12)">
            <path d="M0 6h12M6 0v12" stroke="currentColor" strokeWidth=".18" />
          </pattern>
        </defs>
        <rect width="100" height="100" fill="url(#streets)" />
        <path d="M-5 62 C 20 55, 40 75, 60 60 S 95 45, 110 52" stroke="currentColor" strokeWidth=".9" fill="none" opacity=".5" />
        <path d="M35 -5 C 38 25, 30 45, 44 70 S 52 95, 48 110" stroke="currentColor" strokeWidth=".7" fill="none" opacity=".45" />
        {ROUTES.map(([a, b], i) => (
          <line key={i} className="route" x1={PINS[a][0]} y1={PINS[a][1]} x2={PINS[b][0]} y2={PINS[b][1]}
            style={{ animationDelay: `${i * -1.3}s` }} />
        ))}
      </svg>
      {PINS.map(([x, y], i) => (
        <span key={i} className="bg-pin" style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${i * 0.7}s` }} />
      ))}
      {THINGS.map((t, i) => (
        <svg key={i} className="bg-thing" viewBox="0 0 44 44" width={t.size} height={t.size}
          style={{ left: `${t.x}%`, animationDuration: `${t.dur}s`, animationDelay: `${t.delay}s` }}>
          <g {...S}>{t.d}</g>
        </svg>
      ))}
    </div>
  )
}
