import { api } from './client'

export interface Team {
  id: number
  name: string
  category: string
  gender: 'masculino' | 'femenino'
  season: string
  is_active: boolean
  coaches: { id: number; name: string; email: string; role: string; is_active: boolean }[]
}

export interface TeamCreate {
  name: string
  category: string
  gender: 'masculino' | 'femenino'
  season: string
}

export const getTeams = () => api.get<Team[]>('/teams')
export const getTeam = (id: number) => api.get<Team>(`/teams/${id}`)
export const createTeam = (data: TeamCreate) => api.post<Team>('/teams', data)
export const updateTeam = (id: number, data: Partial<TeamCreate>) => api.put<Team>(`/teams/${id}`, data)
export const deleteTeam = (id: number) => api.delete<void>(`/teams/${id}`)
export const assignCoach = (teamId: number, userId: number) =>
  api.post<Team>(`/teams/${teamId}/coaches/${userId}`, {})
export const removeCoach = (teamId: number, userId: number) =>
  api.delete<Team>(`/teams/${teamId}/coaches/${userId}`)
