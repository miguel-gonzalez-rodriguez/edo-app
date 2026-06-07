import { api } from './client'

export interface Club {
  id: number
  name: string
  logo_url: string | null
  active_season: string | null
}

export interface ClubUpdate {
  name?: string
  active_season?: string
}

export const getClub = () => api.get<Club>('/clubs/me')
export const updateClub = (data: ClubUpdate) => api.put<Club>('/clubs/me', data)
