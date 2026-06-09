import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { vi, describe, it, expect, beforeEach } from 'vitest'
import { DashboardPage } from './DashboardPage'
import * as teamsApi from '../api/teams'
import * as trainingApi from '../api/training'
import * as matchesApi from '../api/matches'
import * as authStore from '../store/auth'
import * as offlineStore from '../store/offline'

vi.mock('../api/teams')
vi.mock('../api/training')
vi.mock('../api/matches')
vi.mock('../store/auth')
vi.mock('../store/offline')
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom')
  return { ...actual, useNavigate: () => vi.fn() }
})

const mockUser = { id: 1, name: 'Admin', email: 'a@test.com', role: 'admin' as const }

function mockAuthStore() {
  vi.mocked(authStore.useAuthStore).mockImplementation((sel: any) =>
    sel({ user: mockUser, logout: vi.fn(), setAuth: vi.fn(), isAdmin: () => true, token: 'tok' })
  )
}

function mockOfflineStore(attendance = 0, events = 0, shots = 0) {
  vi.mocked(offlineStore.useOfflineStore).mockImplementation((sel: any) =>
    sel({
      pendingAttendance: Array.from({ length: attendance }, (_, i) => ({
        id: String(i), teamId: 1, sessionId: 1, records: [], timestamp: Date.now(),
      })),
      pendingEvents: Array.from({ length: events }, (_, i) => ({
        id: String(i), teamId: 1, matchId: 1, player_id: 1, event_type: 'rebound', quarter: 1, timestamp: Date.now(),
      })),
      pendingShots: Array.from({ length: shots }, (_, i) => ({
        id: String(i), teamId: 1, matchId: 1, player_id: 1, shot_type: 'two', zone: null, made: true, quarter: 1, timestamp: Date.now(),
      })),
      queue: vi.fn(),
      remove: vi.fn(),
    })
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  mockAuthStore()
  mockOfflineStore(0)
  vi.mocked(teamsApi.getTeams).mockResolvedValue([])
  vi.mocked(trainingApi.getSessions).mockResolvedValue([])
  vi.mocked(matchesApi.getMatches).mockResolvedValue([])
})

describe('DashboardPage', () => {
  it('muestra el saludo con el nombre del usuario', async () => {
    render(<MemoryRouter><DashboardPage /></MemoryRouter>)
    expect(await screen.findByText(/Hola, Admin/)).toBeInTheDocument()
  })

  it('NO muestra el banner offline cuando no hay pendientes', async () => {
    render(<MemoryRouter><DashboardPage /></MemoryRouter>)
    await screen.findByText(/Hola, Admin/)
    expect(screen.queryByText(/pendiente/)).not.toBeInTheDocument()
  })

  it('muestra el banner offline cuando hay 1 acción pendiente', async () => {
    mockOfflineStore(1)
    render(<MemoryRouter><DashboardPage /></MemoryRouter>)
    expect(await screen.findByText(/1 acción pendiente de sincronizar/)).toBeInTheDocument()
  })

  it('muestra el banner offline con plural para 3 acciones', async () => {
    mockOfflineStore(3)
    render(<MemoryRouter><DashboardPage /></MemoryRouter>)
    expect(await screen.findByText(/3 acciones pendientes de sincronizar/)).toBeInTheDocument()
  })

  it('suma eventos y tiros pendientes en el banner', async () => {
    mockOfflineStore(1, 2, 1)
    render(<MemoryRouter><DashboardPage /></MemoryRouter>)
    expect(await screen.findByText(/4 acciones pendientes de sincronizar/)).toBeInTheDocument()
  })

  it('muestra "sin sesiones" cuando no hay próximas sesiones', async () => {
    vi.mocked(teamsApi.getTeams).mockResolvedValue([
      { id: 1, name: 'Cadete A', category: 'cadete', gender: 'masculino', season: '2024-25', is_active: true, coaches: [] },
    ])
    vi.mocked(trainingApi.getSessions).mockResolvedValue([])
    vi.mocked(matchesApi.getMatches).mockResolvedValue([])
    render(<MemoryRouter><DashboardPage /></MemoryRouter>)
    expect(await screen.findByText('Sin sesiones programadas')).toBeInTheDocument()
  })

  it('muestra el equipo y la fecha del próximo entrenamiento', async () => {
    const futureDate = new Date()
    futureDate.setDate(futureDate.getDate() + 3)
    const dateStr = futureDate.toISOString().slice(0, 10)

    vi.mocked(teamsApi.getTeams).mockResolvedValue([
      { id: 1, name: 'Infantil B', category: 'infantil', gender: 'femenino', season: '2024-25', is_active: true, coaches: [] },
    ])
    vi.mocked(trainingApi.getSessions).mockResolvedValue([
      { id: 1, team_id: 1, date: dateStr, duration_min: 90, objectives: 'Defensa', exercises: [] },
    ])
    vi.mocked(matchesApi.getMatches).mockResolvedValue([])
    render(<MemoryRouter><DashboardPage /></MemoryRouter>)
    expect(await screen.findByText('Infantil B')).toBeInTheDocument()
  })

  it('muestra el rival del próximo partido', async () => {
    const futureDate = new Date()
    futureDate.setDate(futureDate.getDate() + 5)
    const dateStr = futureDate.toISOString().slice(0, 10)

    vi.mocked(teamsApi.getTeams).mockResolvedValue([
      { id: 1, name: 'Cadete A', category: 'cadete', gender: 'masculino', season: '2024-25', is_active: true, coaches: [] },
    ])
    vi.mocked(trainingApi.getSessions).mockResolvedValue([])
    vi.mocked(matchesApi.getMatches).mockResolvedValue([
      { id: 10, team_id: 1, opponent: 'CB Rivales', date: dateStr, location: null, score_us: null, score_them: null, notes: null },
    ])
    render(<MemoryRouter><DashboardPage /></MemoryRouter>)
    expect(await screen.findByText('vs CB Rivales')).toBeInTheDocument()
  })

  it('muestra el marcador del último partido', async () => {
    const pastDate = new Date()
    pastDate.setDate(pastDate.getDate() - 2)
    const dateStr = pastDate.toISOString().slice(0, 10)

    vi.mocked(teamsApi.getTeams).mockResolvedValue([
      { id: 1, name: 'Cadete A', category: 'cadete', gender: 'masculino', season: '2024-25', is_active: true, coaches: [] },
    ])
    vi.mocked(trainingApi.getSessions).mockResolvedValue([])
    vi.mocked(matchesApi.getMatches).mockResolvedValue([
      { id: 5, team_id: 1, opponent: 'CB Ejemplo', date: dateStr, location: null, score_us: 72, score_them: 68, notes: null },
    ])
    vi.mocked(matchesApi.getMatch).mockResolvedValue({
      id: 5, team_id: 1, opponent: 'CB Ejemplo', date: dateStr, location: null,
      score_us: 72, score_them: 68, notes: null,
      stats: [
        { player_id: 1, player_name: 'García', points: 18, fg_made: 6, fg_attempted: 10,
          three_made: 2, three_attempted: 4, ft_made: 2, ft_attempted: 2,
          rebounds: 5, assists: 3, steals: 1, turnovers: 2, blocks: 0, fouls: 3 },
      ],
      shot_attempts: [], events: [],
    })
    render(<MemoryRouter><DashboardPage /></MemoryRouter>)
    expect(await screen.findByText('72–68')).toBeInTheDocument()
  })
})
