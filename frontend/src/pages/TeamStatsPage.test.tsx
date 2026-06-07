import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { vi, describe, it, expect, beforeEach } from 'vitest'
import { TeamStatsPage } from './TeamStatsPage'
import * as statsHook from '../hooks/useTeamStats'

vi.mock('../hooks/useTeamStats')
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom')
  return { ...actual, useNavigate: () => vi.fn() }
})

const mockPlayer1 = { id: 1, name: 'García', number: 5, position: null, birthdate: null, photo_url: null, is_active: true, team_id: 1 }
const mockPlayer2 = { id: 2, name: 'López', number: 8, position: null, birthdate: null, photo_url: null, is_active: true, team_id: 1 }

const mockStats1: statsHook.AggregatedPlayerStats = {
  player_id: 1, player_name: 'García', gamesPlayed: 5,
  ptsPerGame: 18.0, rebPerGame: 6.0, astPerGame: 3.0,
  stlPerGame: 1.5, blkPerGame: 0.5, tovPerGame: 2.0,
}
const mockStats2: statsHook.AggregatedPlayerStats = {
  player_id: 2, player_name: 'López', gamesPlayed: 5,
  ptsPerGame: 12.0, rebPerGame: 8.0, astPerGame: 5.0,
  stlPerGame: 0.5, blkPerGame: 1.0, tovPerGame: 1.5,
}

const mockTotals: statsHook.TeamTotals = {
  gamesPlayed: 5, wins: 3, losses: 2,
  ptsForPerGame: 68.0, ptsAgainstPerGame: 62.0, attendancePct: 85,
}

function setupMock() {
  vi.mocked(statsHook.useTeamStats).mockReturnValue({
    loading: false,
    players: [mockPlayer1, mockPlayer2],
    matches: [],
    sessions: [],
    attendanceByPlayer: new Map(),
    statsByPlayer: new Map([[1, mockStats1], [2, mockStats2]]),
    shotsByPlayer: new Map(),
    teamTotals: mockTotals,
    error: null,
  })
}

beforeEach(setupMock)

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/stats/teams/1']}>
      <Routes>
        <Route path="/stats/teams/:teamId" element={<TeamStatsPage />} />
      </Routes>
    </MemoryRouter>
  )
}

describe('TeamStatsPage', () => {
  it('muestra totales del equipo', () => {
    renderPage()
    expect(screen.getByText('5')).toBeInTheDocument()    // PJ
    expect(screen.getByText('3 / 2')).toBeInTheDocument() // V/D
    expect(screen.getByText('85%')).toBeInTheDocument()   // Asistencia
  })

  it('ranking de anotadores: García (18.0) aparece antes que López (12.0)', () => {
    renderPage()
    const garcia = screen.getByText('García')
    const lopez = screen.getByText('López')
    // García precede a López en el DOM (DOCUMENT_POSITION_FOLLOWING = 4)
    expect(garcia.compareDocumentPosition(lopez) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('botones de filtro están presentes', () => {
    renderPage()
    expect(screen.getByText('Temporada')).toBeInTheDocument()
    expect(screen.getByText('Último mes')).toBeInTheDocument()
    expect(screen.getByText(/Últimos/)).toBeInTheDocument()
  })

  it('al pulsar "Último mes" se llama al hook con type: month', () => {
    renderPage()
    fireEvent.click(screen.getByText('Último mes'))
    expect(vi.mocked(statsHook.useTeamStats)).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ type: 'month' })
    )
  })

  it('muestra spinner cuando loading es true', () => {
    vi.mocked(statsHook.useTeamStats).mockReturnValue({
      loading: true,
      players: [],
      matches: [],
      sessions: [],
      attendanceByPlayer: new Map(),
      statsByPlayer: new Map(),
      shotsByPlayer: new Map(),
      teamTotals: { gamesPlayed: 0, wins: 0, losses: 0, ptsForPerGame: 0, ptsAgainstPerGame: 0, attendancePct: 0 },
      error: null,
    })
    renderPage()
    expect(screen.getByText(/Cargando/)).toBeInTheDocument()
  })
})
