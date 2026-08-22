import { api, BASE_URL } from './client'

export interface Player {
  id: number
  name: string
  number: number
  position: string | null
  birthdate: string | null
  photo_url: string | null
  is_active: boolean
  team_id: number
  dni: string | null
  phone: string | null
  email: string | null
  address: string | null
  father_name: string | null
  father_phone: string | null
  father_email: string | null
  mother_name: string | null
  mother_phone: string | null
  mother_email: string | null
}

export interface PlayerCreate {
  name: string
  number: number
  position?: string
  birthdate?: string
  dni?: string
  phone?: string
  email?: string
  address?: string
  father_name?: string
  father_phone?: string
  father_email?: string
  mother_name?: string
  mother_phone?: string
  mother_email?: string
}

export const getPlayers = (teamId: number) => api.get<Player[]>(`/teams/${teamId}/players`)
export const createPlayer = (teamId: number, data: PlayerCreate) =>
  api.post<Player>(`/teams/${teamId}/players`, data)
export const updatePlayer = (teamId: number, playerId: number, data: Partial<PlayerCreate>) =>
  api.put<Player>(`/teams/${teamId}/players/${playerId}`, data)
export const deletePlayer = (teamId: number, playerId: number) =>
  api.delete<void>(`/teams/${teamId}/players/${playerId}`)

export async function uploadPhoto(teamId: number, playerId: number, file: File): Promise<Player> {
  const { useAuthStore } = await import('../store/auth')
  const token = useAuthStore.getState().token
  const form = new FormData()
  form.append('file', file)
  const resp = await fetch(`${BASE_URL}/teams/${teamId}/players/${playerId}/photo`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: form,
  })
  if (!resp.ok) throw new Error('Error al subir foto')
  return resp.json()
}

export interface PlayerMeasurement {
  id: number
  player_id: number
  date: string
  height_cm: number | null
  wingspan_cm: number | null
  weight_kg: number | null
  shoe_size: number | null
  created_by_id: number | null
}

export interface PlayerMeasurementInput {
  date?: string
  height_cm?: number
  wingspan_cm?: number
  weight_kg?: number
  shoe_size?: number
}

export const getMeasurements = (teamId: number, playerId: number) =>
  api.get<PlayerMeasurement[]>(`/teams/${teamId}/players/${playerId}/measurements`)
export const createMeasurement = (teamId: number, playerId: number, data: PlayerMeasurementInput) =>
  api.post<PlayerMeasurement>(`/teams/${teamId}/players/${playerId}/measurements`, data)
export const updateMeasurement = (
  teamId: number, playerId: number, measurementId: number, data: PlayerMeasurementInput
) => api.put<PlayerMeasurement>(`/teams/${teamId}/players/${playerId}/measurements/${measurementId}`, data)
export const deleteMeasurement = (teamId: number, playerId: number, measurementId: number) =>
  api.delete<void>(`/teams/${teamId}/players/${playerId}/measurements/${measurementId}`)

export interface PlayerEvaluation {
  id: number
  player_id: number
  date: string
  score: number
  notes: string | null
  created_by_id: number | null
}

export interface PlayerEvaluationInput {
  date?: string
  score: number
  notes?: string
}

export const getEvaluations = (teamId: number, playerId: number) =>
  api.get<PlayerEvaluation[]>(`/teams/${teamId}/players/${playerId}/evaluations`)
export const createEvaluation = (teamId: number, playerId: number, data: PlayerEvaluationInput) =>
  api.post<PlayerEvaluation>(`/teams/${teamId}/players/${playerId}/evaluations`, data)
export const updateEvaluation = (
  teamId: number, playerId: number, evaluationId: number, data: Partial<PlayerEvaluationInput>
) => api.put<PlayerEvaluation>(`/teams/${teamId}/players/${playerId}/evaluations/${evaluationId}`, data)
export const deleteEvaluation = (teamId: number, playerId: number, evaluationId: number) =>
  api.delete<void>(`/teams/${teamId}/players/${playerId}/evaluations/${evaluationId}`)

export interface PlayerSearchResult {
  id: number
  name: string
  number: number
  team_id: number
  team_name: string
}

export interface AttendanceSummary {
  attended: number
  total: number
}

export const searchPlayers = (q: string) =>
  api.get<PlayerSearchResult[]>(`/players/search?q=${encodeURIComponent(q)}`)

export const getAttendanceSummary = (playerId: number) =>
  api.get<AttendanceSummary>(`/players/${playerId}/attendance-summary`)

export interface PlayerTeamHistoryEntry {
  id: number
  team_id: number | null
  team_name: string | null
  start_date: string | null
  end_date: string | null
}

export const getTeamHistory = (playerId: number) =>
  api.get<PlayerTeamHistoryEntry[]>(`/players/${playerId}/team-history`)

export const transferPlayer = (playerId: number, teamId: number, date?: string) =>
  api.post<Player>(`/players/${playerId}/transfer`, { team_id: teamId, ...(date && { date }) })

export const getAllPlayers = () => api.get<PlayerSearchResult[]>('/players/all')

export interface PlayerCreateWithTeam extends PlayerCreate {
  team_id: number
}

export const createPlayerAny = (data: PlayerCreateWithTeam) =>
  api.post<Player>('/players', data)
