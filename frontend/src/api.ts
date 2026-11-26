export type GeoPoint = { lat: number; lng: number }
export type Mode = 'renter' | 'owner'
export type KycStatus = 'none' | 'pending' | 'verified' | 'rejected'
export type OnboardingStep = 'mode' | 'done'
export type VerificationStep = 'profile' | 'kyc' | 'kyc_pending' | 'verified'

export type User = {
  id: number; name: string; email: string; phone: string | null; phone_verified: boolean; city: string; area: string; bio: string
  avatar: string | null; profile_completed: boolean; kyc_status: KycStatus; kyc_rejection_reason: string | null
  mode: Mode | null; is_admin: boolean; onboarding_step: OnboardingStep
  verification_step: VerificationStep; home_lat: number | null; home_lng: number | null
}

export type DocType = 'aadhaar' | 'pan' | 'driving_licence' | 'passport'

export type AdminKyc = {
  id: number; user_id: number; user_name: string; user_email: string; doc_type: DocType; doc_last4: string
  name_on_doc: string; dob: string; status: KycStatus; rejection_reason: string | null; submitted_at: string
}

export type ProfileInput = { name: string; phone?: string; city: string; area: string; bio: string }

export type Item = {
  id: number; owner_id: number; owner_name: string; title: string; description: string
  category: string; price_per_day: number; deposit: number; location: GeoPoint
  area_name: string; photos: string[]; location_approximate: boolean; distance_km: number | null
  owner_avatar: string | null; owner_area: string; owner_since: string | null
}

export type Block = { id: number; start_date: string; end_date: string; reason: string }

export type WantedRequest = {
  id: number; requester_id: number; requester_name: string; title: string; description: string
  category: string; max_price_per_day: number | null; location: GeoPoint; radius_km: number
  area_name: string; needed_from: string | null; needed_to: string | null; location_approximate: boolean
  distance_km: number | null
}

// The session lives in an httpOnly cookie set by the API: JavaScript never sees the token.
// This flag only remembers whether we believe we're logged in, to report expiry once.
let sessionActive = false
export function markSession(active: boolean) { sessionActive = active }

export class ApiError extends Error {
  /** Machine-readable reason from the API, e.g. 'verification_required'. */
  constructor(public status: number, message: string, public code?: string) { super(message) }
}

export const needsVerification = (e: unknown) => e instanceof ApiError && e.code === 'verification_required'


async function http<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  if (!(init.body instanceof FormData)) headers.set('Content-Type', 'application/json')
  // CSRF guard: the API rejects cookie-authenticated writes without this header,
  // and other websites can't add custom headers to requests to our origin.
  headers.set('X-Rentify-CSRF', '1')

  const res = await fetch(`/api${path}`, { ...init, headers, credentials: 'same-origin' })
  if (res.status === 401 && sessionActive) {
    // Session expired or revoked elsewhere: return to the login screen.
    sessionActive = false
    window.dispatchEvent(new Event('rentify:logged-out'))
  }
  if (!res.ok) {
    let msg = res.statusText
    let code: string | undefined
    try {
      const body = await res.json()
      const d = body.detail
      if (typeof d === 'string') msg = d
      else if (Array.isArray(d)) msg = d.map((x: { msg: string }) => x.msg).join(', ')
      else if (d && typeof d === 'object') { msg = d.message ?? msg; code = d.code }
    } catch { /* non-JSON error */ }
    throw new ApiError(res.status, msg, code)
  }
  return res.status === 204 ? (undefined as T) : res.json()
}

const qs = (o: Record<string, string | number | undefined>) =>
  new URLSearchParams(Object.entries(o).filter(([, v]) => v !== undefined && v !== '')
    .map(([k, v]) => [k, String(v)])).toString()

type TokenOut = { access_token: string; user: User }
const post = (body: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(body) })

export const api = {
  register: (b: { name: string; email: string; password: string }) => http<TokenOut>('/auth/register', post(b)),
  login: (b: { email: string; password: string }) => http<TokenOut>('/auth/login', post(b)),
  otpRequest: (phone: string) => http<{ sent: boolean; resend_in: number; dev_code: string | null }>('/auth/otp/request', post({ phone })),
  otpVerify: (phone: string, code: string) =>
    http<{ is_new: boolean; access_token: string | null; user: User | null; signup_token: string | null }>('/auth/otp/verify', post({ phone, code })),
  otpSignup: (b: { signup_token: string; name: string; email: string }) => http<TokenOut>('/auth/otp/signup', post(b)),
  me: () => http<User>('/auth/me'),
  logout: () => http<void>('/auth/logout', { method: 'POST' }),

  updateProfile: (b: ProfileInput) => http<User>('/me/profile', { method: 'PUT', body: JSON.stringify(b) }),
  uploadAvatar: (file: File) => {
    const fd = new FormData(); fd.append('file', file)
    return http<User>('/me/avatar', { method: 'POST', body: fd })
  },
  submitKyc: (fd: FormData) => http<User>('/me/kyc', { method: 'POST', body: fd }),
  setLocation: (b: { city: string; area?: string; lat?: number; lng?: number }) =>
    http<User>('/me/location', { method: 'PUT', body: JSON.stringify(b) }),
  setMode: (mode: Mode) => http<User>('/me/mode', { method: 'PUT', body: JSON.stringify({ mode }) }),

  adminKyc: (status: 'pending' | 'verified' | 'rejected' = 'pending') => http<AdminKyc[]>(`/admin/kyc?status=${status}`),
  adminApprove: (id: number) => http<AdminKyc>(`/admin/kyc/${id}/approve`, { method: 'POST' }),
  adminReject: (id: number, reason: string) => http<AdminKyc>(`/admin/kyc/${id}/reject`, post({ reason })),
  /** Private KYC image URL: the session cookie authorises it, so a plain <img> works. */
  adminKycImageUrl: (id: number, which: 'doc_front' | 'selfie') => `/api/admin/kyc/${id}/file/${which}`,

  getItem: (id: number) => http<Item>(`/items/${id}`),
  getRequest: (id: number) => http<WantedRequest>(`/requests/${id}`),
  itemBlocks: (id: number) => http<Block[]>(`/items/${id}/blocks`),
  addBlock: (id: number, start_date: string, end_date: string) => http<Block>(`/items/${id}/blocks`, post({ start_date, end_date })),
  removeBlock: (id: number, blockId: number) => http<void>(`/items/${id}/blocks/${blockId}`, { method: 'DELETE' }),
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

export const CATEGORIES = ['electronics', 'camera', 'tools', 'furniture', 'vehicles', 'sports', 'party', 'other']

export const CATEGORY_META: Record<string, { label: string; emoji: string; c1: string; c2: string }> = {
  electronics: { label: 'Electronics', emoji: '💻', c1: '#0ea5e9', c2: '#7c3aed' },
  camera: { label: 'Cameras', emoji: '📷', c1: '#7c3aed', c2: '#db2777' },
  tools: { label: 'Tools', emoji: '🔧', c1: '#f59e0b', c2: '#ef4444' },
  furniture: { label: 'Furniture', emoji: '🛋️', c1: '#14b8a6', c2: '#0ea5e9' },
  vehicles: { label: 'Vehicles', emoji: '🚲', c1: '#22c55e', c2: '#14b8a6' },
  sports: { label: 'Sports & outdoor', emoji: '⛺', c1: '#10b981', c2: '#facc15' },
  party: { label: 'Party', emoji: '🎉', c1: '#ec4899', c2: '#f59e0b' },
  other: { label: 'Other', emoji: '📦', c1: '#a855f7', c2: '#0ea5e9' },
}

export function errorText(e: unknown) {
  return e instanceof Error ? e.message : String(e)
}
