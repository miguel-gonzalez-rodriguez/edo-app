import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { vi, describe, it, expect, beforeEach } from 'vitest'
import { SessionDetailPage } from './SessionDetailPage'
import * as trainingApi from '../api/training'
import * as exercisesApi from '../api/exercises'
import * as conceptsApi from '../api/concepts'

vi.mock('../api/training')
vi.mock('../api/exercises')
vi.mock('../api/concepts')
vi.mock('../store/auth', () => ({
  useAuthStore: vi.fn((selector: (s: unknown) => unknown) =>
    selector({
      user: { id: 1, role: 'coach', name: 'Test Coach' },
      token: 'test-token',
      setAuth: vi.fn(),
      logout: vi.fn(),
      isAdmin: () => false,
    })
  ),
}))

const mockSession = {
  id: 1, date: '2026-06-08', duration_min: 90, objectives: null, team_id: 1,
  exercises: [],
}

const mockExercises = [
  { id: 1, name: 'Tiro libre', category: 'tecnica' as const, owner_id: null, owner_name: null, concepts: [], images: [], description: null, duration_min: null },
  { id: 2, name: 'Defensa 1v1', category: 'tactica_individual' as const, owner_id: 1, owner_name: 'Test Coach', concepts: [], images: [], description: null, duration_min: null },
  { id: 3, name: 'Contraataque', category: 'juego_colectivo' as const, owner_id: null, owner_name: null, concepts: [], images: [], description: null, duration_min: null },
]

const mockConcepts = [
  { id: 10, name: 'Bloqueo directo' },
  { id: 11, name: 'Transición' },
]

function renderPage() {
  vi.mocked(trainingApi.getSession).mockResolvedValue(mockSession)
  vi.mocked(exercisesApi.getExercises).mockResolvedValue(mockExercises)
  vi.mocked(conceptsApi.getConcepts).mockResolvedValue(mockConcepts)
  return render(
    <MemoryRouter initialEntries={['/training/sessions/1?team=1']}>
      <Routes>
        <Route path="/training/sessions/:sessionId" element={<SessionDetailPage />} />
      </Routes>
    </MemoryRouter>
  )
}

async function openPickerInTest() {
  fireEvent.click(screen.getByText('+ Añadir'))
  await screen.findByText('Añadir ejercicio')
}

describe('SessionDetailPage — picker con filtros', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(trainingApi.addExerciseToSession).mockResolvedValue({
      ...mockSession,
      exercises: [{ id: 100, order: 0, exercise_id: 1, notes: null, exercise: mockExercises[0] }],
    })
  })

  it('muestra tabs de ámbito, chips de categoría y chips de concepto al abrir el picker', async () => {
    renderPage()
    await screen.findByText('+ Añadir')
    await openPickerInTest()

    expect(screen.getByText('Todos')).toBeInTheDocument()
    expect(screen.getByText('Míos')).toBeInTheDocument()
    expect(screen.getByText('Compartidos')).toBeInTheDocument()
    expect(screen.getByText('Todas')).toBeInTheDocument()
    expect(screen.getByText('Técnica')).toBeInTheDocument()
    expect(await screen.findByText('Bloqueo directo')).toBeInTheDocument()
    expect(screen.getByText('Transición')).toBeInTheDocument()
  })

  it('seleccionar categoría relanza getExercises con el parámetro category', async () => {
    renderPage()
    await screen.findByText('+ Añadir')
    await openPickerInTest()

    fireEvent.click(screen.getByText('Técnica'))

    await waitFor(() => {
      expect(exercisesApi.getExercises).toHaveBeenCalledWith(
        expect.objectContaining({ category: 'tecnica' })
      )
    })
  })

  it('seleccionar concepto relanza getExercises con concept_id', async () => {
    renderPage()
    await screen.findByText('+ Añadir')
    await openPickerInTest()
    await screen.findByText('Bloqueo directo')

    fireEvent.click(screen.getByText('Bloqueo directo'))

    await waitFor(() => {
      expect(exercisesApi.getExercises).toHaveBeenCalledWith(
        expect.objectContaining({ concept_id: 10 })
      )
    })
  })

  it('el filtro de ámbito "Míos" filtra client-side sin relanzar getExercises', async () => {
    renderPage()
    await screen.findByText('+ Añadir')
    await openPickerInTest()
    await screen.findByText('Tiro libre')

    const callCountBefore = vi.mocked(exercisesApi.getExercises).mock.calls.length
    fireEvent.click(screen.getByText('Míos'))

    expect(vi.mocked(exercisesApi.getExercises).mock.calls.length).toBe(callCountBefore)
    expect(screen.queryByText('Tiro libre')).not.toBeInTheDocument()
    expect(screen.getByText('Defensa 1v1')).toBeInTheDocument()
  })

  it('añadir ejercicio cierra el picker y aparece en la lista de la sesión', async () => {
    renderPage()
    await screen.findByText('+ Añadir')
    await openPickerInTest()
    await screen.findByText('Tiro libre')

    fireEvent.click(screen.getByRole('button', { name: /tiro libre/i }))

    await waitFor(() => {
      expect(screen.queryByText('Añadir ejercicio')).not.toBeInTheDocument()
    })
    expect(screen.getByText('Ejercicios (1)')).toBeInTheDocument()
  })

  it('los filtros persisten al cerrar y volver a abrir el picker', async () => {
    renderPage()
    await screen.findByText('+ Añadir')
    await openPickerInTest()

    fireEvent.click(screen.getByText('Técnica'))
    await waitFor(() => {
      expect(exercisesApi.getExercises).toHaveBeenCalledWith(
        expect.objectContaining({ category: 'tecnica' })
      )
    })

    fireEvent.click(screen.getByRole('button', { name: '×' }))
    expect(screen.queryByText('Añadir ejercicio')).not.toBeInTheDocument()

    await openPickerInTest()

    await waitFor(() => {
      const calls = vi.mocked(exercisesApi.getExercises).mock.calls
      expect(calls[calls.length - 1][0]).toEqual(
        expect.objectContaining({ category: 'tecnica' })
      )
    })
  })

  it('libera el botón de añadir si addExerciseToSession falla', async () => {
    vi.mocked(trainingApi.addExerciseToSession).mockRejectedValue(new Error('Network error'))

    renderPage()
    await screen.findByText('+ Añadir')
    await openPickerInTest()
    await screen.findByText('Tiro libre')

    const addButton = screen.getByRole('button', { name: /tiro libre/i })
    fireEvent.click(addButton)

    await waitFor(() => {
      expect(addButton).not.toBeDisabled()
    })
    expect(screen.getByText('Añadir ejercicio')).toBeInTheDocument()
  })
})
