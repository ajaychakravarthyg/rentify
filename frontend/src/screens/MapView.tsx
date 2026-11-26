import { useEffect } from 'react'
import { MapContainer, Marker, Popup, TileLayer, Tooltip, useMap, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { Link } from 'react-router-dom'
import { CATEGORY_META, type GeoPoint, type Item, type Mode, type WantedRequest } from '../api'
import { TILE_ATTRIBUTION, TILE_URL } from '../lib/map'


const youIcon = L.divIcon({ className: 'you-pin', iconSize: [18, 18] })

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
      html: `<div class="price-pin" style="animation-delay:${i * 70}ms">₹${Math.round(price)}</div>`,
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
      html: `<div class="want-pin2" style="animation-delay:${i * 70}ms"><span>?</span></div>`,
      iconSize: [30, 30], iconAnchor: [15, 30],
    })
    iconCache.set(key, icon)
  }
  return icon
}

function Sync({ center, onPick }: { center: GeoPoint; onPick: (p: GeoPoint) => void }) {
  const map = useMap()
  useEffect(() => { map.setView([center.lat, center.lng]) }, [map, center])
  useEffect(() => { setTimeout(() => map.invalidateSize(), 50) }, [map])
  useMapEvents({ click: (e) => onPick({ lat: e.latlng.lat, lng: e.latlng.lng }) })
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
  return (
    <div className="map-screen">
      <MapContainer center={[center.lat, center.lng]} zoom={13} className="map-full">
        <TileLayer attribution={TILE_ATTRIBUTION} url={TILE_URL} />
        <Sync center={center} onPick={onCenter} />
        <Marker position={[center.lat, center.lng]} icon={youIcon} />
        {mode === 'renter' && items.map((i, n) => (
          <Marker key={`i${i.id}-${radius}`} position={[i.location.lat, i.location.lng]} icon={priceIcon(i.price_per_day, n)}>
            <Tooltip direction="top" offset={[0, -30]} opacity={1} className="map-tip"><ItemTip i={i} /></Tooltip>
            <Popup className="map-pop"><ItemTip i={i} /><Link className="pop-link" to={`/items/${i.id}`}>View details →</Link></Popup>
          </Marker>
        ))}
        {mode === 'owner' && wanted.map((w, n) => (
          <Marker key={`w${w.id}-${radius}`} position={[w.location.lat, w.location.lng]} icon={wantIcon(n)}>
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
        <p className="map-hint">Hover a pin for details · pins show approximate locations</p>
      </div>
    </div>
  )
}
