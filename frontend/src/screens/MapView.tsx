import { useEffect, useRef, useState } from 'react'
import { Circle, MapContainer, Marker, Popup, TileLayer, Tooltip, useMap, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { Link } from 'react-router-dom'
import { CATEGORY_META, type GeoPoint, type Item, type Mode, type WantedRequest } from '../api'
import { TILE_ATTRIBUTION, TILE_URL } from '../lib/map'


// "You are here" with radar ripples.
const youIcon = L.divIcon({
  className: 'you-wrap', iconSize: [18, 18], iconAnchor: [9, 9],
  html: '<span class="radar r1"></span><span class="radar r2"></span><span class="radar r3"></span><span class="you-pin"></span>',
})

// Price-tag pins that "pop" in one after another. Only numbers go into the HTML.
// Icons are cached: a new icon object on every render makes react-leaflet swap the pin's DOM,
// which closes any open hover card and replays the drop-in animation.
const iconCache = new Map<string, L.DivIcon>()

function priceIcon(price: number, i: number) {
  const key = `p:${Math.round(price)}:${i}`
  let icon = iconCache.get(key)
  if (!icon) {
    icon = L.divIcon({
      className: 'price-pin-wrap',
      html: `<div class="pin3d" style="animation-delay:${i * 70}ms"><div class="price-pin">₹${Math.round(price)}</div><span class="pin-shadow"></span></div>`,
      iconSize: [64, 30], iconAnchor: [32, 30],
    })
    iconCache.set(key, icon)
  }
  return icon
}
function wantIcon(i: number) {
  const key = `w:${i}`
  let icon = iconCache.get(key)
  if (!icon) {
    icon = L.divIcon({
      className: 'price-pin-wrap',
      html: `<div class="pin3d" style="animation-delay:${i * 70}ms"><div class="want-pin2"><span>?</span></div><span class="pin-shadow"></span></div>`,
      iconSize: [30, 30], iconAnchor: [15, 30],
    })
    iconCache.set(key, icon)
  }
  return icon
}

function Sync({ center, onPick }: { center: GeoPoint; onPick: (p: GeoPoint) => void }) {
  const map = useMap()
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      // Opening the map: swoop in from a wider view.
      first.current = false
      const el = map.getContainer()
      el.dataset.ready = '0'
      setTimeout(() => {
        map.invalidateSize()
        // Mark the map settled once the swoop ends (tests and the tour wait for this).
        map.once('moveend', () => { el.dataset.ready = '1' })
        map.flyTo([center.lat, center.lng], 13, { duration: 1.6 })
      }, 80)
    } else {
      map.flyTo([center.lat, center.lng], map.getZoom(), { duration: 0.8 })
    }
  }, [map, center])
  useMapEvents({ click: (e) => onPick({ lat: e.latlng.lat, lng: e.latlng.lng }) })
  return null
}

/**
 * Spotlight tour: after the pins land, pop each one's detail card in turn.
 * Any interaction with the map stops it (so it never fights the user); "Tour" restarts it.
 */
function Spotlight({ markers, active, onStop }: {
  markers: React.MutableRefObject<Map<number, L.Marker>>; active: boolean; onStop: () => void
}) {
  const map = useMap()
  const current = useRef<L.Marker | null>(null)
  // Timer + stopped flag live in refs so a stop takes effect immediately, not after React re-renders
  // (otherwise a pending step could still spotlight, then close, the pin the user just pointed at).
  const timer = useRef<number | undefined>(undefined)
  const stopped = useRef(!active)

  const clear = () => {
    current.current?.closeTooltip()
    current.current?.getElement()?.classList.remove('spot')
    current.current = null
  }

  // Stop on any real interaction. DOM listeners on the container (not Leaflet map events), because
  // Leaflet doesn't bubble marker hovers to the map: hovering a pin directly must stop the tour too.
  useEffect(() => {
    if (!active) return
    const el = map.getContainer()
    const stop = (e: Event) => {
      stopped.current = true
      window.clearTimeout(timer.current)
      // If the pointer is on the spotlighted pin, keep its card open: the user is looking at it.
      const pinEl = current.current?.getElement()
      if (pinEl && e.target instanceof Node && pinEl.contains(e.target)) {
        pinEl.classList.remove('spot')
        current.current = null
      } else {
        clear()
      }
      onStop()
    }
    const opts = { passive: true } as const
    el.addEventListener('pointermove', stop, opts)
    el.addEventListener('pointerdown', stop, opts)
    el.addEventListener('wheel', stop, opts)
    el.addEventListener('touchstart', stop, opts)
    return () => {
      el.removeEventListener('pointermove', stop)
      el.removeEventListener('pointerdown', stop)
      el.removeEventListener('wheel', stop)
      el.removeEventListener('touchstart', stop)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, map])

  useEffect(() => {
    stopped.current = !active
    if (!active) return
    let i = 0
    const step = () => {
      if (stopped.current) return
      const list = [...markers.current.values()].filter((m) => map.getBounds().contains(m.getLatLng()))
      if (list.length) {
        clear()
        const m = list[i % list.length]
        current.current = m
        m.getElement()?.classList.add('spot')
        m.openTooltip()
        i += 1
      }
      timer.current = window.setTimeout(step, 3200)
    }
    timer.current = window.setTimeout(step, 2200) // let the fly-in and pin drop finish first
    return () => { window.clearTimeout(timer.current) }
  }, [active, map, markers])
  return null
}

function ItemTip({ i }: { i: Item }) {
  return (
    <div className="tip">
      {i.photos[0] ? <img src={i.photos[0]} alt="" /> : <span className="tip-emoji">{CATEGORY_META[i.category]?.emoji ?? '📦'}</span>}
      <div className="tip-body">
        <b>{i.title}</b>
        <span className="tip-price">₹{i.price_per_day}/day</span>
        <span className="tip-meta">≈{i.distance_km} km · {i.area_name || CATEGORY_META[i.category]?.label} · by {i.owner_name}</span>
        {i.location_approximate && <span className="tip-meta">📍 Approximate location</span>}
      </div>
    </div>
  )
}

function WantTip({ w }: { w: WantedRequest }) {
  return (
    <div className="tip">
      <span className="tip-emoji">{CATEGORY_META[w.category]?.emoji ?? '📦'}</span>
      <div className="tip-body">
        <b>{w.title}</b>
        <span className="tip-price want">{w.max_price_per_day ? `Up to ₹${w.max_price_per_day}/day` : 'Open budget'}</span>
        <span className="tip-meta">≈{w.distance_km} km · by {w.requester_name}{w.needed_from ? ` · from ${w.needed_from}` : ''}</span>
      </div>
    </div>
  )
}

export function MapView({ mode, center, onCenter, items, wanted, radius, onRadius }: {
  mode: Mode; center: GeoPoint; onCenter: (p: GeoPoint) => void
  items: Item[]; wanted: WantedRequest[]; radius: number; onRadius: (r: number) => void
}) {
  const count = mode === 'renter' ? items.length : wanted.length
  const markers = useRef(new Map<number, L.Marker>())
  const reduced = (() => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches } catch { return false } })()
  const [touring, setTouring] = useState(!reduced)
  const keep = (id: number) => (m: L.Marker | null) => { if (m) markers.current.set(id, m); else markers.current.delete(id) }
  useEffect(() => { markers.current.clear() }, [mode])

  return (
    <div className="map-screen">
      <MapContainer center={[center.lat, center.lng]} zoom={10} className="map-full" zoomAnimation fadeAnimation markerZoomAnimation>
        <TileLayer attribution={TILE_ATTRIBUTION} url={TILE_URL} />
        <Sync center={center} onPick={onCenter} />
        <Spotlight markers={markers} active={touring} onStop={() => setTouring(false)} />
        <Circle center={[center.lat, center.lng]} radius={radius * 1000} interactive={false}
          pathOptions={{ className: 'radius-ring', color: mode === 'owner' ? '#0f766e' : '#7c3aed', weight: 2, dashArray: '10 12', fillOpacity: 0.05 }} />
        <Marker position={[center.lat, center.lng]} icon={youIcon} interactive={false} />
        {mode === 'renter' && items.map((i, n) => (
          <Marker key={`i${i.id}-${radius}`} ref={keep(i.id)} position={[i.location.lat, i.location.lng]} icon={priceIcon(i.price_per_day, n)}>
            <Tooltip direction="top" offset={[0, -30]} opacity={1} className="map-tip"><ItemTip i={i} /></Tooltip>
            <Popup className="map-pop"><ItemTip i={i} /><Link className="pop-link" to={`/items/${i.id}`}>View details →</Link></Popup>
          </Marker>
        ))}
        {mode === 'owner' && wanted.map((w, n) => (
          <Marker key={`w${w.id}-${radius}`} ref={keep(-w.id)} position={[w.location.lat, w.location.lng]} icon={wantIcon(n)}>
            <Tooltip direction="top" offset={[0, -30]} opacity={1} className="map-tip"><WantTip w={w} /></Tooltip>
            <Popup className="map-pop"><WantTip w={w} /><Link className="pop-link" to={`/requests/${w.id}`}>View request →</Link></Popup>
          </Marker>
        ))}
      </MapContainer>
      <div className="map-overlay">
        <div className="map-card">
          <b>{count} {mode === 'renter' ? (count === 1 ? 'item' : 'items') : (count === 1 ? 'request' : 'requests')}</b>
          <span className="muted small">within</span>
          <div className="chip-row">
            {[2, 5, 10, 25].map((r) => (
              <button key={r} className={`chip sm ${radius === r ? 'on' : ''}`} onClick={() => onRadius(r)}>{r} km</button>
            ))}
          </div>
        </div>
        <div className="map-hint-row">
          <p className="map-hint">{touring ? '✨ Touring nearby listings · touch the map to explore yourself' : 'Hover a pin for details · pins show approximate locations'}</p>
          {!touring && count > 0 && <button className="tour-btn" onClick={() => setTouring(true)}>▶ Tour</button>}
        </div>
      </div>
    </div>
  )
}
