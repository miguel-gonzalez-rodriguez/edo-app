import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { createMatch } from '../api/matches'

export function NewMatchPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const teamId = Number(params.get('teamId'))

  const [opponent, setOpponent] = useState('')
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10))
  const [location, setLocation] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!opponent.trim()) { setError('El rival es obligatorio'); return }
    setSaving(true)
    setError('')
    try {
      const res = await createMatch(teamId, {
        opponent: opponent.trim(),
        date,
        location: location.trim() || undefined,
      })
      navigate(`/matches/${res.data.id}?teamId=${teamId}`)
    } catch {
      setError('Error al crear el partido')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="p-4 max-w-lg mx-auto">
      <div className="flex items-center gap-3 mb-6">
        <button onClick={() => navigate(-1)} className="text-slate-500 text-lg">←</button>
        <h1 className="text-xl font-bold text-slate-800">Nuevo partido</h1>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Rival *</label>
          <input
            type="text"
            value={opponent}
            onChange={(e) => setOpponent(e.target.value)}
            placeholder="CB Ejemplo"
            className="w-full border border-slate-300 rounded-lg p-3 text-sm"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Fecha *</label>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="w-full border border-slate-300 rounded-lg p-3 text-sm"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Sede (opcional)</label>
          <input
            type="text"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="Pabellón municipal"
            className="w-full border border-slate-300 rounded-lg p-3 text-sm"
          />
        </div>

        {error && <p className="text-red-600 text-sm">{error}</p>}

        <button
          type="submit"
          disabled={saving}
          className="w-full bg-blue-600 text-white py-3 rounded-xl font-semibold disabled:opacity-50"
        >
          {saving ? 'Guardando…' : 'Crear partido'}
        </button>
      </form>
    </div>
  )
}
