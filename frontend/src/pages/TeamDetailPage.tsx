import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { getTeam, type Team } from '../api/teams'
import { getPlayers, deletePlayer, type Player } from '../api/players'
import { mediaUrl } from '../api/client'
import { useAuthStore } from '../store/auth'

export function TeamDetailPage() {
  const { teamId } = useParams<{ teamId: string }>()
  const [team, setTeam] = useState<Team | null>(null)
  const [players, setPlayers] = useState<Player[]>([])
  const [loading, setLoading] = useState(true)
  const isAdmin = useAuthStore((s) => s.isAdmin())
  const navigate = useNavigate()
  const id = Number(teamId)

  useEffect(() => {
    Promise.all([getTeam(id), getPlayers(id)])
      .then(([t, p]) => { setTeam(t); setPlayers(p) })
      .finally(() => setLoading(false))
  }, [id])

  async function handleDeletePlayer(playerId: number) {
    await deletePlayer(id, playerId)
    setPlayers((prev) => prev.filter((p) => p.id !== playerId))
  }

  if (loading) return <div className="p-4 text-center text-gray-500">Cargando...</div>
  if (!team) return <div className="p-4 text-center text-red-500">Equipo no encontrado</div>

  return (
    <div className="p-4">
      <div className="flex items-center gap-3 mb-4">
        <button onClick={() => navigate('/teams')} className="text-blue-600 text-lg">←</button>
        <div>
          <h1 className="text-xl font-bold text-gray-900">{team.name}</h1>
          <p className="text-sm text-gray-500">{team.category} · {team.gender} · {team.season}</p>
        </div>
      </div>

      <div className="flex items-center justify-between mb-3">
        <h2 className="font-semibold text-gray-700">Jugadores ({players.length})</h2>
        <button
          onClick={() => navigate(`/teams/${id}/players/new`)}
          className="bg-blue-600 text-white px-3 py-1.5 rounded-lg text-sm font-medium"
        >
          + Añadir
        </button>
      </div>

      <div className="space-y-2">
        {players.map((player) => (
          <div
            key={player.id}
            onClick={() => navigate(`/teams/${id}/players/${player.id}`)}
            className="bg-white rounded-xl p-3 flex items-center gap-3 shadow-sm border border-gray-100 cursor-pointer"
          >
            <div className="w-10 h-10 rounded-full flex-shrink-0 overflow-hidden">
              {player.photo_url
                ? <img src={mediaUrl(player.photo_url) ?? undefined} alt={player.name} className="w-full h-full object-cover" />
                : <div className="w-10 h-10 rounded-full bg-blue-600 flex items-center justify-center text-white font-bold text-sm">{player.number}</div>
              }
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-medium text-gray-900 truncate">{player.name}</p>
              <p className="text-xs text-gray-500">{player.position ?? 'Sin posición'}</p>
            </div>
            {isAdmin && (
              <button
                onClick={(e) => { e.stopPropagation(); handleDeletePlayer(player.id) }}
                className="text-red-500 text-sm px-2 py-1"
              >
                Baja
              </button>
            )}
          </div>
        ))}
        {players.length === 0 && (
          <p className="text-center text-gray-400 py-6">No hay jugadores en este equipo</p>
        )}
      </div>
    </div>
  )
}
