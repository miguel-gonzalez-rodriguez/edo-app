import { useEffect, useState } from 'react'
import { useParams, useNavigate, useSearchParams } from 'react-router-dom'
import {
  getSession,
  addExerciseToSession,
  removeExerciseFromSession,
  type TrainingSession,
} from '../api/training'
import { getExercises, type Exercise, CATEGORY_LABELS } from '../api/exercises'

export function SessionDetailPage() {
  const { sessionId } = useParams<{ sessionId: string }>()
  const [searchParams] = useSearchParams()
  const teamId = Number(searchParams.get('team'))
  const navigate = useNavigate()

  const [session, setSession] = useState<TrainingSession | null>(null)
  const [loading, setLoading] = useState(true)
  const [showPicker, setShowPicker] = useState(false)
  const [exercises, setExercises] = useState<Exercise[]>([])
  const [adding, setAdding] = useState<number | null>(null)

  useEffect(() => {
    getSession(teamId, Number(sessionId))
      .then(setSession)
      .finally(() => setLoading(false))
  }, [teamId, sessionId])

  async function openPicker() {
    const all = await getExercises()
    setExercises(all)
    setShowPicker(true)
  }

  async function handleAddExercise(exerciseId: number) {
    setAdding(exerciseId)
    const updated = await addExerciseToSession(teamId, Number(sessionId), exerciseId)
    setSession(updated)
    setShowPicker(false)
    setAdding(null)
  }

  async function handleRemoveExercise(seId: number) {
    const updated = await removeExerciseFromSession(teamId, Number(sessionId), seId)
    setSession(updated)
  }

  if (loading) return <div className="p-4 text-center text-gray-400">Cargando...</div>
  if (!session) return <div className="p-4 text-center text-red-500">Sesión no encontrada</div>

  const dateLabel = new Date(session.date + 'T00:00:00').toLocaleDateString('es-ES', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  })

  return (
    <div className="p-4">
      <div className="flex items-center gap-3 mb-2">
        <button onClick={() => navigate('/training')} className="text-blue-600 text-lg">←</button>
        <div className="flex-1">
          <h1 className="text-lg font-bold text-gray-900 capitalize">{dateLabel}</h1>
          <p className="text-sm text-gray-500">
            {session.duration_min ? `${session.duration_min} min` : ''}
          </p>
        </div>
      </div>

      {session.objectives && (
        <div className="bg-blue-50 rounded-xl p-3 mb-4 text-sm text-blue-800">
          <span className="font-semibold">Objetivos:</span> {session.objectives}
        </div>
      )}

      <button
        onClick={() => navigate(`/training/sessions/${sessionId}/attendance?team=${teamId}`)}
        className="w-full bg-green-600 text-white rounded-xl py-3 font-semibold text-sm mb-4"
      >
        ✓ Pasar lista de asistencia
      </button>

      <div className="flex items-center justify-between mb-3">
        <h2 className="font-semibold text-gray-700">Ejercicios ({session.exercises.length})</h2>
        <button
          onClick={openPicker}
          className="text-blue-600 text-sm font-medium"
        >
          + Añadir
        </button>
      </div>

      <div className="space-y-2">
        {session.exercises.map((se, idx) => (
          <div key={se.id} className="bg-white rounded-xl p-3 flex items-center gap-3 shadow-sm border border-gray-100">
            <span className="w-6 h-6 rounded-full bg-gray-100 flex items-center justify-center text-xs font-bold text-gray-500 flex-shrink-0">
              {idx + 1}
            </span>
            <div className="flex-1 min-w-0">
              <p className="font-medium text-gray-900 truncate">{se.exercise.name}</p>
              <p className="text-xs text-gray-500">{CATEGORY_LABELS[se.exercise.category]}</p>
            </div>
            <button
              onClick={() => handleRemoveExercise(se.id)}
              className="text-gray-400 text-lg px-1"
            >
              ×
            </button>
          </div>
        ))}
        {session.exercises.length === 0 && (
          <p className="text-center text-gray-400 py-4 text-sm">Añade ejercicios a esta sesión</p>
        )}
      </div>

      {/* Exercise picker bottom sheet */}
      {showPicker && (
        <div className="fixed inset-0 z-40 flex flex-col">
          <div className="flex-1 bg-black/40" onClick={() => setShowPicker(false)} />
          <div className="bg-white rounded-t-2xl max-h-[70vh] flex flex-col">
            <div className="flex items-center justify-between p-4 border-b border-gray-100">
              <h3 className="font-semibold text-gray-900">Añadir ejercicio</h3>
              <button onClick={() => setShowPicker(false)} className="text-gray-400 text-xl">×</button>
            </div>
            <div className="overflow-y-auto flex-1 p-4 space-y-2">
              {exercises.map((ex) => (
                <button
                  key={ex.id}
                  onClick={() => handleAddExercise(ex.id)}
                  disabled={adding === ex.id}
                  className="w-full bg-gray-50 rounded-xl p-3 text-left flex items-center justify-between border border-gray-100 disabled:opacity-50"
                >
                  <div>
                    <p className="font-medium text-gray-900 text-sm">{ex.name}</p>
                    <p className="text-xs text-gray-500">{CATEGORY_LABELS[ex.category]}</p>
                  </div>
                  <span className="text-blue-600 text-lg">+</span>
                </button>
              ))}
              {exercises.length === 0 && (
                <p className="text-center text-gray-400 py-4">No hay ejercicios disponibles</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
