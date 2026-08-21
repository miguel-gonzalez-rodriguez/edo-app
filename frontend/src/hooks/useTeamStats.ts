import { useEffect, useState } from 'react'
import { getPlayers, type Player } from '../api/players'
import { getMatches, getMatch, type MatchDetail, type ShotAttempt } from '../api/matches'
import { getSessions, getAttendance, type TrainingSession } from '../api/training'

export type FilterType = 'all' | 'month' | 'last_n'

export interface StatsFilter {
  type: FilterType
  n?: number
}

export interface AggregatedPlayerStats {
  player_id: number
  player_name: string
  gamesPlayed: number
  ptsPerGame: number
  rebPerGame: number
  astPerGame: number
  stlPerGame: number
  blkPerGame: number
  tovPerGame: number
}

export interface TeamTotals {
  gamesPlayed: number
  wins: number
  losses: number
  ptsForPerGame: number
  ptsAgainstPerGame: number
  attendancePct: number
}

function avg(total: number, games: number): number {
  return games > 0 ? Math.round((total / games) * 10) / 10 : 0
}

export function useTeamStats(teamId: number, filter: StatsFilter) {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<Error | null>(null)
  const [players, setPlayers] = useState<Player[]>([])
  const [matches, setMatches] = useState<MatchDetail[]>([])
  const [sessions, setSessions] = useState<TrainingSession[]>([])
  const [attendanceByPlayer, setAttendanceByPlayer] = useState<Map<number, { attended: number; total: number }>>(new Map())
  const [statsByPlayer, setStatsByPlayer] = useState<Map<number, AggregatedPlayerStats>>(new Map())
  const [shotsByPlayer, setShotsByPlayer] = useState<Map<number, ShotAttempt[]>>(new Map())
  const [teamTotals, setTeamTotals] = useState<TeamTotals>({
    gamesPlayed: 0, wins: 0, losses: 0,
    ptsForPerGame: 0, ptsAgainstPerGame: 0, attendancePct: 0,
  })

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      try {
        const [playersData, matchList, sessionList] = await Promise.all([
          getPlayers(teamId),
          getMatches(teamId),
          getSessions(teamId),
        ])

        // Filtrar partidos con resultado, ordenados de más reciente a más antiguo
        let scored = matchList
          .filter(m => m.score_us !== null)
          .sort((a, b) => b.date.localeCompare(a.date))

        if (filter.type === 'month') {
          const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
            .toISOString().slice(0, 10)
          scored = scored.filter(m => m.date >= thirtyDaysAgo)
        } else if (filter.type === 'last_n' && filter.n && filter.n > 0) {
          scored = scored.slice(0, filter.n)
        }

        const [matchDetails, attendanceArrays] = await Promise.all([
          Promise.all(scored.map(m => getMatch(teamId, m.id))),
          Promise.all(sessionList.map(s => getAttendance(teamId, s.id))),
        ])

        // Asistencia por jugador
        const attMap = new Map<number, { attended: number; total: number }>()
        attendanceArrays.forEach(records => {
          records.filter(r => r.player_team_id === teamId).forEach(r => {
            const cur = attMap.get(r.player_id) ?? { attended: 0, total: 0 }
            attMap.set(r.player_id, {
              attended: cur.attended + (r.present ? 1 : 0),
              total: cur.total + 1,
            })
          })
        })

        // Stats acumuladas por jugador
        const raw = new Map<number, {
          name: string; pts: number; reb: number; ast: number
          stl: number; blk: number; tov: number; games: number
        }>()
        matchDetails.forEach(m => {
          m.stats.forEach(s => {
            const cur = raw.get(s.player_id) ?? { name: s.player_name, pts: 0, reb: 0, ast: 0, stl: 0, blk: 0, tov: 0, games: 0 }
            raw.set(s.player_id, {
              name: s.player_name,
              pts: cur.pts + s.points,
              reb: cur.reb + s.rebounds,
              ast: cur.ast + s.assists,
              stl: cur.stl + s.steals,
              blk: cur.blk + s.blocks,
              tov: cur.tov + s.turnovers,
              games: cur.games + 1,
            })
          })
        })

        const aggregated = new Map<number, AggregatedPlayerStats>()
        raw.forEach((v, id) => {
          aggregated.set(id, {
            player_id: id,
            player_name: v.name,
            gamesPlayed: v.games,
            ptsPerGame: avg(v.pts, v.games),
            rebPerGame: avg(v.reb, v.games),
            astPerGame: avg(v.ast, v.games),
            stlPerGame: avg(v.stl, v.games),
            blkPerGame: avg(v.blk, v.games),
            tovPerGame: avg(v.tov, v.games),
          })
        })

        // Shots por jugador
        const shotsMap = new Map<number, ShotAttempt[]>()
        matchDetails.forEach(m => {
          m.shot_attempts.forEach(s => {
            if (!shotsMap.has(s.player_id)) shotsMap.set(s.player_id, [])
            shotsMap.get(s.player_id)!.push(s)
          })
        })

        // Totales de equipo
        const scoredDetails = matchDetails.filter(m => m.score_us !== null && m.score_them !== null)
        const wins = scoredDetails.filter(m => m.score_us! > m.score_them!).length
        const losses = scoredDetails.filter(m => m.score_us! < m.score_them!).length
        const ptsFor = matchDetails.reduce((s, m) => s + (m.score_us ?? 0), 0)
        const ptsAgainst = matchDetails.reduce((s, m) => s + (m.score_them ?? 0), 0)
        const n = matchDetails.length

        let totalAtt = 0; let totalPoss = 0
        attMap.forEach(v => { totalAtt += v.attended; totalPoss += v.total })

        if (!cancelled) {
          setPlayers(playersData)
          setMatches(matchDetails)
          setSessions(sessionList)
          setAttendanceByPlayer(attMap)
          setStatsByPlayer(aggregated)
          setShotsByPlayer(shotsMap)
          setTeamTotals({
            gamesPlayed: n, wins, losses,
            ptsForPerGame: avg(ptsFor, n),
            ptsAgainstPerGame: avg(ptsAgainst, n),
            attendancePct: totalPoss > 0 ? Math.round((totalAtt / totalPoss) * 100) : 0,
          })
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e : new Error(String(e)))
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [teamId, filter.type, filter.n])

  return { loading, error, players, matches, sessions, attendanceByPlayer, statsByPlayer, shotsByPlayer, teamTotals }
}
