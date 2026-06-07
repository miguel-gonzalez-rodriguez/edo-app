import { useEffect, useState } from 'react'
import { useNavigate, Navigate } from 'react-router-dom'
import { getTeams, type Team } from '../api/teams'
import { getMatches, type Match } from '../api/matches'
import { useAuthStore } from '../store/auth'

function calcTeamStats(matches: Match[]) {
  const scored = matches.filter(m => m.score_us !== null && m.score_them !== null)
  const wins = scored.filter(m => m.score_us! > m.score_them!).length
  const losses = scored.filter(m => m.score_us! < m.score_them!).length
  const ptsPerGame = scored.length > 0
    ? scored.reduce((s, m) => s + m.score_us!, 0) / scored.length
    : null
  return { gamesPlayed: scored.length, wins, losses, ptsPerGame }
}

interface TeamWithStats {
  team: Team
  gamesPlayed: number
  wins: number
  losses: number
  ptsPerGame: number | null
}

export function StatsPage() {
  const navigate = useNavigate()
  const isAdmin = useAuthStore((s) => s.isAdmin())
  const [loading, setLoading] = useState(true)
  const [teams, setTeams] = useState<Team[]>([])
  const [teamsWithStats, setTeamsWithStats] = useState<TeamWithStats[]>([])

  useEffect(() => {
    if (isAdmin) {
      getTeams()
        .then(async (ts) => {
          const allMatches = await Promise.all(ts.map(t => getMatches(t.id)))
          setTeamsWithStats(ts.map((team, i) => ({ team, ...calcTeamStats(allMatches[i]) })))
        })
        .catch(() => {})
        .finally(() => setLoading(false))
    } else {
      getTeams()
        .then(ts => setTeams(ts))
        .catch(() => {})
        .finally(() => setLoading(false))
    }
  }, [isAdmin])

  if (loading) return <div className="p-4 text-slate-400 text-sm text-center py-8">Cargando…</div>

  // Vista entrenador — sin cambios
  if (!isAdmin) {
    if (teams.length === 1) return <Navigate to={`/stats/teams/${teams[0].id}`} replace />
    return (
      <div className="p-4 max-w-lg mx-auto space-y-4">
        <h1 className="text-xl font-bold text-slate-800">Estadísticas</h1>
        <div className="space-y-2">
          {teams.map(team => (
            <button
              key={team.id}
              onClick={() => navigate(`/stats/teams/${team.id}`)}
              className="w-full text-left bg-white rounded-xl border border-slate-200 p-4 hover:border-blue-300 transition-colors"
            >
              <p className="font-semibold text-slate-800">{team.name}</p>
              <p className="text-sm text-slate-500 capitalize">{team.category} · {team.gender} · {team.season}</p>
            </button>
          ))}
        </div>
      </div>
    )
  }

  // Vista admin — resumen del club
  return (
    <div className="p-4 max-w-lg mx-auto space-y-4">
      <h1 className="text-xl font-bold text-slate-800">Resumen del club</h1>
      <div className="space-y-3">
        {teamsWithStats.map(({ team, gamesPlayed, wins, losses, ptsPerGame }) => (
          <button
            key={team.id}
            onClick={() => navigate(`/stats/teams/${team.id}`)}
            className="w-full text-left bg-white rounded-xl border border-slate-200 p-4 hover:border-blue-300 transition-colors"
          >
            <div className="flex items-start justify-between mb-2">
              <div>
                <p className="font-semibold text-slate-800">{team.name}</p>
                <p className="text-xs text-slate-500 capitalize">{team.category} · {team.season}</p>
              </div>
              <span className="text-xs text-slate-400">›</span>
            </div>
            {gamesPlayed === 0 ? (
              <p className="text-xs text-slate-400">Sin partidos</p>
            ) : (
              <div className="flex gap-4 text-sm">
                <div className="text-center">
                  <p className="font-bold text-slate-800">{gamesPlayed}</p>
                  <p className="text-xs text-slate-400">PJ</p>
                </div>
                <div className="text-center">
                  <p className="font-bold text-slate-800">{wins} / {losses}</p>
                  <p className="text-xs text-slate-400">V / D</p>
                </div>
                {ptsPerGame !== null && (
                  <div className="text-center">
                    <p className="font-bold text-slate-800">{ptsPerGame.toFixed(1)}</p>
                    <p className="text-xs text-slate-400">Pts/P</p>
                  </div>
                )}
              </div>
            )}
          </button>
        ))}
        {teamsWithStats.length === 0 && (
          <p className="text-center text-slate-400 py-8 text-sm">No hay equipos registrados</p>
        )}
      </div>
    </div>
  )
}
