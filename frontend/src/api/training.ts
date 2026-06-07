import { api } from './client'
import type { Exercise } from './exercises'

export interface SessionExercise {
  id: number
  exercise_id: number
  order: number
  notes: string | null
  exercise: Exercise
}

export interface TrainingSession {
  id: number
  team_id: number
  date: string
  duration_min: number | null
  objectives: string | null
  exercises: SessionExercise[]
}

export interface AttendanceRecord {
  id: number
  player_id: number
  present: boolean
  notes: string | null
}

export const getSessions = (teamId: number) =>
  api.get<TrainingSession[]>(`/teams/${teamId}/sessions`)

export const createSession = (
  teamId: number,
  data: { date: string; duration_min?: number; objectives?: string }
) => api.post<TrainingSession>(`/teams/${teamId}/sessions`, data)

export const getSession = (teamId: number, sessionId: number) =>
  api.get<TrainingSession>(`/teams/${teamId}/sessions/${sessionId}`)

export const updateSession = (
  teamId: number,
  sessionId: number,
  data: { date?: string; duration_min?: number; objectives?: string }
) => api.put<TrainingSession>(`/teams/${teamId}/sessions/${sessionId}`, data)

export const deleteSession = (teamId: number, sessionId: number) =>
  api.delete<void>(`/teams/${teamId}/sessions/${sessionId}`)

export const addExerciseToSession = (
  teamId: number,
  sessionId: number,
  exerciseId: number
) =>
  api.post<TrainingSession>(`/teams/${teamId}/sessions/${sessionId}/exercises`, {
    exercise_id: exerciseId,
  })

export const removeExerciseFromSession = (
  teamId: number,
  sessionId: number,
  seId: number
) => api.delete<TrainingSession>(`/teams/${teamId}/sessions/${sessionId}/exercises/${seId}`)

export const reorderExercises = (teamId: number, sessionId: number, order: number[]) =>
  api.patch<TrainingSession>(`/teams/${teamId}/sessions/${sessionId}/exercises/reorder`, { order })

export const getAttendance = (teamId: number, sessionId: number) =>
  api.get<AttendanceRecord[]>(`/teams/${teamId}/sessions/${sessionId}/attendance`)

export const saveAttendance = (
  teamId: number,
  sessionId: number,
  records: Array<{ player_id: number; present: boolean; notes?: string }>
) =>
  api.put<AttendanceRecord[]>(`/teams/${teamId}/sessions/${sessionId}/attendance`, {
    records,
  })
