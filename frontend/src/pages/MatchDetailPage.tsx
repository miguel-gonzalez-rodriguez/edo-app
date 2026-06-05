import { useEffect, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { getMatch, updateMatch, deleteShot, deleteEvent } from '../api/matches'
import type { MatchDetail } from '../api/matches'

const EVENT_LABELS: Record<string, string> = {
  rebound: 'Reb', assist: 'Ast', steal: 'Rob',
  turnover: 'Pér', block: 'Tap', foul: 'Fal',
}

export function MatchDetailPage() {
  const { matchId } = useParams<{ matchId: string }>()
  const [params] = useSearchParams()
  const teamId = Number(params.get('teamId'))
  const navigate = useNavigate()

  const [match, setMatch] = useState<MatchDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [editingScore, setEditingScore] = useState(false)
  const [scoreUs, setScoreUs] = useState('')
  const [scoreThem, setScoreThem] = useState('')

  const load = () =>
    getMatch(teamId, Number(matchId))
      .then((match) => {
        setMatch(match)
        setScoreUs(String(match.score_us ?? ''))
        setScoreThem(String(match.score_them ?? ''))
      })
      .finally(() => setLoading(false))

  useEffect(() => { load() }, [matchId])

  const saveScore = async () => {
    if (!match) return
    await updateMatch(teamId, match.id, {
      score_us: scoreUs ? Number(scoreUs) : undefined,
      score_them: scoreThem ? Number(scoreThem) : undefined,
    })
    setEditingScore(false)
    load()
  }

  const handleDeleteShot = async (shotId: number) => {
    if (!match) return
    await deleteShot(teamId, match.id, shotId)
    load()
  }

  const handleDeleteEvent = async (eventId: number) => {
    if (!match) return
    await deleteEvent(teamId, match.id, eventId)
    load()
  }

  if (loading) return <div className="p-4 text-slate-500">Cargando…</div>
  if (!match) return <div className="p-4 text-red-600">Partido no encontrado</div>

  return (
    <div className="p-4 max-w-lg mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <button onClick={() => navigate(-1)} className="text-slate-500 text-lg">←</button>
        <div>
          <h1 className="text-xl font-bold text-slate-800">vs {match.opponent}</h1>
          <p className="text-sm text-slate-500">{match.date}</p>
        </div>
      </div>

      {/* Marcador */}
      <div className="bg-slate-800 text-white rounded-2xl p-4 text-center">
        {editingScore ? (
          <div className="flex items-center justify-center gap-3">
            <input
              type="number"
              value={scoreUs}
              onChange={(e) => setScoreUs(e.target.value)}
              className="w-16 text-center text-2xl font-bold bg-slate-700 rounded-lg p-2"
            />
            <span className="text-2xl">–</span>
            <input
              type="number"
              value={scoreThem}
              onChange={(e) => setScoreThem(e.target.value)}
              className="w-16 text-center text-2xl font-bold bg-slate-700 rounded-lg p-2"
            />
            <button onClick={saveScore} className="bg-green-500 text-white px-3 py-2 rounded-lg text-sm">✓</button>
          </div>
        ) : (
          <button onClick={() => setEditingScore(true)} className="w-full">
            <p className="text-4xl font-bold">
              {match.score_us ?? '–'} – {match.score_them ?? '–'}
            </p>
            <p className="text-xs text-slate-400 mt-1">Toca para editar</p>
          </button>
        )}
      </div>

      {/* Botón registro en vivo */}
      <button
        onClick={() => navigate(`/matches/${match.id}/live?teamId=${teamId}`)}
        className="w-full bg-blue-600 text-white py-3 rounded-xl font-semibold"
      >
        🏀 Registrar en vivo
      </button>

      {/* Tabla de stats */}
      {match.stats.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-slate-100">
                <th className="text-left p-2">Jugador</th>
                <th className="p-2">Pts</th>
                <th className="p-2">T2</th>
                <th className="p-2">T3</th>
                <th className="p-2">TL</th>
                <th className="p-2">Reb</th>
                <th className="p-2">Ast</th>
                <th className="p-2">Rob</th>
                <th className="p-2">Pér</th>
              </tr>
            </thead>
            <tbody>
              {match.stats.map((s) => (
                <tr key={s.player_id} className="border-t border-slate-100">
                  <td className="p-2 font-medium">{s.player_name}</td>
                  <td className="p-2 text-center font-bold">{s.points}</td>
                  <td className="p-2 text-center">{s.fg_made - s.three_made}/{s.fg_attempted - s.three_attempted}</td>
                  <td className="p-2 text-center">{s.three_made}/{s.three_attempted}</td>
                  <td className="p-2 text-center">{s.ft_made}/{s.ft_attempted}</td>
                  <td className="p-2 text-center">{s.rebounds}</td>
                  <td className="p-2 text-center">{s.assists}</td>
                  <td className="p-2 text-center">{s.steals}</td>
                  <td className="p-2 text-center">{s.turnovers}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Log de acciones recientes */}
      <div>
        <h2 className="font-semibold text-slate-700 mb-2">Últimas acciones</h2>
        <ul className="space-y-1">
          {[...match.shot_attempts].reverse().slice(0, 15).map((s) => (
            <li key={`shot-${s.id}`} className="flex items-center justify-between text-sm bg-white border border-slate-100 rounded-lg px-3 py-2">
              <span>
                #{s.player_id} · {s.shot_type === 'two_point' ? 'T2' : s.shot_type === 'three_point' ? 'T3' : 'TL'}{' '}
                {s.zone ? `(${s.zone})` : ''} {s.made ? '✓' : '✗'}
              </span>
              <button onClick={() => handleDeleteShot(s.id)} className="text-red-400 text-xs ml-2">✕</button>
            </li>
          ))}
          {[...match.events].reverse().slice(0, 10).map((e) => (
            <li key={`ev-${e.id}`} className="flex items-center justify-between text-sm bg-white border border-slate-100 rounded-lg px-3 py-2">
              <span>#{e.player_id} · {EVENT_LABELS[e.event_type] ?? e.event_type}</span>
              <button onClick={() => handleDeleteEvent(e.id)} className="text-red-400 text-xs ml-2">✕</button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
