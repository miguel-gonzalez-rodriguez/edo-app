import { useEffect, useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { getPlayers, type Player } from '../api/players'
import { mediaUrl } from '../api/client'
import { PlayerMeasurementsPanel } from '../components/PlayerMeasurementsPanel'
import { PlayerEvaluationsPanel } from '../components/PlayerEvaluationsPanel'
import { PlayerStatsPanel } from '../components/PlayerStatsPanel'
import { PlayerTeamHistoryPanel } from '../components/PlayerTeamHistoryPanel'
import { useAuthStore } from '../store/auth'

type Tab = 'datos' | 'equipo' | 'mediciones' | 'evaluaciones' | 'stats'

const TABS: { id: Tab; label: string }[] = [
  { id: 'datos', label: 'Datos' },
  { id: 'equipo', label: 'Equipo' },
  { id: 'mediciones', label: 'Mediciones' },
  { id: 'evaluaciones', label: 'Evaluaciones' },
  { id: 'stats', label: 'Stats' },
]

function DataRow({ label, value }: { label: string; value: string | null }) {
  if (!value) return null
  return (
    <div className="flex justify-between py-2 border-b border-gray-100 last:border-0">
      <span className="text-sm text-gray-500">{label}</span>
      <span className="text-sm text-gray-800 font-medium">{value}</span>
    </div>
  )
}

export function PlayerDetailPage() {
  const { teamId, playerId } = useParams<{ teamId: string; playerId: string }>()
  const navigate = useNavigate()
  const tId = Number(teamId)
  const pId = Number(playerId)

  const [player, setPlayer] = useState<Player | null>(null)
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState<Tab>('datos')
  const [errorMessage, setErrorMessage] = useState('')
  const isAdmin = useAuthStore((s) => s.isAdmin())

  useEffect(() => {
    setErrorMessage('')
    getPlayers(tId)
      .then((players) => setPlayer(players.find((p) => p.id === pId) ?? null))
      .catch((err) => {
        // The team-nested read is guarded by team-coach permission, so a
        // coach tapping a player from a team they don't coach (e.g. via the
        // club-wide roster) gets a 403 here rather than a genuine not-found.
        // The backend raises a bare HTTPException(status_code=403) with no
        // explicit detail, so Starlette fills detail with the status phrase
        // "Forbidden", which client.ts surfaces as `new Error('Forbidden')`.
        // We also match the old 'Error 403' fallback defensively in case a
        // future backend change ever omits detail entirely.
        const message = err instanceof Error ? err.message : ''
        if (message === 'Forbidden' || message === 'Error 403') {
          setErrorMessage('No tienes acceso a este jugador')
        } else {
          setErrorMessage('Error al cargar el jugador')
        }
      })
      .finally(() => setLoading(false))
  }, [tId, pId])

  if (loading) return <div className="p-4 text-center text-gray-500">Cargando...</div>
  if (errorMessage) return <div className="p-4 text-center text-red-500">{errorMessage}</div>
  if (!player) return <div className="p-4 text-center text-red-500">Jugador no encontrado</div>

  return (
    <div className="p-4 max-w-lg mx-auto space-y-4">
      <div className="flex items-center gap-3">
        <button onClick={() => navigate(`/teams/${tId}`)} className="text-blue-600 text-lg">←</button>
        <div className="w-12 h-12 rounded-full overflow-hidden flex-shrink-0">
          {player.photo_url
            ? <img src={mediaUrl(player.photo_url) ?? undefined} alt={player.name} className="w-full h-full object-cover" />
            : <div className="w-12 h-12 rounded-full bg-blue-600 flex items-center justify-center text-white font-bold">{player.number}</div>
          }
        </div>
        <div className="flex-1 min-w-0">
          <h1 className="text-xl font-bold text-gray-900 truncate">{player.name}</h1>
          <p className="text-sm text-gray-500">#{player.number}{player.position ? ` · ${player.position}` : ''}</p>
        </div>
        <Link
          to={`/teams/${tId}/players/${pId}/edit`}
          className="text-blue-600 text-sm font-medium whitespace-nowrap"
        >
          ✎ Editar datos básicos
        </Link>
      </div>

      <div className="flex border-b border-gray-200">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`flex-1 py-2 text-sm font-medium ${tab === t.id ? 'text-blue-600 border-b-2 border-blue-600' : 'text-gray-500'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'datos' && (
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <DataRow label="Fecha de nacimiento" value={player.birthdate} />
          <DataRow label="DNI" value={player.dni} />
          <DataRow label="Teléfono" value={player.phone} />
          <DataRow label="Email" value={player.email} />
          <DataRow label="Dirección" value={player.address} />
          <DataRow label="Nombre del padre" value={player.father_name} />
          <DataRow label="Teléfono del padre" value={player.father_phone} />
          <DataRow label="Email del padre" value={player.father_email} />
          <DataRow label="Nombre de la madre" value={player.mother_name} />
          <DataRow label="Teléfono de la madre" value={player.mother_phone} />
          <DataRow label="Email de la madre" value={player.mother_email} />
        </div>
      )}

      {tab === 'equipo' && (
        <PlayerTeamHistoryPanel
          playerId={pId}
          isAdmin={isAdmin}
          currentTeamId={tId}
          onTransferred={(newTeamId) => navigate(`/teams/${newTeamId}/players/${pId}`, { replace: true })}
        />
      )}

      {tab === 'mediciones' && <PlayerMeasurementsPanel teamId={tId} playerId={pId} />}
      {tab === 'evaluaciones' && <PlayerEvaluationsPanel teamId={tId} playerId={pId} />}
      {tab === 'stats' && <PlayerStatsPanel teamId={tId} playerId={pId} />}
    </div>
  )
}
