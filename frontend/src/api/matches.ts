import { api } from './client'

export type ShotZone =
  | 'paint_left' | 'paint_center' | 'paint_right'
  | 'mid_left' | 'mid_center' | 'mid_right'
  | 'three_left' | 'three_center' | 'three_right'
  | 'corner_left' | 'corner_right'

export type ShotType = 'two_point' | 'three_point' | 'free_throw'

export type EventType =
  | 'rebound' | 'assist' | 'steal' | 'turnover' | 'block' | 'foul'

export interface Match {
  id: number
  team_id: number
  opponent: string
  date: string
  location: string | null
  score_us: number | null
  score_them: number | null
  notes: string | null
}

export interface ShotAttempt {
  id: number
  player_id: number
  shot_type: ShotType
  zone: ShotZone | null
  made: boolean
  quarter: number | null
}

export interface MatchEvent {
  id: number
  player_id: number
  event_type: EventType
  quarter: number | null
}

export interface PlayerStats {
  player_id: number
  player_name: string
  points: number
  fg_made: number
  fg_attempted: number
  three_made: number
  three_attempted: number
  ft_made: number
  ft_attempted: number
  rebounds: number
  assists: number
  steals: number
  turnovers: number
  blocks: number
  fouls: number
}

export interface MatchDetail extends Match {
  stats: PlayerStats[]
  shot_attempts: ShotAttempt[]
  events: MatchEvent[]
}

export const getMatches = (teamId: number) =>
  api.get<Match[]>(`/teams/${teamId}/matches`)

export const createMatch = (
  teamId: number,
  data: { opponent: string; date: string; location?: string; notes?: string }
) => api.post<Match>(`/teams/${teamId}/matches`, data)

export const getMatch = (teamId: number, matchId: number) =>
  api.get<MatchDetail>(`/teams/${teamId}/matches/${matchId}`)

export const updateMatch = (
  teamId: number,
  matchId: number,
  data: Partial<Pick<Match, 'opponent' | 'date' | 'location' | 'score_us' | 'score_them' | 'notes'>>
) => api.patch<Match>(`/teams/${teamId}/matches/${matchId}`, data)

export const deleteMatch = (teamId: number, matchId: number) =>
  api.delete<void>(`/teams/${teamId}/matches/${matchId}`)

export const recordShot = (
  teamId: number,
  matchId: number,
  data: { player_id: number; shot_type: ShotType; zone?: ShotZone; made: boolean; quarter?: number }
) => api.post<ShotAttempt>(`/teams/${teamId}/matches/${matchId}/shots`, data)

export const deleteShot = (teamId: number, matchId: number, shotId: number) =>
  api.delete<void>(`/teams/${teamId}/matches/${matchId}/shots/${shotId}`)

export const recordEvent = (
  teamId: number,
  matchId: number,
  data: { player_id: number; event_type: EventType; quarter?: number }
) => api.post<MatchEvent>(`/teams/${teamId}/matches/${matchId}/events`, data)

export const deleteEvent = (teamId: number, matchId: number, eventId: number) =>
  api.delete<void>(`/teams/${teamId}/matches/${matchId}/events/${eventId}`)
