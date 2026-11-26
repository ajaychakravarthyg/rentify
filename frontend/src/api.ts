export type GeoPoint = { lat: number; lng: number }
export type Mode = 'renter' | 'owner'
export type KycStatus = 'none' | 'pending' | 'verified' | 'rejected'
export type OnboardingStep = 'profile' | 'kyc' | 'kyc_pending' | 'mode' | 'done'

export type User = {
  id: number; name: string; email: string; phone: string | null; phone_verified: boolean; city: string; area: string; bio: string
  avatar: string | null; profile_completed: boolean; kyc_status: KycStatus; kyc_rejection_reason: string | null
  mode: Mode | null; is_admin: boolean; onboarding_step: OnboardingStep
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
}

export type WantedRequest = {
  id: number; requester_id: number; requester_name: string; title: string; description: string
  category: string; max_price_per_day: number | null; location: GeoPoint; radius_km: number
  area_name: string; needed_from: string | null; needed_to: string | null; location_approximate: boolean
  distance_km: number | null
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
  if (res.status === 401 && memoryToken) {
    // Session expired or revoked: drop it and let the app return to the login screen.
    setToken(null)
    window.dispatchEvent(new Event('rentify:logged-out'))
  }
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
  otpRequest: (phone: string) => http<{ sent: boolean; resend_in: number; dev_code: string | null }>('/auth/otp/request', post({ phone })),
  otpVerify: (phone: string, code: string) =>
    http<{ is_new: boolean; access_token: string | null; user: User | null; signup_token: string | null }>('/auth/otp/verify', post({ phone, code })),
  otpSignup: (b: { signup_token: string; name: string; email: string }) => http<TokenOut>('/auth/otp/signup', post(b)),
  me: () => http<User>('/auth/me'),

  updateProfile: (b: ProfileInput) => http<User>('/me/profile', { method: 'PUT', body: JSON.stringify(b) }),
  uploadAvatar: (file: File) => {
    const fd = new FormData(); fd.append('file', file)
    return http<User>('/me/avatar', { method: 'POST', body: fd })
  },
  submitKyc: (fd: FormData) => http<User>('/me/kyc', { method: 'POST', body: fd }),
  setMode: (mode: Mode) => http<User>('/me/mode', { method: 'PUT', body: JSON.stringify({ mode }) }),

  adminKyc: (status: 'pending' | 'verified' | 'rejected' = 'pending') => http<AdminKyc[]>(`/admin/kyc?status=${status}`),
  adminApprove: (id: number) => http<AdminKyc>(`/admin/kyc/${id}/approve`, { method: 'POST' }),
  adminReject: (id: number, reason: string) => http<AdminKyc>(`/admin/kyc/${id}/reject`, post({ reason })),
  /** Private KYC images need the auth header, so fetch them as blobs. */
  adminKycImage: async (id: number, which: 'doc_front' | 'selfie') => {
    const res = await fetch(`/api/admin/kyc/${id}/file/${which}`, {
      headers: memoryToken ? { Authorization: `Bearer ${memoryToken}` } : {},
    })
    if (!res.ok) throw new ApiError(res.status, res.statusText)
    return URL.createObjectURL(await res.blob())
  },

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

export const CATEGORY_META: Record<string, { label: string; emoji: string }> = {
  electronics: { label: 'Electronics', emoji: '💻' },
  camera: { label: 'Cameras', emoji: '📷' },
  tools: { label: 'Tools', emoji: '🔧' },
  furniture: { label: 'Furniture', emoji: '🛋️' },
  vehicles: { label: 'Vehicles', emoji: '🚲' },
  sports: { label: 'Sports & outdoor', emoji: '⛺' },
  party: { label: 'Party', emoji: '🎉' },
  other: { label: 'Other', emoji: '📦' },
}

export function errorText(e: unknown) {
  return e instanceof Error ? e.message : String(e)
}
