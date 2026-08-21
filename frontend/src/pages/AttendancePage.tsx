import { useEffect, useState } from 'react'
import { useParams, useNavigate, useSearchParams } from 'react-router-dom'
import {
  getAttendance, saveAttendance, addGuestAttendance, removeAttendance,
  type AttendanceRecord,
} from '../api/training'
import type { PlayerSearchResult } from '../api/players'
import { GuestPlayerSearch } from '../components/GuestPlayerSearch'
import { useOfflineStore } from '../store/offline'

export function AttendancePage() {
  const { sessionId } = useParams<{ sessionId: string }>()
  const [searchParams] = useSearchParams()
  const teamId = Number(searchParams.get('team'))
  const navigate = useNavigate()

  const [records, setRecords] = useState<AttendanceRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [showSearch, setShowSearch] = useState(false)
  const [addingGuest, setAddingGuest] = useState(false)
  const [guestTeamNames, setGuestTeamNames] = useState<Record<number, string>>({})
  const { queue } = useOfflineStore()

  useEffect(() => {
    getAttendance(teamId, Number(sessionId))
      .then(setRecords)
      .finally(() => setLoading(false))
  }, [teamId, sessionId])

  function toggle(playerId: number) {
    setRecords((prev) =>
      prev.map((r) => (r.player_id === playerId ? { ...r, present: !r.present } : r))
    )
  }

  async function handleAddGuest(player: PlayerSearchResult) {
    setAddingGuest(true)
    try {
      const updated = await addGuestAttendance(teamId, Number(sessionId), player.id)
      setRecords((prev) =>
        updated.map((u) => {
          const local = prev.find((r) => r.player_id === u.player_id)
          return local ? { ...u, present: local.present } : u
        })
      )
      if (player.team_name) {
        setGuestTeamNames((prev) => ({ ...prev, [player.id]: player.team_name }))
      }
      setShowSearch(false)
    } catch {
      alert('Error al añadir el invitado. Inténtalo de nuevo.')
    } finally {
      setAddingGuest(false)
    }
  }

  async function handleRemoveGuest(playerId: number) {
    try {
      await removeAttendance(teamId, Number(sessionId), playerId)
      setRecords((prev) => prev.filter((r) => r.player_id !== playerId))
    } catch {
      alert('Error al quitar al invitado. Inténtalo de nuevo.')
    }
  }

  async function handleSave() {
    setSaving(true)
    const data = records.map((r) => ({ player_id: r.player_id, present: r.present }))

    if (!navigator.onLine) {
      queue({ teamId, sessionId: Number(sessionId), records: data })
      setSaving(false)
      navigate(-1)
      return
    }

    try {
      await saveAttendance(teamId, Number(sessionId), data)
      navigate(-1)
    } catch {
      alert('Error al guardar. Inténtalo de nuevo.')
    } finally {
      setSaving(false)
    }
  }

  const teamRecords = records.filter((r) => r.player_team_id === teamId)
  const guestRecords = records.filter((r) => r.player_team_id !== teamId)
  const presentCount = records.filter((r) => r.present).length
  const isOnline = navigator.onLine

  function renderRow(r: AttendanceRecord, isGuest: boolean) {
    return (
      <div
        key={r.player_id}
        className={`w-full rounded-xl p-4 flex items-center gap-3 border-2 transition-colors ${
          r.present ? 'bg-green-50 border-green-400' : 'bg-white border-gray-200'
        }`}
      >
        <button onClick={() => toggle(r.player_id)} className="flex items-center gap-3 flex-1 text-left">
          <div className={`w-8 h-8 rounded-full flex items-center justify-center text-lg flex-shrink-0 ${
            r.present ? 'bg-green-500 text-white' : 'bg-gray-200 text-gray-400'
          }`}>
            {r.present ? '✓' : '○'}
          </div>
          <span className={`font-medium text-base ${r.present ? 'text-green-800' : 'text-gray-600'}`}>
            {r.player_name}
            {isGuest && guestTeamNames[r.player_id] ? ` (${guestTeamNames[r.player_id]})` : ''}
          </span>
        </button>
        {isGuest && (
          <button
            onClick={() => handleRemoveGuest(r.player_id)}
            aria-label={`Quitar a ${r.player_name}`}
            className="text-red-400 text-sm px-2 py-1"
          >
            ✕
          </button>
        )}
      </div>
    )
  }

  if (loading) return <div className="p-4 text-center text-gray-400">Cargando...</div>

  return (
    <div className="p-4">
      <div className="flex items-center gap-3 mb-4">
        <button onClick={() => navigate(-1)} className="text-blue-600 text-lg">←</button>
        <div>
          <h1 className="text-xl font-bold text-gray-900">Asistencia</h1>
          <p className="text-sm text-gray-500">
            {presentCount} / {records.length} presentes
          </p>
        </div>
      </div>

      {!isOnline && (
        <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-3 mb-4 text-sm text-yellow-800">
          ⚡ Sin conexión — la lista se guardará al reconectar
        </div>
      )}

      <div className="space-y-2 mb-4">
        <h2 className="text-sm font-semibold text-gray-700">Jugadores del equipo</h2>
        {teamRecords.map((r) => renderRow(r, false))}
        {teamRecords.length === 0 && (
          <p className="text-center text-gray-400 py-8">No hay jugadores activos en este equipo</p>
        )}
      </div>

      {guestRecords.length > 0 && (
        <div className="space-y-2 mb-4">
          <h2 className="text-sm font-semibold text-gray-700">Invitados</h2>
          {guestRecords.map((r) => renderRow(r, true))}
        </div>
      )}

      <div className="mb-6">
        {showSearch ? (
          <div className="bg-gray-50 border border-gray-200 rounded-xl p-3 space-y-2">
            <GuestPlayerSearch
              onSelect={handleAddGuest}
              excludeIds={records.map((r) => r.player_id)}
            />
            <button onClick={() => setShowSearch(false)} className="text-sm text-gray-500">
              Cancelar
            </button>
            {addingGuest && <p className="text-xs text-gray-400">Añadiendo…</p>}
          </div>
        ) : (
          <button
            onClick={() => setShowSearch(true)}
            disabled={!isOnline}
            className="w-full border-2 border-dashed border-gray-300 text-gray-500 rounded-xl py-3 text-sm font-medium disabled:opacity-50"
          >
            + Añadir invitado
          </button>
        )}
      </div>

      <button
        onClick={handleSave}
        disabled={saving || records.length === 0}
        className="w-full bg-blue-600 text-white rounded-lg py-3 font-semibold text-base disabled:opacity-50"
      >
        {saving ? 'Guardando...' : 'Guardar lista'}
      </button>
    </div>
  )
}
