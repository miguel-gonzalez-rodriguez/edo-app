import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import {
  getEvaluations, createEvaluation, updateEvaluation, deleteEvaluation,
  type PlayerEvaluation,
} from '../api/players'

interface Props {
  teamId: number
  playerId: number
}

function todayISO() {
  return new Date().toISOString().slice(0, 10)
}

export function PlayerEvaluationsPanel({ teamId, playerId }: Props) {
  const [evaluations, setEvaluations] = useState<PlayerEvaluation[]>([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [date, setDate] = useState(todayISO())
  const [score, setScore] = useState(0)
  const [notes, setNotes] = useState('')

  const load = () => getEvaluations(teamId, playerId).then(setEvaluations).finally(() => setLoading(false))

  useEffect(() => { load() }, [teamId, playerId])

  function resetForm() {
    setDate(todayISO()); setScore(0); setNotes('')
    setEditingId(null)
    setShowForm(false)
  }

  function startEdit(ev: PlayerEvaluation) {
    setDate(ev.date)
    setScore(ev.score)
    setNotes(ev.notes ?? '')
    setEditingId(ev.id)
    setShowForm(true)
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (score < 1) return
    const payload = { date, score, ...(notes && { notes }) }
    if (editingId != null) {
      await updateEvaluation(teamId, playerId, editingId, payload)
    } else {
      await createEvaluation(teamId, playerId, payload)
    }
    resetForm()
    setLoading(true)
    await load()
  }

  async function handleDelete(id: number) {
    await deleteEvaluation(teamId, playerId, id)
    load()
  }

  if (loading) return <div className="text-slate-400 text-sm text-center py-8">Cargando…</div>

  return (
    <div className="space-y-4">
      <button
        onClick={() => (showForm ? resetForm() : setShowForm(true))}
        className="w-full bg-blue-600 text-white rounded-lg py-2.5 font-medium text-sm"
      >
        {showForm ? 'Cancelar' : '+ Añadir evaluación'}
      </button>

      {showForm && (
        <form onSubmit={handleSubmit} className="bg-white border border-gray-200 rounded-xl p-4 space-y-3">
          <div>
            <label htmlFor="evaluation-date" className="block text-sm font-medium text-gray-700 mb-1">Fecha</label>
            <input id="evaluation-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" />
          </div>
          <div>
            <p className="block text-sm font-medium text-gray-700 mb-1">Puntuación</p>
            <div className="flex gap-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  type="button"
                  key={n}
                  aria-label={`Puntuación ${n}`}
                  onClick={() => setScore(n)}
                  className={`w-9 h-9 rounded-lg text-sm font-semibold ${score >= n ? 'bg-yellow-400 text-white' : 'bg-gray-100 text-gray-500'}`}
                >
                  ★
                </button>
              ))}
            </div>
          </div>
          <div>
            <label htmlFor="evaluation-notes" className="block text-sm font-medium text-gray-700 mb-1">Notas</label>
            <textarea id="evaluation-notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={3}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" />
          </div>
          <button type="submit" disabled={score < 1} className="w-full bg-blue-600 text-white rounded-lg py-2 font-medium text-sm disabled:opacity-50">
            Guardar
          </button>
        </form>
      )}

      <div className="space-y-2">
        {evaluations.map((ev) => (
          <div key={ev.id} data-testid="evaluation-row" className="bg-white rounded-xl border border-gray-200 p-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-800">{ev.date}</p>
                <p className="text-yellow-500 text-sm">{'★'.repeat(ev.score)}{'☆'.repeat(5 - ev.score)}</p>
              </div>
              <div className="flex gap-1">
                <button
                  onClick={() => startEdit(ev)}
                  aria-label={`Editar evaluación del ${ev.date}`}
                  className="text-blue-500 text-xs px-2 py-1"
                >
                  ✎
                </button>
                <button
                  onClick={() => handleDelete(ev.id)}
                  aria-label={`Eliminar evaluación del ${ev.date}`}
                  className="text-red-400 text-xs px-2 py-1"
                >
                  ✕
                </button>
              </div>
            </div>
            {ev.notes && <p className="text-sm text-gray-600 mt-1">{ev.notes}</p>}
          </div>
        ))}
        {evaluations.length === 0 && (
          <p className="text-center text-gray-400 py-6">Sin evaluaciones registradas</p>
        )}
      </div>
    </div>
  )
}
