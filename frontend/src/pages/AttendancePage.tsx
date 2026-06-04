import { useEffect, useState } from 'react'
import { useParams, useNavigate, useSearchParams } from 'react-router-dom'
import { getAttendance, saveAttendance, type AttendanceRecord } from '../api/training'
import { useOfflineStore } from '../store/offline'

export function AttendancePage() {
  const { sessionId } = useParams<{ sessionId: string }>()
  const [searchParams] = useSearchParams()
  const teamId = Number(searchParams.get('team'))
  const navigate = useNavigate()

  const [records, setRecords] = useState<AttendanceRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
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

  const presentCount = records.filter((r) => r.present).length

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

      {!navigator.onLine && (
        <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-3 mb-4 text-sm text-yellow-800">
          ⚡ Sin conexión — la lista se guardará al reconectar
        </div>
      )}

      <div className="space-y-2 mb-6">
        {records.map((r) => (
          <button
            key={r.player_id}
            onClick={() => toggle(r.player_id)}
            className={`w-full rounded-xl p-4 flex items-center gap-3 border-2 transition-colors ${
              r.present
                ? 'bg-green-50 border-green-400'
                : 'bg-white border-gray-200'
            }`}
          >
            <div className={`w-8 h-8 rounded-full flex items-center justify-center text-lg ${
              r.present ? 'bg-green-500 text-white' : 'bg-gray-200 text-gray-400'
            }`}>
              {r.present ? '✓' : '○'}
            </div>
            <span className={`font-medium text-base ${r.present ? 'text-green-800' : 'text-gray-600'}`}>
              Jugador #{r.player_id}
            </span>
          </button>
        ))}
        {records.length === 0 && (
          <p className="text-center text-gray-400 py-8">No hay jugadores activos en este equipo</p>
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
