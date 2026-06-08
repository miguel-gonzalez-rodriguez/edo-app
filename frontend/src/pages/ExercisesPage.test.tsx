import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { vi, describe, it, expect, beforeEach } from 'vitest'
import { ExercisesPage } from './ExercisesPage'
import * as exercisesApi from '../api/exercises'
import * as conceptsApi from '../api/concepts'
import * as authStore from '../store/auth'

vi.mock('../api/exercises')
vi.mock('../api/concepts')
vi.mock('../store/auth')
vi.mock('react-router-dom', async () => ({
  ...(await vi.importActual('react-router-dom')),
  useNavigate: () => vi.fn(),
}))

const coachUser = { id: 5, name: 'Coach Test', email: 'coach@test.com', role: 'coach' as const }
const adminUser = { id: 1, name: 'Admin', email: 'admin@test.com', role: 'admin' as const }

const sharedEx = {
  id: 1, name: 'Bote cruzado', category: 'tecnica' as const,
  owner_id: null, owner_name: null,
  description: null, duration_min: null, concepts: [], images: [],
}
const ownEx = {
  id: 2, name: 'Mi tiro', category: 'tecnica' as const,
  owner_id: 5, owner_name: 'Coach Test',
  description: null, duration_min: null, concepts: [], images: [],
}
const otherEx = {
  id: 3, name: 'Ejercicio ajeno', category: 'tecnica' as const,
  owner_id: 7, owner_name: 'Otro Coach',
  description: null, duration_min: null, concepts: [], images: [],
}

function mockCoach() {
  vi.mocked(authStore.useAuthStore).mockImplementation((sel: any) =>
    sel({ user: coachUser, isAdmin: () => false, token: 'tok', logout: vi.fn(), setAuth: vi.fn() })
  )
}

function mockAdmin() {
  vi.mocked(authStore.useAuthStore).mockImplementation((sel: any) =>
    sel({ user: adminUser, isAdmin: () => true, token: 'tok', logout: vi.fn(), setAuth: vi.fn() })
  )
}

describe('ExercisesPage — scope tabs (coach)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockCoach()
    vi.mocked(conceptsApi.getConcepts).mockResolvedValue([])
    vi.mocked(exercisesApi.getExercises).mockResolvedValue([sharedEx, ownEx])
  })

  it('muestra todos los ejercicios por defecto', async () => {
    render(<MemoryRouter><ExercisesPage /></MemoryRouter>)
    expect(await screen.findByText('Bote cruzado')).toBeInTheDocument()
    expect(screen.getByText('Mi tiro')).toBeInTheDocument()
  })

  it('tab Míos muestra solo ejercicios propios', async () => {
    render(<MemoryRouter><ExercisesPage /></MemoryRouter>)
    await screen.findByText('Bote cruzado')
    fireEvent.click(screen.getByRole('button', { name: 'Míos' }))
    expect(screen.queryByText('Bote cruzado')).not.toBeInTheDocument()
    expect(screen.getByText('Mi tiro')).toBeInTheDocument()
  })

  it('tab Compartidos muestra solo ejercicios del club', async () => {
    render(<MemoryRouter><ExercisesPage /></MemoryRouter>)
    await screen.findByText('Bote cruzado')
    fireEvent.click(screen.getByRole('button', { name: 'Compartidos' }))
    expect(screen.getByText('Bote cruzado')).toBeInTheDocument()
    expect(screen.queryByText('Mi tiro')).not.toBeInTheDocument()
  })

  it('muestra badge "Del club" en ejercicio compartido', async () => {
    render(<MemoryRouter><ExercisesPage /></MemoryRouter>)
    await screen.findByText('Bote cruzado')
    expect(screen.getByText('Del club')).toBeInTheDocument()
  })

  it('muestra badge "Mío" en ejercicio propio', async () => {
    render(<MemoryRouter><ExercisesPage /></MemoryRouter>)
    await screen.findByText('Mi tiro')
    expect(screen.getByText('Mío')).toBeInTheDocument()
  })

  it('no muestra tab Míos para admin', async () => {
    mockAdmin()
    vi.mocked(exercisesApi.getExercises).mockResolvedValue([sharedEx, otherEx])
    render(<MemoryRouter><ExercisesPage /></MemoryRouter>)
    await screen.findByText('Bote cruzado')
    expect(screen.queryByRole('button', { name: 'Míos' })).not.toBeInTheDocument()
  })
})

describe('ExercisesPage — vista admin', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockAdmin()
    vi.mocked(conceptsApi.getConcepts).mockResolvedValue([])
    vi.mocked(exercisesApi.getExercises).mockResolvedValue([sharedEx, ownEx, otherEx])
  })

  it('muestra badge con owner_name en ejercicios privados ajenos', async () => {
    render(<MemoryRouter><ExercisesPage /></MemoryRouter>)
    await screen.findByText('Ejercicio ajeno')
    expect(screen.getByText('Otro Coach')).toBeInTheDocument()
  })

  it('tab Compartidos filtra correctamente para admin', async () => {
    render(<MemoryRouter><ExercisesPage /></MemoryRouter>)
    await screen.findByText('Bote cruzado')
    fireEvent.click(screen.getByRole('button', { name: 'Compartidos' }))
    expect(screen.getByText('Bote cruzado')).toBeInTheDocument()
    expect(screen.queryByText('Mi tiro')).not.toBeInTheDocument()
    expect(screen.queryByText('Ejercicio ajeno')).not.toBeInTheDocument()
  })
})
