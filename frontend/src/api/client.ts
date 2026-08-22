import { useAuthStore } from '../store/auth'

export const BASE_URL = import.meta.env.VITE_API_URL ?? '/api'

// Uploaded files (/uploads/*) are served by the backend at its root, not under
// BASE_URL's /api prefix, so a relative photo_url/image url needs the backend's
// origin prepended when frontend and backend are on different domains.
const API_ORIGIN = BASE_URL.replace(/\/api\/?$/, '')

export function mediaUrl(path: string | null): string | null {
  if (!path || /^https?:\/\//.test(path)) return path
  return `${API_ORIGIN}${path}`
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = useAuthStore.getState().token
  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  }
  const resp = await fetch(`${BASE_URL}${path}`, { ...options, headers })
  if (resp.status === 401) {
    useAuthStore.getState().logout()
    throw new Error('Sesión expirada')
  }
  if (!resp.ok) {
    const err = await resp.json().catch(() => ({}))
    throw new Error(err.detail ?? `Error ${resp.status}`)
  }
  if (resp.status === 204) return undefined as T
  return resp.json()
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body: unknown) =>
    request<T>(path, { method: 'POST', body: JSON.stringify(body) }),
  put: <T>(path: string, body: unknown) =>
    request<T>(path, { method: 'PUT', body: JSON.stringify(body) }),
  patch: <T>(path: string, body: unknown) =>
    request<T>(path, { method: 'PATCH', body: JSON.stringify(body) }),
  delete: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
}
