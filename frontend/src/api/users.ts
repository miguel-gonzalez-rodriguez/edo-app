import { api } from './client'

export interface User {
  id: number
  email: string
  name: string
  role: 'admin' | 'coach'
  is_active: boolean
}

export interface UserCreate {
  email: string
  password: string
  name: string
  role: 'admin' | 'coach'
}

export interface UserUpdate {
  name?: string
  email?: string
  is_active?: boolean
}

export const getUsers = () => api.get<User[]>('/auth/users')
export const createUser = (data: UserCreate) => api.post<User>('/auth/users', data)
export const updateUser = (id: number, data: UserUpdate) => api.put<User>(`/auth/users/${id}`, data)
