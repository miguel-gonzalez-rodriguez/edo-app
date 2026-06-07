import { render, screen } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { vi, describe, it, expect, beforeEach } from 'vitest'
import { StatsPage } from './StatsPage'
import * as teamsApi from '../api/teams'
import * as matchesApi from '../api/matches'
import type { Match } from '../api/matches'
import * as authStore from '../store/auth'

vi.mock('../api/teams')
vi.mock('../api/matches')
vi.mock('../store/auth')

const team1 = { id: 1, name: 'Cadete A', category: 'cadete', gender: 'masculino' as const, season: '2024-25', is_active: true, coaches: [] }
const team2 = { id: 2, name: 'Infantil B', category: 'infantil', gender: 'femenino' as const, season: '2024-25', is_active: true, coaches: [] }

function mockCoach() {
  vi.mocked(authStore.useAuthStore).mockImplementation((sel: any) =>
    sel({ user: { id: 2, name: 'Coach', email: 'c@t.com', role: 'coach' }, isAdmin: () => false, token: 'tok', logout: vi.fn(), setAuth: vi.fn() })
  )
}

describe('StatsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockCoach()
    vi.mocked(matchesApi.getMatches).mockResolvedValue([])
  })

  it('muestra los equipos disponibles cuando hay más de uno', async () => {
    vi.mocked(teamsApi.getTeams).mockResolvedValue([team1, team2])
    render(<MemoryRouter><StatsPage /></MemoryRouter>)
    expect(await screen.findByText('Cadete A')).toBeInTheDocument()
    expect(screen.getByText('Infantil B')).toBeInTheDocument()
  })

  it('redirige directamente si solo hay un equipo', async () => {
    vi.mocked(teamsApi.getTeams).mockResolvedValue([team1])
    render(
      <MemoryRouter initialEntries={['/stats']}>
        <Routes>
          <Route path="/stats" element={<StatsPage />} />
          <Route path="/stats/teams/:teamId" element={<div>vista-equipo</div>} />
        </Routes>
      </MemoryRouter>
    )
    expect(await screen.findByText('vista-equipo')).toBeInTheDocument()
  })

  it('muestra spinner mientras carga', () => {
    vi.mocked(teamsApi.getTeams).mockReturnValue(new Promise(() => {}))
    render(<MemoryRouter><StatsPage /></MemoryRouter>)
    expect(screen.getByText(/Cargando/)).toBeInTheDocument()
  })
})

const mockMatchesTeam1: Match[] = [
  { id: 1, team_id: 1, opponent: 'Rival A', date: '2024-10-01', location: 'local', score_us: 72, score_them: 65, notes: null },
  { id: 2, team_id: 1, opponent: 'Rival B', date: '2024-10-15', location: 'visitante', score_us: 58, score_them: 70, notes: null },
]
const mockMatchesTeam2: Match[] = []

const mockTeams2 = [
  { id: 1, name: 'Cadete A', category: 'Cadete', gender: 'masculino' as const, season: '2024-25', is_active: true, coaches: [] },
  { id: 2, name: 'Infantil 2012', category: 'Infantil', gender: 'masculino' as const, season: '2026-27', is_active: true, coaches: [] },
]

function mockAdmin() {
  vi.mocked(authStore.useAuthStore).mockImplementation((sel: any) =>
    sel({ user: { id: 1, name: 'Admin', email: 'a@t.com', role: 'admin' }, isAdmin: () => true, token: 'tok', logout: vi.fn(), setAuth: vi.fn() })
  )
}

describe('StatsPage — admin club summary', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockAdmin()
    vi.mocked(teamsApi.getTeams).mockResolvedValue(mockTeams2)
    vi.mocked(matchesApi.getMatches).mockImplementation((teamId) =>
      teamId === 1
        ? Promise.resolve(mockMatchesTeam1)
        : Promise.resolve(mockMatchesTeam2)
    )
  })

  it('muestra el título Resumen del club', async () => {
    render(<MemoryRouter><StatsPage /></MemoryRouter>)
    expect(await screen.findByText('Resumen del club')).toBeInTheDocument()
  })

  it('muestra ambos equipos con sus nombres', async () => {
    render(<MemoryRouter><StatsPage /></MemoryRouter>)
    expect(await screen.findByText('Cadete A')).toBeInTheDocument()
    expect(screen.getByText('Infantil 2012')).toBeInTheDocument()
  })

  it('muestra PJ correcto para Cadete A (2 partidos jugados)', async () => {
    render(<MemoryRouter><StatsPage /></MemoryRouter>)
    await screen.findByText('Cadete A')
    expect(screen.getByText('2')).toBeInTheDocument()
  })

  it('muestra V/D correcto para Cadete A (1 victoria, 1 derrota)', async () => {
    render(<MemoryRouter><StatsPage /></MemoryRouter>)
    await screen.findByText('Cadete A')
    expect(screen.getByText('1 / 1')).toBeInTheDocument()
  })

  it('muestra Sin partidos para Infantil 2012', async () => {
    render(<MemoryRouter><StatsPage /></MemoryRouter>)
    await screen.findByText('Infantil 2012')
    expect(screen.getByText('Sin partidos')).toBeInTheDocument()
  })
})
