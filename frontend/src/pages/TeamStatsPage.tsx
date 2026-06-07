import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useTeamStats, type AggregatedPlayerStats, type FilterType } from '../hooks/useTeamStats'
import type { Player } from '../api/players'

type RankingKey = 'ptsPerGame' | 'rebPerGame' | 'astPerGame'

interface PlayerRowProps {
  player: Player
  value: string
  onNavigate: () => void
}

function PlayerRow({ player, value, onNavigate }: PlayerRowProps) {
  return (
    <button
      onClick={onNavigate}
      className="w-full flex items-center justify-between py-2 px-3 rounded-lg hover:bg-slate-50 transition-colors"
    >
      <div className="flex items-center gap-3">
        <span className="w-7 h-7 bg-blue-100 text-blue-700 rounded-full flex items-center justify-center text-xs font-bold">
          #{player.number}
        </span>
        <span className="text-sm font-medium text-slate-800">{player.name}</span>
      </div>
      <span className="text-sm text-slate-600 font-mono">{value}</span>
    </button>
  )
}

const RANKINGS: { key: RankingKey; title: string; unit: string }[] = [
  { key: 'ptsPerGame', title: 'Anotadores',   unit: 'pts/P' },
  { key: 'rebPerGame', title: 'Reboteadores', unit: 'reb/P' },
  { key: 'astPerGame', title: 'Asistentes',   unit: 'ast/P' },
]

export function TeamStatsPage() {
  const { teamId } = useParams<{ teamId: string }>()
  const navigate = useNavigate()
  const id = Number(teamId)

  const [filterType, setFilterType] = useState<FilterType>('all')
  const [nInput, setNInput] = useState('5')
  const [activeRanking, setActiveRanking] = useState<RankingKey>('ptsPerGame')

  const filter = filterType === 'last_n'
    ? { type: filterType as FilterType, n: Number(nInput) || 5 }
    : { type: filterType }

  const { loading, players, statsByPlayer, teamTotals } = useTeamStats(id, filter)

  const ranked = (key: keyof AggregatedPlayerStats) => {
    const withStats = players
      .filter(p => statsByPlayer.has(p.id))
      .sort((a, b) => {
        const aVal = statsByPlayer.get(a.id)![key] as number
        const bVal = statsByPlayer.get(b.id)![key] as number
        return bVal - aVal
      })
    const without = players.filter(p => !statsByPlayer.has(p.id))
    return [...withStats, ...without]
  }

  const pillClass = (active: boolean) =>
    `px-3 py-1.5 rounded-full text-sm font-medium transition-colors ${
      active ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'
    }`

  const tabClass = (active: boolean) =>
    `px-3 py-1 text-xs font-semibold rounded-full transition-colors ${
      active ? 'bg-slate-800 text-white' : 'text-slate-500 hover:text-slate-700'
    }`

  const activeConfig = RANKINGS.find(r => r.key === activeRanking)!

  return (
    <div className="p-4 max-w-lg mx-auto space-y-4">
      <div className="flex items-center gap-3">
        <button onClick={() => navigate('/stats')} className="text-slate-500 text-lg">←</button>
        <h1 className="text-xl font-bold text-slate-800">Estadísticas</h1>
      </div>

      {/* Filtros */}
      <div className="flex gap-2 flex-wrap">
        <button className={pillClass(filterType === 'all')} onClick={() => setFilterType('all')}>
          Temporada
        </button>
        <button className={pillClass(filterType === 'month')} onClick={() => setFilterType('month')}>
          Último mes
        </button>
        <div className="flex items-center gap-1">
          <button className={pillClass(filterType === 'last_n')} onClick={() => setFilterType('last_n')}>
            Últimos
          </button>
          {filterType === 'last_n' && (
            <input
              type="number"
              min="1"
              value={nInput}
              onChange={e => setNInput(e.target.value)}
              className="w-12 text-center border border-slate-300 rounded-lg px-1 py-1 text-sm"
            />
          )}
        </div>
      </div>

      {loading && <p className="text-slate-400 text-sm text-center py-8">Cargando…</p>}

      {!loading && (
        <>
          {/* Totales */}
          <div className="grid grid-cols-4 gap-2">
            {[
              { label: 'PJ',      value: String(teamTotals.gamesPlayed) },
              { label: 'V / D',   value: `${teamTotals.wins} / ${teamTotals.losses}` },
              { label: 'Pts/P',   value: teamTotals.ptsForPerGame.toFixed(1) },
              { label: '% Asist', value: `${teamTotals.attendancePct}%` },
            ].map(({ label, value }) => (
              <div key={label} className="bg-white rounded-xl border border-slate-200 p-3 text-center">
                <p className="text-lg font-bold text-slate-800">{value}</p>
                <p className="text-xs text-slate-400">{label}</p>
              </div>
            ))}
          </div>

          {/* Ranking con tabs */}
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="flex gap-1 mb-3">
              {RANKINGS.map(r => (
                <button key={r.key} className={tabClass(activeRanking === r.key)} onClick={() => setActiveRanking(r.key)}>
                  {r.title}
                </button>
              ))}
            </div>
            {ranked(activeConfig.key).map(player => {
              const stats = statsByPlayer.get(player.id)
              const value = stats
                ? `${(stats[activeConfig.key] as number).toFixed(1)} ${activeConfig.unit}`
                : '—'
              return (
                <PlayerRow
                  key={player.id}
                  player={player}
                  value={value}
                  onNavigate={() => navigate(`/stats/teams/${id}/players/${player.id}`)}
                />
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}
