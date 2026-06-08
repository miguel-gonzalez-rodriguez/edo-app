import { useEffect, useState } from 'react'
import { useParams, useNavigate, useSearchParams } from 'react-router-dom'
import {
  getSession,
  addExerciseToSession,
  removeExerciseFromSession,
  reorderExercises,
  type TrainingSession,
  type SessionExercise,
} from '../api/training'
import { getExercises, type Exercise, type ExerciseCategory, CATEGORY_LABELS } from '../api/exercises'
import { getConcepts, type Concept } from '../api/concepts'
import { useAuthStore } from '../store/auth'

const CATEGORIES = Object.keys(CATEGORY_LABELS) as ExerciseCategory[]

export function SessionDetailPage() {
  const { sessionId } = useParams<{ sessionId: string }>()
  const [searchParams] = useSearchParams()
  const teamId = Number(searchParams.get('team'))
  const navigate = useNavigate()
  const user = useAuthStore((s) => s.user)

  const [session, setSession] = useState<TrainingSession | null>(null)
  const [loading, setLoading] = useState(true)
  const [showPicker, setShowPicker] = useState(false)
  const [exercises, setExercises] = useState<Exercise[]>([])
  const [adding, setAdding] = useState<number | null>(null)
  const [draggedId, setDraggedId] = useState<number | null>(null)
  const [dragOverId, setDragOverId] = useState<number | null>(null)

  const [pickerCategory, setPickerCategory] = useState<ExerciseCategory | ''>('')
  const [pickerConceptId, setPickerConceptId] = useState<number | null>(null)
  const [pickerScope, setPickerScope] = useState<'all' | 'mine' | 'shared'>('all')
  const [concepts, setConcepts] = useState<Concept[]>([])

  useEffect(() => {
    getSession(teamId, Number(sessionId))
      .then(setSession)
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [teamId, sessionId])

  useEffect(() => {
    if (!showPicker) return
    let cancelled = false
    getExercises({
      category: pickerCategory || undefined,
      concept_id: pickerConceptId ?? undefined,
    }).then((data) => {
      if (!cancelled) setExercises(data)
    }).catch(() => {})
    return () => { cancelled = true }
  }, [showPicker, pickerCategory, pickerConceptId])

  function openPicker() {
    if (concepts.length === 0) {
      getConcepts().then(setConcepts).catch(() => {})
    }
    setShowPicker(true)
  }

  async function handleAddExercise(exerciseId: number) {
    setAdding(exerciseId)
    try {
      const updated = await addExerciseToSession(teamId, Number(sessionId), exerciseId)
      setSession(updated)
      setShowPicker(false)
    } catch {
      // keep picker open; adding state cleared by finally
    } finally {
      setAdding(null)
    }
  }

  async function handleRemoveExercise(seId: number) {
    const updated = await removeExerciseFromSession(teamId, Number(sessionId), seId)
    setSession(updated)
  }

  function handleDragStart(se: SessionExercise) {
    setDraggedId(se.id)
  }

  function handleDragOver(e: React.DragEvent, se: SessionExercise) {
    e.preventDefault()
    if (draggedId !== se.id) setDragOverId(se.id)
  }

  async function handleDrop(targetId: number) {
    if (!session || draggedId === null || draggedId === targetId) {
      setDraggedId(null)
      setDragOverId(null)
      return
    }
    const originalSession = session
    const sorted = [...session.exercises].sort((a, b) => a.order - b.order)
    const fromIdx = sorted.findIndex((s) => s.id === draggedId)
    const toIdx = sorted.findIndex((s) => s.id === targetId)
    const reordered = [...sorted]
    const [moved] = reordered.splice(fromIdx, 1)
    reordered.splice(toIdx, 0, moved)
    const newOrder = reordered.map((s) => s.id)
    setSession({ ...session, exercises: reordered.map((s, i) => ({ ...s, order: i })) })
    setDraggedId(null)
    setDragOverId(null)
    try {
      const updated = await reorderExercises(teamId, Number(sessionId), newOrder)
      setSession(updated)
    } catch {
      setSession(originalSession)
    }
  }

  const filteredExercises = exercises.filter((ex) => {
    if (pickerScope === 'mine') return ex.owner_id === user?.id
    if (pickerScope === 'shared') return ex.owner_id === null
    return true
  })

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
        {[...session.exercises].sort((a, b) => a.order - b.order).map((se, idx) => (
          <div
            key={se.id}
            draggable
            onDragStart={() => handleDragStart(se)}
            onDragOver={(e) => handleDragOver(e, se)}
            onDrop={() => handleDrop(se.id)}
            onDragEnd={() => { setDraggedId(null); setDragOverId(null) }}
            className={`bg-white rounded-xl p-3 flex items-center gap-3 shadow-sm border transition-all cursor-grab active:cursor-grabbing ${
              dragOverId === se.id ? 'border-blue-400 bg-blue-50 scale-[1.02]' : 'border-gray-100'
            } ${draggedId === se.id ? 'opacity-40' : ''}`}
          >
            <span className="text-gray-300 text-sm select-none flex-shrink-0">⠿</span>
            <span className="w-5 h-5 rounded-full bg-gray-100 flex items-center justify-center text-xs font-bold text-gray-500 flex-shrink-0">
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

      {showPicker && (
        <div className="fixed inset-0 z-40 flex flex-col">
          <div className="flex-1 bg-black/40" onClick={() => setShowPicker(false)} />
          <div className="bg-white rounded-t-2xl max-h-[80vh] flex flex-col">
            <div className="flex items-center justify-between p-4 border-b border-gray-100">
              <h3 className="font-semibold text-gray-900">Añadir ejercicio</h3>
              <button onClick={() => setShowPicker(false)} className="text-gray-400 text-xl">×</button>
            </div>

            <div className="flex gap-2 px-4 pt-3 pb-1">
              {(['all', 'mine', 'shared'] as const).map((s) => (
                <button
                  key={s}
                  onClick={() => setPickerScope(s)}
                  className={`px-3 py-1.5 rounded-full text-sm font-medium ${
                    pickerScope === s ? 'bg-slate-800 text-white' : 'bg-gray-100 text-gray-700'
                  }`}
                >
                  {s === 'all' ? 'Todos' : s === 'mine' ? 'Míos' : 'Compartidos'}
                </button>
              ))}
            </div>

            <div className="flex gap-2 overflow-x-auto px-4 py-1">
              <button
                onClick={() => setPickerCategory('')}
                className={`flex-shrink-0 px-3 py-1.5 rounded-full text-sm font-medium ${
                  pickerCategory === '' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700'
                }`}
              >
                Todas
              </button>
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setPickerCategory(cat === pickerCategory ? '' : cat)}
                  className={`flex-shrink-0 px-3 py-1.5 rounded-full text-sm font-medium ${
                    pickerCategory === cat ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700'
                  }`}
                >
                  {CATEGORY_LABELS[cat]}
                </button>
              ))}
            </div>

            {concepts.length > 0 && (
              <div className="flex gap-2 overflow-x-auto px-4 py-1">
                {concepts.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => setPickerConceptId(pickerConceptId === c.id ? null : c.id)}
                    className={`flex-shrink-0 px-3 py-1.5 rounded-full text-xs font-medium border ${
                      pickerConceptId === c.id
                        ? 'bg-green-600 text-white border-green-600'
                        : 'bg-white text-gray-600 border-gray-300'
                    }`}
                  >
                    {c.name}
                  </button>
                ))}
              </div>
            )}

            <div className="overflow-y-auto flex-1 p-4 space-y-2">
              {filteredExercises.map((ex) => (
                <button
                  key={ex.id}
                  onClick={() => handleAddExercise(ex.id)}
                  disabled={adding === ex.id}
                  aria-label={ex.name}
                  className="w-full bg-gray-50 rounded-xl p-3 text-left flex items-center justify-between border border-gray-100 disabled:opacity-50"
                >
                  <p className="font-medium text-gray-900 text-sm">{ex.name}</p>
                  <span className="text-blue-600 text-lg">+</span>
                </button>
              ))}
              {filteredExercises.length === 0 && (
                <p className="text-center text-gray-400 py-4">No hay ejercicios con estos filtros</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
