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
  owner_name: string | null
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

export async function uploadImage(exerciseId: number, file: File): Promise<Exercise> {
  const { useAuthStore } = await import('../store/auth')
  const token = useAuthStore.getState().token
  const form = new FormData()
  form.append('file', file)
  const resp = await fetch(`/api/exercises/${exerciseId}/images`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: form,
  })
  if (!resp.ok) throw new Error('Error al subir imagen')
  return resp.json()
}

export const deleteImage = (exerciseId: number, imageId: number) =>
  import('./client').then(({ api }) => api.delete<Exercise>(`/exercises/${exerciseId}/images/${imageId}`))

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
