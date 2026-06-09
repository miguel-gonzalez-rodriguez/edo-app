import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getTeams } from '../api/teams'
import { getSessions } from '../api/training'
import { getMatches, getMatch } from '../api/matches'
import type { TrainingSession } from '../api/training'
import type { Match, MatchDetail } from '../api/matches'
import type { Team } from '../api/teams'
import { useAuthStore } from '../store/auth'
import { useOfflineStore } from '../store/offline'

interface NextSession { session: TrainingSession; teamName: string; teamId: number }
interface NextMatch   { match: Match;             teamName: string; teamId: number }
interface LastMatch   { match: MatchDetail;        teamName: string; teamId: number }

const todayStr = () => new Date().toISOString().slice(0, 10)

const formatDate = (d: string) => {
  const [y, m, day] = d.split('-')
  return `${day}/${m}/${y}`
}

export function DashboardPage() {
  const navigate     = useNavigate()
  const user         = useAuthStore((s) => s.user)
  const logout       = useAuthStore((s) => s.logout)
  const pendingCount = useOfflineStore((s) => s.pendingAttendance.length + s.pendingEvents.length + s.pendingShots.length)

  const [loading,     setLoading]     = useState(true)
  const [error,       setError]       = useState<string | null>(null)
  const [nextSession, setNextSession] = useState<NextSession | null>(null)
  const [nextMatch,   setNextMatch]   = useState<NextMatch | null>(null)
  const [lastMatch,   setLastMatch]   = useState<LastMatch | null>(null)

  useEffect(() => {
    let active = true
    async function load() {
      try {
        const teams: Team[] = await getTeams()

        const results = await Promise.all(
          teams.map(async (team) => {
            const [sessions, matches] = await Promise.all([
              getSessions(team.id),
              getMatches(team.id),
            ])
            return { team, sessions, matches }
          })
        )

        const t = todayStr()

        // Próxima sesión: la más cercana en el futuro
        let earliestSession: NextSession | null = null
        for (const { team, sessions } of results) {
          for (const s of sessions) {
            if (s.date >= t && (!earliestSession || s.date < earliestSession.session.date)) {
              earliestSession = { session: s, teamName: team.name, teamId: team.id }
            }
          }
        }

        // Próximo partido / último partido
        let earliestMatch: NextMatch | null = null
        let latestPast: { match: Match; teamName: string; teamId: number } | null = null
        for (const { team, matches } of results) {
          for (const m of matches) {
            if (m.date >= t) {
              if (!earliestMatch || m.date < earliestMatch.match.date)
                earliestMatch = { match: m, teamName: team.name, teamId: team.id }
            } else {
              if (!latestPast || m.date > latestPast.match.date)
                latestPast = { match: m, teamName: team.name, teamId: team.id }
            }
          }
        }

        if (active) {
          setNextSession(earliestSession)
          setNextMatch(earliestMatch)
          if (latestPast) {
            const detail = await getMatch(latestPast.teamId, latestPast.match.id)
            if (active) setLastMatch({ match: detail, teamName: latestPast.teamName, teamId: latestPast.teamId })
          }
        }
      } catch {
        if (active) setError('Error al cargar los datos')
      } finally {
        if (active) setLoading(false)
      }
    }
    load()
    return () => { active = false }
  }, [])

  const resultBadge = (m: MatchDetail) => {
    if (m.score_us === null || m.score_them === null) return null
    if (m.score_us > m.score_them) return { label: 'V', color: 'text-green-400' }
    if (m.score_us < m.score_them) return { label: 'D', color: 'text-red-400' }
    return { label: 'E', color: 'text-slate-400' }
  }

  const teamStats = (m: MatchDetail) => {
    const totalPts    = m.stats.reduce((s, p) => s + p.points,       0)
    const totalFgMade = m.stats.reduce((s, p) => s + p.fg_made,      0)
    const totalFgAtt  = m.stats.reduce((s, p) => s + p.fg_attempted, 0)
    const totalReb    = m.stats.reduce((s, p) => s + p.rebounds,     0)
    const fgPct = totalFgAtt > 0 ? Math.round((totalFgMade / totalFgAtt) * 100) : 0
    return { totalPts, fgPct, totalReb }
  }

  return (
    <div className="p-4 max-w-lg mx-auto space-y-4">

      {/* Cabecera */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-800">Hola, {user?.name} 👋</h1>
          <p className="text-sm text-slate-500 capitalize">{user?.role}</p>
        </div>
        <button
          onClick={logout}
          className="text-sm text-slate-500 bg-slate-100 px-3 py-1.5 rounded-lg"
        >
          Salir
        </button>
      </div>

      {/* Banner offline */}
      {pendingCount > 0 && (
        <div className="bg-yellow-50 border border-yellow-300 rounded-xl p-3 flex items-center gap-2 text-sm text-yellow-800">
          <span>⚠️</span>
          <span>
            {`${pendingCount} ${pendingCount > 1 ? 'acciones' : 'acción'} ${pendingCount > 1 ? 'pendientes' : 'pendiente'} de sincronizar`}
          </span>
        </div>
      )}

      {loading && <p className="text-slate-400 text-sm text-center py-8">Cargando…</p>}

      {!loading && error && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {!loading && (
        <>
          {/* Próximo entrenamiento */}
          <div
            className="bg-white rounded-xl border border-slate-200 p-4 cursor-pointer hover:border-blue-300 transition-colors"
            onClick={() => navigate('/training')}
          >
            <p className="text-xs text-slate-400 uppercase tracking-wide font-semibold mb-1">Próximo entrenamiento</p>
            {nextSession ? (
              <>
                <p className="font-semibold text-slate-800">{nextSession.teamName}</p>
                <p className="text-sm text-slate-500">{formatDate(nextSession.session.date)}</p>
                {nextSession.session.objectives && (
                  <p className="text-xs text-slate-400 mt-1 truncate">{nextSession.session.objectives}</p>
                )}
              </>
            ) : (
              <p className="text-slate-400 text-sm italic">Sin sesiones programadas</p>
            )}
          </div>

          {/* Próximo partido */}
          <div
            className="bg-white rounded-xl border border-slate-200 p-4 cursor-pointer hover:border-blue-300 transition-colors"
            onClick={() => navigate('/matches')}
          >
            <p className="text-xs text-slate-400 uppercase tracking-wide font-semibold mb-1">Próximo partido</p>
            {nextMatch ? (
              <>
                <p className="font-semibold text-slate-800">vs {nextMatch.match.opponent}</p>
                <p className="text-sm text-slate-500">
                  {nextMatch.teamName} · {formatDate(nextMatch.match.date)}
                </p>
                {nextMatch.match.location && (
                  <p className="text-xs text-slate-400 mt-1">{nextMatch.match.location}</p>
                )}
              </>
            ) : (
              <p className="text-slate-400 text-sm italic">Sin partidos programados</p>
            )}
          </div>

          {/* Último partido */}
          {lastMatch && (
            <div
              className="bg-slate-800 text-white rounded-xl p-4 cursor-pointer"
              onClick={() => navigate(`/matches/${lastMatch.match.id}?teamId=${lastMatch.teamId}`)}
            >
              <p className="text-xs text-slate-400 uppercase tracking-wide font-semibold mb-2">Último partido</p>
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-semibold">vs {lastMatch.match.opponent}</p>
                  <p className="text-xs text-slate-400">
                    {lastMatch.teamName} · {formatDate(lastMatch.match.date)}
                  </p>
                </div>
                {lastMatch.match.score_us !== null && (
                  <div className="text-right">
                    <p className="text-2xl font-bold">
                      {lastMatch.match.score_us}–{lastMatch.match.score_them}
                    </p>
                    {(() => {
                      const r = resultBadge(lastMatch.match)
                      return r ? <p className={`text-sm font-bold ${r.color}`}>{r.label}</p> : null
                    })()}
                  </div>
                )}
              </div>
              {lastMatch.match.stats.length > 0 && (() => {
                const { totalPts, fgPct, totalReb } = teamStats(lastMatch.match)
                return (
                  <div className="flex gap-6 mt-3 pt-3 border-t border-slate-700">
                    <div className="text-center">
                      <p className="font-bold text-lg">{totalPts}</p>
                      <p className="text-xs text-slate-400">Pts</p>
                    </div>
                    <div className="text-center">
                      <p className="font-bold text-lg">{fgPct}%</p>
                      <p className="text-xs text-slate-400">FG%</p>
                    </div>
                    <div className="text-center">
                      <p className="font-bold text-lg">{totalReb}</p>
                      <p className="text-xs text-slate-400">Reb</p>
                    </div>
                  </div>
                )
              })()}
            </div>
          )}

          {/* Accesos rápidos */}
          <div>
            <p className="text-xs text-slate-400 uppercase tracking-wide font-semibold mb-2">Accesos rápidos</p>
            <div className="grid grid-cols-3 gap-2">
              <button
                onClick={() => navigate('/training')}
                className="bg-white border border-slate-200 rounded-xl p-3 text-center text-sm font-medium text-slate-700 hover:border-blue-300"
              >
                📋<br />Nueva sesión
              </button>
              <button
                onClick={() => navigate('/matches')}
                className="bg-white border border-slate-200 rounded-xl p-3 text-center text-sm font-medium text-slate-700 hover:border-blue-300"
              >
                🏀<br />Partidos
              </button>
              <button
                onClick={() => navigate('/teams')}
                className="bg-white border border-slate-200 rounded-xl p-3 text-center text-sm font-medium text-slate-700 hover:border-blue-300"
              >
                👥<br />Equipos
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
