import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getMatches } from '../api/matches'
import type { Match } from '../api/matches'

export function MatchesPage() {
  const navigate = useNavigate()
  const [teamId, setTeamId] = useState<number | null>(null)
  const [matches, setMatches] = useState<Match[]>([])
  const [loading, setLoading] = useState(false)
  const [teams, setTeams] = useState<Array<{ id: number; name: string }>>([])

  useEffect(() => {
    import('../api/teams').then(({ getTeams }) =>
      getTeams().then((res) => {
        setTeams(res.data)
        if (res.data.length > 0) setTeamId(res.data[0].id)
      })
    )
  }, [])

  useEffect(() => {
    if (!teamId) return
    setLoading(true)
    getMatches(teamId)
      .then((res) => setMatches(res.data))
      .finally(() => setLoading(false))
  }, [teamId])

  const resultLabel = (m: Match) => {
    if (m.score_us === null || m.score_them === null) return '–'
    if (m.score_us > m.score_them) return 'V'
    if (m.score_us < m.score_them) return 'D'
    return 'E'
  }

  const resultColor = (m: Match) => {
    const r = resultLabel(m)
    if (r === 'V') return 'text-green-600 font-bold'
    if (r === 'D') return 'text-red-600 font-bold'
    return 'text-slate-500'
  }

  return (
    <div className="p-4 max-w-lg mx-auto">
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-xl font-bold text-slate-800">Partidos</h1>
        {teamId && (
          <button
            onClick={() => navigate(`/matches/new?teamId=${teamId}`)}
            className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-semibold"
          >
            + Nuevo
          </button>
        )}
      </div>

      {teams.length > 1 && (
        <select
          className="w-full border border-slate-300 rounded-lg p-2 mb-4 text-sm"
          value={teamId ?? ''}
          onChange={(e) => setTeamId(Number(e.target.value))}
        >
          {teams.map((t) => (
            <option key={t.id} value={t.id}>{t.name}</option>
          ))}
        </select>
      )}

      {loading && <p className="text-slate-500 text-sm">Cargando…</p>}

      <ul className="space-y-2">
        {matches.map((m) => (
          <li
            key={m.id}
            className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between cursor-pointer hover:bg-slate-50"
            onClick={() => navigate(`/matches/${m.id}?teamId=${teamId}`)}
          >
            <div>
              <p className="font-semibold text-slate-800">{m.opponent}</p>
              <p className="text-xs text-slate-500">{m.date}</p>
            </div>
            <div className="text-right">
              <p className={`text-lg ${resultColor(m)}`}>{resultLabel(m)}</p>
              {m.score_us !== null && (
                <p className="text-sm text-slate-600">
                  {m.score_us} – {m.score_them}
                </p>
              )}
            </div>
          </li>
        ))}
        {!loading && matches.length === 0 && (
          <p className="text-slate-500 text-sm text-center py-8">
            No hay partidos registrados
          </p>
        )}
      </ul>
    </div>
  )
}
