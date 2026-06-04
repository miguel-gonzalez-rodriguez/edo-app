import { api } from './client'

export interface Concept {
  id: number
  name: string
}

export const getConcepts = () => api.get<Concept[]>('/concepts')
export const createConcept = (name: string) => api.post<Concept>('/concepts', { name })
export const deleteConcept = (id: number) => api.delete<void>(`/concepts/${id}`)
