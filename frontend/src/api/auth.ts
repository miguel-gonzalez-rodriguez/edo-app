import { api, BASE_URL } from './client'

interface LoginResponse {
  access_token: string
  token_type: string
}

interface UserMe {
  id: number
  email: string
  name: string
  role: 'admin' | 'coach'
}

export async function login(email: string, password: string): Promise<LoginResponse> {
  const form = new URLSearchParams({ username: email, password })
  const resp = await fetch(`${BASE_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form.toString(),
  })
  if (!resp.ok) throw new Error('Credenciales incorrectas')
  return resp.json()
}

export const getMe = (): Promise<UserMe> => api.get('/auth/me')
