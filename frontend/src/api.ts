export type GeoPoint = { lat: number; lng: number }

export type Item = {
  id: number; owner_id: number; title: string; description: string; category: string
  price_per_day: number; deposit: number; location: GeoPoint; area_name: string
  distance_km: number | null
}

export type WantedRequest = {
  id: number; requester_id: number; title: string; description: string; category: string
  max_price_per_day: number | null; location: GeoPoint; radius_km: number; area_name: string
  needed_from: string | null; needed_to: string | null; distance_km: number | null
}

async function http<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  })
  if (!res.ok) throw new Error(`${res.status}: ${await res.text()}`)
  return res.json()
}

const qs = (o: Record<string, string | number | undefined>) =>
  new URLSearchParams(Object.entries(o).filter(([, v]) => v !== undefined && v !== '')
    .map(([k, v]) => [k, String(v)])).toString()

export const api = {
  searchItems: (p: GeoPoint & { radius_km: number; category?: string; q?: string }) =>
    http<Item[]>(`/items?${qs(p)}`),
  searchRequests: (p: GeoPoint & { radius_km: number; category?: string }) =>
    http<WantedRequest[]>(`/requests?${qs(p)}`),
  createItem: (body: unknown) => http<Item>('/items', { method: 'POST', body: JSON.stringify(body) }),
  createRequest: (body: unknown) =>
    http<WantedRequest>('/requests', { method: 'POST', body: JSON.stringify(body) }),
  createUser: (body: { name: string; email: string }) =>
    http<{ id: number }>('/users', { method: 'POST', body: JSON.stringify(body) }),
}

export const CATEGORIES = ['electronics', 'camera', 'tools', 'furniture', 'vehicles', 'sports', 'party', 'other']
