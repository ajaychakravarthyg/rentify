export type GeoPoint = { lat: number; lng: number }
export type User = { id: number; name: string; email: string }

export type Item = {
  id: number; owner_id: number; owner_name: string; title: string; description: string
  category: string; price_per_day: number; deposit: number; location: GeoPoint
  area_name: string; photos: string[]; distance_km: number | null
}

export type WantedRequest = {
  id: number; requester_id: number; requester_name: string; title: string; description: string
  category: string; max_price_per_day: number | null; location: GeoPoint; radius_km: number
  area_name: string; needed_from: string | null; needed_to: string | null; distance_km: number | null
}

const TOKEN_KEY = 'rentify_token'

function readToken(): string | null {
  try { return localStorage.getItem(TOKEN_KEY) } catch { return null }
}

export function setToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token)
    else localStorage.removeItem(TOKEN_KEY)
  } catch { /* storage unavailable: stay logged in for this tab only */ }
  memoryToken = token
}

let memoryToken = readToken()

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message) }
}

async function http<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  if (!(init.body instanceof FormData)) headers.set('Content-Type', 'application/json')
  if (memoryToken) headers.set('Authorization', `Bearer ${memoryToken}`)

  const res = await fetch(`/api${path}`, { ...init, headers })
  if (!res.ok) {
    let msg = res.statusText
    try {
      const body = await res.json()
      msg = typeof body.detail === 'string' ? body.detail
        : Array.isArray(body.detail) ? body.detail.map((d: { msg: string }) => d.msg).join(', ')
        : msg
    } catch { /* non-JSON error */ }
    throw new ApiError(res.status, msg)
  }
  return res.status === 204 ? (undefined as T) : res.json()
}

const qs = (o: Record<string, string | number | undefined>) =>
  new URLSearchParams(Object.entries(o).filter(([, v]) => v !== undefined && v !== '')
    .map(([k, v]) => [k, String(v)])).toString()

type TokenOut = { access_token: string; user: User }
const post = (body: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(body) })

export const api = {
  hasToken: () => !!memoryToken,
  register: (b: { name: string; email: string; password: string }) => http<TokenOut>('/auth/register', post(b)),
  login: (b: { email: string; password: string }) => http<TokenOut>('/auth/login', post(b)),
  me: () => http<User>('/auth/me'),

  searchItems: (p: GeoPoint & { radius_km: number; category?: string; q?: string }) =>
    http<Item[]>(`/items?${qs(p)}`),
  searchRequests: (p: GeoPoint & { radius_km: number; category?: string }) =>
    http<WantedRequest[]>(`/requests?${qs(p)}`),
  createItem: (b: unknown) => http<Item>('/items', post(b)),
  deleteItem: (id: number) => http<void>(`/items/${id}`, { method: 'DELETE' }),
  uploadPhoto: (itemId: number, file: File) => {
    const fd = new FormData()
    fd.append('file', file)
    return http<Item>(`/items/${itemId}/photos`, { method: 'POST', body: fd })
  },
  createRequest: (b: unknown) => http<WantedRequest>('/requests', post(b)),
  deleteRequest: (id: number) => http<void>(`/requests/${id}`, { method: 'DELETE' }),

  myItems: () => http<Item[]>('/me/items'),
  myRequests: () => http<WantedRequest[]>('/me/requests'),
  matchingItems: (requestId: number) => http<Item[]>(`/requests/${requestId}/matching-items`),
  matchingRequests: (itemId: number) => http<WantedRequest[]>(`/items/${itemId}/matching-requests`),
}

export type Mode = 'renter' | 'owner'
const MODE_KEY = 'rentify_mode'

export function loadMode(): Mode {
  try { return localStorage.getItem(MODE_KEY) === 'owner' ? 'owner' : 'renter' } catch { return 'renter' }
}

export function saveMode(m: Mode) {
  try { localStorage.setItem(MODE_KEY, m) } catch { /* not persisted; fine */ }
}

export const CATEGORIES = ['electronics', 'camera', 'tools', 'furniture', 'vehicles', 'sports', 'party', 'other']
