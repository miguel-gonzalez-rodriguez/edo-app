import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getAllPlayers, type PlayerSearchResult } from '../api/players'
import { getTeams, type Team } from '../api/teams'

export function PlayersPage() {
  const navigate = useNavigate()
  const [players, setPlayers] = useState<PlayerSearchResult[]>([])
  const [teams, setTeams] = useState<Team[]>([])
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState('')
  const [teamFilter, setTeamFilter] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')

  useEffect(() => {
    Promise.all([getAllPlayers(), getTeams()])
      .then(([p, t]) => { setPlayers(p); setTeams(t) })
      .finally(() => setLoading(false))
  }, [])

  const categories = useMemo(
    () => Array.from(new Set(teams.map((t) => t.category))).sort(),
    [teams]
  )
  const teamById = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams])

  const filtered = players.filter((p) => {
    if (query && !p.name.toLowerCase().includes(query.toLowerCase())) return false
    if (teamFilter && p.team_id !== Number(teamFilter)) return false
    if (categoryFilter) {
      const team = teamById.get(p.team_id)
      if (!team || team.category !== categoryFilter) return false
    }
    return true
  })

  if (loading) return <div className="p-4 text-center text-gray-500">Cargando...</div>

  return (
    <div className="p-4">
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-xl font-bold text-gray-900">Jugadores</h1>
        <button
          onClick={() => navigate('/players/new')}
          className="bg-blue-600 text-white px-3 py-2 rounded-lg text-sm font-medium"
        >
          + Nuevo jugador
        </button>
      </div>

      <div className="space-y-2 mb-4">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar por nombre…"
          className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
        />
        <div className="flex gap-2">
          <select value={teamFilter} onChange={(e) => setTeamFilter(e.target.value)}
            className="flex-1 border border-gray-300 rounded-lg px-2 py-2 text-sm">
            <option value="">Todos los equipos</option>
            {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
          <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}
            className="flex-1 border border-gray-300 rounded-lg px-2 py-2 text-sm">
            <option value="">Todas las categorías</option>
            {categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
      </div>

      <div className="space-y-2">
        {filtered.map((p) => (
          <button
            key={p.id}
            onClick={() => navigate(`/teams/${p.team_id}/players/${p.id}`)}
            className="w-full bg-white rounded-xl p-3 flex items-center gap-3 shadow-sm border border-gray-100 text-left"
          >
            <div className="w-10 h-10 rounded-full bg-blue-600 flex items-center justify-center text-white font-bold text-sm flex-shrink-0">
              {p.number}
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-medium text-gray-900 truncate">{p.name}</p>
              <p className="text-xs text-gray-500">{p.team_name}</p>
            </div>
            <span className="text-gray-400">›</span>
          </button>
        ))}
        {filtered.length === 0 && (
          <p className="text-center text-gray-400 py-8">No hay jugadores que coincidan</p>
        )}
      </div>
    </div>
  )
}
