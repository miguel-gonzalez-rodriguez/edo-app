import { renderHook, waitFor } from '@testing-library/react'
import { vi, describe, it, expect, beforeEach } from 'vitest'
import { useTeamStats } from './useTeamStats'
import * as playersApi from '../api/players'
import * as matchesApi from '../api/matches'
import * as trainingApi from '../api/training'

vi.mock('../api/players')
vi.mock('../api/matches')
vi.mock('../api/training')

const DATE_OLD = '2026-04-01'
const DATE_NEW = '2026-05-15'

const mockPlayer = {
  id: 1, name: 'García', number: 5, position: null,
  birthdate: null, photo_url: null, is_active: true, team_id: 1,
}

const matchList = [
  { id: 1, team_id: 1, opponent: 'CB A', date: DATE_OLD, location: null, score_us: 72, score_them: 68, notes: null },
  { id: 2, team_id: 1, opponent: 'CB B', date: DATE_NEW, location: null, score_us: 55, score_them: 70, notes: null },
]

const matchDetail1 = {
  ...matchList[0],
  stats: [{
    player_id: 1, player_name: 'García', points: 20,
    fg_made: 8, fg_attempted: 14, three_made: 2, three_attempted: 5,
    ft_made: 2, ft_attempted: 2, rebounds: 6, assists: 4,
    steals: 2, turnovers: 3, blocks: 1, fouls: 3,
  }],
  shot_attempts: [
    { id: 1, player_id: 1, shot_type: 'two_point' as const, zone: 'paint_center' as const, made: true, quarter: 1 },
  ],
  events: [],
}

const matchDetail2 = {
  ...matchList[1],
  stats: [{
    player_id: 1, player_name: 'García', points: 10,
    fg_made: 4, fg_attempted: 10, three_made: 0, three_attempted: 3,
    ft_made: 2, ft_attempted: 2, rebounds: 4, assists: 2,
    steals: 0, turnovers: 1, blocks: 0, fouls: 2,
  }],
  shot_attempts: [],
  events: [],
}

const session = { id: 1, team_id: 1, date: '2026-05-10', duration_min: 90, objectives: null, exercises: [] }
const attendance = [{ id: 1, player_id: 1, present: true, notes: null, player_team_id: 1 }]

beforeEach(() => {
  vi.mocked(playersApi.getPlayers).mockResolvedValue([mockPlayer])
  vi.mocked(matchesApi.getMatches).mockResolvedValue(matchList)
  vi.mocked(matchesApi.getMatch).mockImplementation((_teamId, matchId) =>
    Promise.resolve(matchId === 1 ? matchDetail1 : matchDetail2)
  )
  vi.mocked(trainingApi.getSessions).mockResolvedValue([session])
  vi.mocked(trainingApi.getAttendance).mockResolvedValue(attendance)
})

describe('useTeamStats', () => {
  it('calcula medias correctas con 2 partidos', async () => {
    const { result } = renderHook(() => useTeamStats(1, { type: 'all' }))
    await waitFor(() => expect(result.current.loading).toBe(false))
    const stats = result.current.statsByPlayer.get(1)!
    expect(stats.gamesPlayed).toBe(2)
    expect(stats.ptsPerGame).toBe(15)     // (20+10)/2
    expect(stats.rebPerGame).toBe(5)      // (6+4)/2
    expect(stats.astPerGame).toBe(3)      // (4+2)/2
  })

  it('aplica filtro last_n=1 (el partido más reciente)', async () => {
    const { result } = renderHook(() => useTeamStats(1, { type: 'last_n', n: 1 }))
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.matches).toHaveLength(1)
    expect(result.current.matches[0].id).toBe(2)  // DATE_NEW es más reciente
  })

  it('calcula V/D del equipo correctamente', async () => {
    const { result } = renderHook(() => useTeamStats(1, { type: 'all' }))
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.teamTotals.wins).toBe(1)
    expect(result.current.teamTotals.losses).toBe(1)
    expect(result.current.teamTotals.gamesPlayed).toBe(2)
  })

  it('agrega asistencia por jugador', async () => {
    const { result } = renderHook(() => useTeamStats(1, { type: 'all' }))
    await waitFor(() => expect(result.current.loading).toBe(false))
    const att = result.current.attendanceByPlayer.get(1)!
    expect(att.attended).toBe(1)
    expect(att.total).toBe(1)
  })

  it('agrupa shot_attempts por jugador', async () => {
    const { result } = renderHook(() => useTeamStats(1, { type: 'all' }))
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.shotsByPlayer.get(1)).toHaveLength(1)
  })

  it('calcula attendancePct global', async () => {
    const { result } = renderHook(() => useTeamStats(1, { type: 'all' }))
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.teamTotals.attendancePct).toBe(100) // 1 presente / 1 total
  })

  it('excluye invitados de otros equipos de attendancePct y attendanceByPlayer', async () => {
    vi.mocked(trainingApi.getAttendance).mockResolvedValue([
      { id: 1, player_id: 1, present: true, notes: null, player_team_id: 1 },
      // Invitado de otro equipo: no debe contar en las estadísticas de este equipo.
      { id: 2, player_id: 99, present: false, notes: null, player_team_id: 2 },
    ])
    const { result } = renderHook(() => useTeamStats(1, { type: 'all' }))
    await waitFor(() => expect(result.current.loading).toBe(false))

    expect(result.current.attendanceByPlayer.has(99)).toBe(false)
    const att = result.current.attendanceByPlayer.get(1)!
    expect(att.attended).toBe(1)
    expect(att.total).toBe(1)
    expect(result.current.teamTotals.attendancePct).toBe(100)
  })
})
