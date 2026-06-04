import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { createSession } from '../api/training'

export function NewSessionPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const teamId = Number(searchParams.get('team'))

  const today = new Date().toISOString().split('T')[0]
  const [date, setDate] = useState(today)
  const [durationMin, setDurationMin] = useState('90')
  const [objectives, setObjectives] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!teamId) { setError('Equipo no especificado'); return }
    setLoading(true)
    try {
      const session = await createSession(teamId, {
        date,
        duration_min: durationMin ? Number(durationMin) : undefined,
        objectives: objectives || undefined,
      })
      navigate(`/training/sessions/${session.id}?team=${teamId}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al crear sesión')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="p-4">
      <div className="flex items-center gap-3 mb-6">
        <button onClick={() => navigate('/training')} className="text-blue-600 text-lg">←</button>
        <h1 className="text-xl font-bold text-gray-900">Nueva sesión</h1>
      </div>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Fecha</label>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required
            className="w-full border border-gray-300 rounded-lg px-3 py-3 text-base" />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Duración (min)</label>
          <input type="number" value={durationMin} onChange={(e) => setDurationMin(e.target.value)}
            min={15} max={300}
            className="w-full border border-gray-300 rounded-lg px-3 py-3 text-base" />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Objetivos</label>
          <textarea value={objectives} onChange={(e) => setObjectives(e.target.value)} rows={3}
            placeholder="Trabajar el pase en movimiento, defensa en zona..."
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-base" />
        </div>
        {error && <p className="text-red-600 text-sm">{error}</p>}
        <button type="submit" disabled={loading}
          className="w-full bg-blue-600 text-white rounded-lg py-3 font-semibold text-base disabled:opacity-50">
          {loading ? 'Creando...' : 'Crear sesión'}
        </button>
      </form>
    </div>
  )
}
