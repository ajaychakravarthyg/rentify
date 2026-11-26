import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { NavLink, useLocation } from 'react-router-dom'

type Item = { to: string; label: string; icon: ReactNode; end?: boolean }

/** Centred pill menu with a gradient highlight that slides to the current page. */
export function TopNav({ items }: { items: Item[] }) {
  const location = useLocation()
  const wrap = useRef<HTMLElement>(null)
  const [pill, setPill] = useState<{ left: number; width: number } | null>(null)

  useLayoutEffect(() => {
    const measure = () => {
      const active = wrap.current?.querySelector<HTMLElement>('a.on')
      if (!active || !wrap.current) { setPill(null); return }
      setPill({ left: active.offsetLeft, width: active.offsetWidth })
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [location.pathname, items])

  return (
    <nav className="topnav" ref={wrap} aria-label="Main">
      {pill && <span className="topnav-pill" style={{ transform: `translateX(${pill.left}px)`, width: pill.width }} aria-hidden="true" />}
      {items.map((n) => (
        <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => (isActive ? 'on' : '')}>
          {n.icon}<span>{n.label}</span>
        </NavLink>
      ))}
    </nav>
  )
}
