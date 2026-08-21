import { useEffect, useState } from 'react'
import { getTeamHistory, transferPlayer, type PlayerTeamHistoryEntry } from '../api/players'
import { getTeams, type Team } from '../api/teams'

interface Props {
  playerId: number
  isAdmin: boolean
  currentTeamId?: number
  onTransferred: (newTeamId: number) => void
}

export function PlayerTeamHistoryPanel({ playerId, isAdmin, currentTeamId, onTransferred }: Props) {
  const [history, setHistory] = useState<PlayerTeamHistoryEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [showTransfer, setShowTransfer] = useState(false)
  const [teams, setTeams] = useState<Team[]>([])
  const [selectedTeamId, setSelectedTeamId] = useState('')
  const [transferring, setTransferring] = useState(false)
  const [error, setError] = useState('')

  const load = () => getTeamHistory(playerId).then(setHistory).finally(() => setLoading(false))

  useEffect(() => { load() }, [playerId, currentTeamId])

  async function openTransfer() {
    setShowTransfer(true)
    if (teams.length === 0) {
      const t = await getTeams()
      setTeams(t)
    }
  }

  async function handleTransfer() {
    setError('')
    setTransferring(true)
    try {
      const teamId = Number(selectedTeamId)
      await transferPlayer(playerId, teamId)
      setShowTransfer(false)
      onTransferred(teamId)
    } catch {
      setError('Error al cambiar de equipo')
    } finally {
      setTransferring(false)
    }
  }

  if (loading) return <div className="text-slate-400 text-sm text-center py-8">Cargando…</div>

  return (
    <div className="space-y-4">
      {isAdmin && (
        <div>
          {showTransfer ? (
            <div className="bg-gray-50 border border-gray-200 rounded-xl p-3 space-y-2">
              <select value={selectedTeamId} onChange={(e) => setSelectedTeamId(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm">
                <option value="" disabled>Selecciona un equipo</option>
                {teams.filter((t) => t.id !== currentTeamId).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
              <div className="flex gap-2">
                <button onClick={handleTransfer} disabled={!selectedTeamId || transferring}
                  className="flex-1 bg-blue-600 text-white rounded-lg py-2 text-sm font-medium disabled:opacity-50">
                  {transferring ? 'Guardando…' : 'Confirmar traslado'}
                </button>
                <button onClick={() => setShowTransfer(false)} className="text-sm text-gray-500 px-2">Cancelar</button>
              </div>
              {error && <p className="text-red-600 text-xs">{error}</p>}
            </div>
          ) : (
            <button onClick={openTransfer}
              className="w-full border-2 border-dashed border-gray-300 text-gray-500 rounded-xl py-3 text-sm font-medium">
              Cambiar de equipo
            </button>
          )}
        </div>
      )}

      <div className="space-y-2">
        {history.map((h) => (
          <div key={h.id} className="bg-white rounded-xl border border-gray-200 p-3">
            <p className="text-sm font-medium text-gray-800">{h.team_name ?? 'Sin equipo'}</p>
            <p className="text-xs text-gray-500">
              {h.start_date ? `Desde ${h.start_date}` : 'Desde siempre'}
              {' — '}
              {h.end_date ? `hasta ${h.end_date}` : 'actualidad'}
            </p>
          </div>
        ))}
        {history.length === 0 && (
          <p className="text-center text-gray-400 py-6">Sin historial de equipos</p>
        )}
      </div>
    </div>
  )
}
