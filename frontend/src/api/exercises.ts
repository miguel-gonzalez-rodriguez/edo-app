import { api } from './client'
import type { Concept } from './concepts'

export type ExerciseCategory =
  | 'tecnica'
  | 'tactica_individual'
  | 'tactica_colectiva'
  | 'juego_colectivo'

export const CATEGORY_LABELS: Record<ExerciseCategory, string> = {
  tecnica: 'Técnica',
  tactica_individual: 'Táctica individual',
  tactica_colectiva: 'Táctica colectiva',
  juego_colectivo: 'Juego colectivo',
}

export interface ExerciseImage {
  id: number
  url: string
}

export interface Exercise {
  id: number
  name: string
  description: string | null
  duration_min: number | null
  category: ExerciseCategory
  owner_id: number | null
  concepts: Concept[]
  images: ExerciseImage[]
}

export interface ExerciseCreate {
  name: string
  category: ExerciseCategory
  description?: string
  duration_min?: number
  concept_ids?: number[]
  is_shared?: boolean
}

export const getExercises = (params?: { category?: ExerciseCategory; concept_id?: number }) => {
  const qs = new URLSearchParams()
  if (params?.category) qs.set('category', params.category)
  if (params?.concept_id) qs.set('concept_id', String(params.concept_id))
  const query = qs.toString()
  return api.get<Exercise[]>(`/exercises${query ? `?${query}` : ''}`)
}

export const getExercise = (id: number) => api.get<Exercise>(`/exercises/${id}`)
export const createExercise = (data: ExerciseCreate) => api.post<Exercise>('/exercises', data)
export const updateExercise = (id: number, data: Partial<ExerciseCreate>) =>
  api.put<Exercise>(`/exercises/${id}`, data)
export const deleteExercise = (id: number) => api.delete<void>(`/exercises/${id}`)
