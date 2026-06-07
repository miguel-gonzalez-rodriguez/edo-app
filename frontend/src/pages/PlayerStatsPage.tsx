import { useNavigate, useParams } from 'react-router-dom'
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip } from 'recharts'
import { useTeamStats } from '../hooks/useTeamStats'
import { ShotHeatmap } from '../components/ShotHeatmap'

export function PlayerStatsPage() {
  const { teamId, playerId } = useParams<{ teamId: string; playerId: string }>()
  const navigate = useNavigate()
  const teamIdNum   = Number(teamId)
  const playerIdNum = Number(playerId)

  const { loading, players, matches, attendanceByPlayer, statsByPlayer, shotsByPlayer } =
    useTeamStats(teamIdNum, { type: 'all' })

  const player  = players.find(p => p.id === playerIdNum)
  const stats   = statsByPlayer.get(playerIdNum)
  const shots   = shotsByPlayer.get(playerIdNum) ?? []
  const att     = attendanceByPlayer.get(playerIdNum) ?? { attended: 0, total: 0 }
  const attPct  = att.total > 0 ? Math.round((att.attended / att.total) * 100) : 0

  const chartData = matches
    .filter(m => m.stats.some(s => s.player_id === playerIdNum))
    .sort((a, b) => a.date.localeCompare(b.date))
    .map(m => ({
      date: m.date.slice(5).replace('-', '/'),
      pts: m.stats.find(s => s.player_id === playerIdNum)?.points ?? 0,
    }))

  const StatCard = ({ label, value }: { label: string; value: string }) => (
    <div className="bg-white rounded-xl border border-slate-200 p-3 text-center">
      <p className="text-xl font-bold text-slate-800">{value}</p>
      <p className="text-xs text-slate-400">{label}</p>
    </div>
  )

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

      {/* Asistencia */}
      <div className="bg-white rounded-xl border border-slate-200 p-4">
        <p className="text-xs text-slate-400 uppercase tracking-wide font-semibold mb-2">Asistencia entrenamientos</p>
        <div className="flex items-baseline gap-2">
          <p className="text-lg font-bold text-slate-800">{`${att.attended} / ${att.total}`}</p>
          <p className="text-sm text-slate-500">{`${attPct}%`}</p>
        </div>
        <div className="mt-2 bg-slate-100 rounded-full h-2 overflow-hidden">
          <div
            className="bg-blue-500 h-2 rounded-full transition-all"
            style={{ width: `${attPct}%` }}
          />
        </div>
      </div>

      {/* Stats medias */}
      {stats ? (
        <>
          <div className="grid grid-cols-3 gap-2">
            <StatCard label="Pts/P"  value={stats.ptsPerGame.toFixed(1)} />
            <StatCard label="Reb/P"  value={stats.rebPerGame.toFixed(1)} />
            <StatCard label="Ast/P"  value={stats.astPerGame.toFixed(1)} />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <StatCard label="Rob/P"  value={stats.stlPerGame.toFixed(1)} />
            <StatCard label="Tap/P"  value={stats.blkPerGame.toFixed(1)} />
            <StatCard label="Pérd/P" value={stats.tovPerGame.toFixed(1)} />
          </div>
        </>
      ) : (
        <p className="text-slate-400 text-sm italic text-center">Sin partidos registrados</p>
      )}

      {/* Heatmap */}
      <div>
        <p className="text-xs text-slate-400 uppercase tracking-wide font-semibold mb-2">
          Eficiencia de tiro por zona
        </p>
        <ShotHeatmap shots={shots} />
      </div>

      {/* Gráfico de evolución */}
      {chartData.length > 0 && (
        <div>
          <p className="text-xs text-slate-400 uppercase tracking-wide font-semibold mb-2">
            Puntos por partido
          </p>
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <ResponsiveContainer width="100%" height={160}>
              <LineChart data={chartData}>
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} width={28} />
                <Tooltip />
                <Line
                  type="monotone"
                  dataKey="pts"
                  stroke="#2563eb"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                  activeDot={{ r: 5 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  )
}
