import { useEffect, useState } from 'react'
import { useNavigate, Navigate } from 'react-router-dom'
import { getTeams, type Team } from '../api/teams'

export function StatsPage() {
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [teams, setTeams] = useState<Team[]>([])

  useEffect(() => {
    getTeams()
      .then(setTeams)
      .finally(() => setLoading(false))
  }, [])

  if (loading) return <div className="p-4 text-slate-400 text-sm text-center py-8">Cargando…</div>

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
