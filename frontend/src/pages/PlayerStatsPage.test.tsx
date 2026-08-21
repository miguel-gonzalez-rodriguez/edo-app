import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { vi, describe, it, expect, beforeEach } from 'vitest'
import { PlayerStatsPage } from './PlayerStatsPage'
import * as statsHook from '../hooks/useTeamStats'
import * as playersApi from '../api/players'

vi.mock('../hooks/useTeamStats')
vi.mock('../api/players')
vi.mock('../components/ShotHeatmap', () => ({
  ShotHeatmap: () => <div data-testid="shot-heatmap" />,
}))
vi.mock('recharts', () => ({
  ResponsiveContainer: ({ children }: any) => <div>{children}</div>,
  LineChart:           ({ children }: any) => <div data-testid="line-chart">{children}</div>,
  Line:      () => null,
  XAxis:     () => null,
  YAxis:     () => null,
  Tooltip:   () => null,
}))
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom')
  return { ...actual, useNavigate: () => vi.fn() }
})

const mockPlayer = {
  id: 1, name: 'García', number: 5, position: null,
  birthdate: null, photo_url: null, is_active: true, team_id: 1,
}

const DATE = '2026-05-01'

const mockMatchWithStats = {
  id: 1, team_id: 1, opponent: 'CB A', date: DATE, location: null,
  score_us: 72, score_them: 68, notes: null,
  stats: [{
    player_id: 1, player_name: 'García', points: 20,
    fg_made: 8, fg_attempted: 14, three_made: 2, three_attempted: 5,
    ft_made: 2, ft_attempted: 2, rebounds: 5, assists: 3,
    steals: 1, turnovers: 2, blocks: 0, fouls: 3,
  }],
  shot_attempts: [],
  events: [],
}

const mockAggregated: statsHook.AggregatedPlayerStats = {
  player_id: 1, player_name: 'García', gamesPlayed: 3,
  ptsPerGame: 18.0, rebPerGame: 6.0, astPerGame: 3.0,
  stlPerGame: 1.5, blkPerGame: 0.5, tovPerGame: 2.0,
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(statsHook.useTeamStats).mockReturnValue({
    loading: false,
    players: [mockPlayer],
    matches: [mockMatchWithStats],
    sessions: [],
    attendanceByPlayer: new Map(),
    statsByPlayer: new Map([[1, mockAggregated]]),
    shotsByPlayer: new Map([[1, []]]),
    teamTotals: { gamesPlayed: 3, wins: 2, losses: 1, ptsForPerGame: 68, ptsAgainstPerGame: 62, attendancePct: 80 },
    error: null,
  })
  vi.mocked(playersApi.getAttendanceSummary).mockResolvedValue({ attended: 12, total: 15 })
})

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/stats/teams/1/players/1']}>
      <Routes>
        <Route path="/stats/teams/:teamId/players/:playerId" element={<PlayerStatsPage />} />
      </Routes>
    </MemoryRouter>
  )
}

describe('PlayerStatsPage', () => {
  it('muestra nombre y dorsal del jugador', () => {
    renderPage()
    expect(screen.getByText(/García/)).toBeInTheDocument()
    expect(screen.getByText(/#5/)).toBeInTheDocument()
  })

  it('muestra asistencia correcta desde el resumen cruzado de equipos', async () => {
    renderPage()
    expect(await screen.findByText(/12 \/ 15/)).toBeInTheDocument()
    expect(screen.getByText(/80%/)).toBeInTheDocument()
    expect(playersApi.getAttendanceSummary).toHaveBeenCalledWith(1)
  })

  it('muestra stats medias', () => {
    renderPage()
    expect(screen.getByText('18.0')).toBeInTheDocument() // pts/P
    expect(screen.getByText('6.0')).toBeInTheDocument()  // reb/P
    expect(screen.getByText('3.0')).toBeInTheDocument()  // ast/P
  })

  it('renderiza el heatmap', () => {
    renderPage()
    expect(screen.getByTestId('shot-heatmap')).toBeInTheDocument()
  })

  it('renderiza el gráfico de evolución', () => {
    renderPage()
    expect(screen.getByTestId('line-chart')).toBeInTheDocument()
  })

  it('muestra 0 / 0 cuando no hay entrenos ni partidos', async () => {
    vi.mocked(statsHook.useTeamStats).mockReturnValue({
      loading: false,
      players: [mockPlayer],
      matches: [],
      sessions: [],
      attendanceByPlayer: new Map(),
      statsByPlayer: new Map(),
      shotsByPlayer: new Map(),
      teamTotals: { gamesPlayed: 0, wins: 0, losses: 0, ptsForPerGame: 0, ptsAgainstPerGame: 0, attendancePct: 0 },
      error: null,
    })
    vi.mocked(playersApi.getAttendanceSummary).mockResolvedValue({ attended: 0, total: 0 })
    renderPage()
    expect(await screen.findByText('0 / 0')).toBeInTheDocument()
  })
})
