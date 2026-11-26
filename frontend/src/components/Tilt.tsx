import { useRef, type CSSProperties, type ReactNode } from 'react'

const canTilt = () => {
  try {
    return window.matchMedia('(hover: hover) and (pointer: fine)').matches
      && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch { return false }
}

/** Leans its content toward the pointer in 3D, with a moving glare. Mouse only; off for reduced motion. */
export function Tilt({ children, className = '', style, max = 8 }: {
  children: ReactNode; className?: string; style?: CSSProperties; max?: number
}) {
  const ref = useRef<HTMLDivElement>(null)
  const frame = useRef(0)

  function move(e: React.PointerEvent) {
    if (!ref.current || !canTilt()) return
    const r = ref.current.getBoundingClientRect()
    const x = (e.clientX - r.left) / r.width - 0.5
    const y = (e.clientY - r.top) / r.height - 0.5
    cancelAnimationFrame(frame.current)
    frame.current = requestAnimationFrame(() => {
      const el = ref.current
      if (!el) return
      el.style.setProperty('--rx', `${(-y * max).toFixed(2)}deg`)
      el.style.setProperty('--ry', `${(x * max).toFixed(2)}deg`)
      el.style.setProperty('--gx', `${((x + 0.5) * 100).toFixed(0)}%`)
      el.style.setProperty('--gy', `${((y + 0.5) * 100).toFixed(0)}%`)
      el.classList.add('tilting')
    })
  }
  function leave() {
    cancelAnimationFrame(frame.current)
    const el = ref.current
    if (!el) return
    el.style.setProperty('--rx', '0deg'); el.style.setProperty('--ry', '0deg')
    el.classList.remove('tilting')
  }

  return (
    <div ref={ref} className={`tilt ${className}`} style={style} onPointerMove={move} onPointerLeave={leave}>
      {children}
      <span className="tilt-glare" aria-hidden="true" />
    </div>
  )
}
