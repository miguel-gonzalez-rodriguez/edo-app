import { api } from './client'

export interface Player {
  id: number
  name: string
  number: number
  position: string | null
  birthdate: string | null
  photo_url: string | null
  is_active: boolean
  team_id: number
}

export interface PlayerCreate {
  name: string
  number: number
  position?: string
  birthdate?: string
}

export const getPlayers = (teamId: number) => api.get<Player[]>(`/teams/${teamId}/players`)
export const createPlayer = (teamId: number, data: PlayerCreate) =>
  api.post<Player>(`/teams/${teamId}/players`, data)
export const updatePlayer = (teamId: number, playerId: number, data: Partial<PlayerCreate>) =>
  api.put<Player>(`/teams/${teamId}/players/${playerId}`, data)
export const deletePlayer = (teamId: number, playerId: number) =>
  api.delete<void>(`/teams/${teamId}/players/${playerId}`)
