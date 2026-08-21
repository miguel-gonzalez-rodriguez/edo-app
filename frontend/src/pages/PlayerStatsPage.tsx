import { useNavigate, useParams } from 'react-router-dom'
import { useTeamStats } from '../hooks/useTeamStats'
import { PlayerStatsPanel } from '../components/PlayerStatsPanel'

export function PlayerStatsPage() {
  const { teamId, playerId } = useParams<{ teamId: string; playerId: string }>()
  const navigate = useNavigate()
  const teamIdNum   = Number(teamId)
  const playerIdNum = Number(playerId)

  const { loading, players } = useTeamStats(teamIdNum, { type: 'all' })
  const player = players.find(p => p.id === playerIdNum)

  if (loading) return <div className="p-4 text-slate-400 text-sm text-center py-8">Cargando…</div>
  if (!player) return <div className="p-4 text-red-600">Jugador no encontrado</div>

  return (
    <div className="p-4 max-w-lg mx-auto space-y-5">
      <div className="flex items-center gap-3">
        <button onClick={() => navigate(`/stats/teams/${teamIdNum}`)} className="text-slate-500 text-lg">←</button>
        <div>
          <h1 className="text-xl font-bold text-slate-800">{player.name}</h1>
          <p className="text-sm text-slate-500">#{player.number}{player.position ? ` · ${player.position}` : ''}</p>
        </div>
      </div>

      <PlayerStatsPanel teamId={teamIdNum} playerId={playerIdNum} />
    </div>
  )
}
