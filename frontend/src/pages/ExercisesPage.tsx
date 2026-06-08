import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  getExercises,
  type Exercise,
  type ExerciseCategory,
  CATEGORY_LABELS,
} from '../api/exercises'
import { getConcepts, type Concept } from '../api/concepts'
import { useAuthStore } from '../store/auth'

const CATEGORIES = Object.keys(CATEGORY_LABELS) as ExerciseCategory[]

type ScopeFilter = 'all' | 'mine' | 'shared'

export function ExercisesPage() {
  const [exercises, setExercises] = useState<Exercise[]>([])
  const [concepts, setConcepts] = useState<Concept[]>([])
  const [category, setCategory] = useState<ExerciseCategory | ''>('')
  const [conceptId, setConceptId] = useState<number | null>(null)
  const [scope, setScope] = useState<ScopeFilter>('all')
  const [loading, setLoading] = useState(true)
  const navigate = useNavigate()
  const user = useAuthStore((s) => s.user)
  const isAdmin = useAuthStore((s) => s.isAdmin())

  useEffect(() => {
    getConcepts().then(setConcepts).catch(() => {})
  }, [])

  useEffect(() => {
    setLoading(true)
    getExercises({
      category: category || undefined,
      concept_id: conceptId ?? undefined,
    })
      .then(setExercises)
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [category, conceptId])

  const filtered = exercises.filter((ex) => {
    if (scope === 'mine') return ex.owner_id === user?.id
    if (scope === 'shared') return ex.owner_id === null
    return true
  })

  return (
    <div className="p-4">
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-xl font-bold text-gray-900">Ejercicios</h1>
        <button
          onClick={() => navigate('/exercises/new')}
          className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium"
        >
          + Nuevo
        </button>
      </div>

      {/* Scope tabs */}
      <div className="flex gap-2 mb-3">
        <button
          onClick={() => setScope('all')}
          className={`px-3 py-1.5 rounded-full text-sm font-medium ${
            scope === 'all' ? 'bg-slate-800 text-white' : 'bg-gray-100 text-gray-700'
          }`}
        >
          Todos
        </button>
        {!isAdmin && (
          <button
            onClick={() => setScope('mine')}
            className={`px-3 py-1.5 rounded-full text-sm font-medium ${
              scope === 'mine' ? 'bg-slate-800 text-white' : 'bg-gray-100 text-gray-700'
            }`}
          >
            Míos
          </button>
        )}
        <button
          onClick={() => setScope('shared')}
          className={`px-3 py-1.5 rounded-full text-sm font-medium ${
            scope === 'shared' ? 'bg-slate-800 text-white' : 'bg-gray-100 text-gray-700'
          }`}
        >
          Compartidos
        </button>
      </div>

      {/* Category filter */}
      <div className="flex gap-2 overflow-x-auto pb-2 mb-3">
        <button
          onClick={() => setCategory('')}
          className={`flex-shrink-0 px-3 py-1.5 rounded-full text-sm font-medium ${
            category === '' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700'
          }`}
        >
          Todas
        </button>
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            onClick={() => setCategory(cat === category ? '' : cat)}
            className={`flex-shrink-0 px-3 py-1.5 rounded-full text-sm font-medium ${
              category === cat ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700'
            }`}
          >
            {CATEGORY_LABELS[cat]}
          </button>
        ))}
      </div>

      {/* Concept filter */}
      {concepts.length > 0 && (
        <div className="flex gap-2 overflow-x-auto pb-2 mb-4">
          {concepts.map((c) => (
            <button
              key={c.id}
              onClick={() => setConceptId(conceptId === c.id ? null : c.id)}
              className={`flex-shrink-0 px-3 py-1.5 rounded-full text-xs font-medium border ${
                conceptId === c.id
                  ? 'bg-green-600 text-white border-green-600'
                  : 'bg-white text-gray-600 border-gray-300'
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <p className="text-center text-gray-400 py-8">Cargando...</p>
      ) : (
        <div className="space-y-2">
          {filtered.map((ex) => (
            <button
              key={ex.id}
              onClick={() => navigate(`/exercises/${ex.id}`)}
              className="w-full bg-white rounded-xl p-4 text-left shadow-sm border border-gray-100"
            >
              <div className="flex items-start justify-between">
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-gray-900 truncate">{ex.name}</p>
                  <div className="flex gap-2 mt-1 flex-wrap">
                    <span className="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full">
                      {CATEGORY_LABELS[ex.category]}
                    </span>
                    {ex.duration_min && (
                      <span className="text-xs text-gray-500">{ex.duration_min} min</span>
                    )}
                    {ex.owner_id === null && (
                      <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full">
                        Del club
                      </span>
                    )}
                    {ex.owner_id !== null && ex.owner_id === user?.id && (
                      <span className="text-xs bg-blue-100 text-blue-800 px-2 py-0.5 rounded-full">
                        Mío
                      </span>
                    )}
                    {isAdmin && ex.owner_id !== null && ex.owner_id !== user?.id && ex.owner_name && (
                      <span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">
                        {ex.owner_name}
                      </span>
                    )}
                  </div>
                  {ex.concepts.length > 0 && (
                    <div className="flex gap-1 mt-1 flex-wrap">
                      {ex.concepts.map((c) => (
                        <span key={c.id} className="text-xs text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full">
                          {c.name}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                <span className="text-gray-400 ml-2">›</span>
              </div>
            </button>
          ))}
          {filtered.length === 0 && (
            <p className="text-center text-gray-400 py-8">No hay ejercicios con estos filtros</p>
          )}
        </div>
      )}
    </div>
  )
}
