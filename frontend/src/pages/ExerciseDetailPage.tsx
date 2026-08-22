import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import {
  getExercise,
  createExercise,
  updateExercise,
  deleteExercise,
  uploadImage,
  deleteImage,
  type Exercise,
  type ExerciseCategory,
  CATEGORY_LABELS,
} from '../api/exercises'
import { getConcepts, type Concept } from '../api/concepts'
import { mediaUrl } from '../api/client'
import { useAuthStore } from '../store/auth'

const CATEGORIES = Object.keys(CATEGORY_LABELS) as ExerciseCategory[]

export function ExerciseDetailPage() {
  const { exerciseId } = useParams<{ exerciseId: string }>()
  const navigate = useNavigate()
  const isNew = exerciseId === 'new'
  const user = useAuthStore((s) => s.user)

  const [exercise, setExercise] = useState<Exercise | null>(null)
  const [concepts, setConcepts] = useState<Concept[]>([])
  const [loading, setLoading] = useState(!isNew)
  const [editing, setEditing] = useState(isNew)

  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [durationMin, setDurationMin] = useState('')
  const [category, setCategory] = useState<ExerciseCategory>('tecnica')
  const [selectedConceptIds, setSelectedConceptIds] = useState<number[]>([])
  const [isShared, setIsShared] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [uploading, setUploading] = useState(false)

  useEffect(() => {
    getConcepts().then(setConcepts)
    if (!isNew) {
      getExercise(Number(exerciseId))
        .then((ex) => {
          setExercise(ex)
          setName(ex.name)
          setDescription(ex.description ?? '')
          setDurationMin(ex.duration_min ? String(ex.duration_min) : '')
          setCategory(ex.category)
          setSelectedConceptIds(ex.concepts.map((c) => c.id))
          setIsShared(ex.owner_id === null)
        })
        .finally(() => setLoading(false))
    }
  }, [exerciseId, isNew])

  const canEdit =
    user?.role === 'admin' ||
    (exercise ? exercise.owner_id === user?.id : true)

  async function handleSave() {
    setSaving(true)
    setError('')
    try {
      const payload = {
        name,
        category,
        description: description || undefined,
        duration_min: durationMin ? Number(durationMin) : undefined,
        concept_ids: selectedConceptIds,
        is_shared: isShared,
      }
      if (isNew) {
        await createExercise(payload)
        navigate('/exercises')
      } else {
        const updated = await updateExercise(Number(exerciseId), payload)
        setExercise(updated)
        setEditing(false)
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error al guardar')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!window.confirm('¿Eliminar este ejercicio?')) return
    await deleteExercise(Number(exerciseId))
    navigate('/exercises')
  }

  function toggleConcept(id: number) {
    setSelectedConceptIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    )
  }

  if (loading) return <div className="p-4 text-center text-gray-400">Cargando...</div>

  return (
    <div className="p-4">
      <div className="flex items-center gap-3 mb-4">
        <button onClick={() => navigate('/exercises')} className="text-blue-600 text-lg">←</button>
        <h1 className="text-xl font-bold text-gray-900 flex-1">
          {isNew ? 'Nuevo ejercicio' : (editing ? 'Editar ejercicio' : exercise?.name)}
        </h1>
        {!isNew && canEdit && !editing && (
          <button onClick={() => setEditing(true)} className="text-blue-600 text-sm">Editar</button>
        )}
      </div>

      {editing ? (
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Nombre</label>
            <input value={name} onChange={(e) => setName(e.target.value)} required
              className="w-full border border-gray-300 rounded-lg px-3 py-3 text-base" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Categoría</label>
            <div className="flex flex-wrap gap-2">
              {CATEGORIES.map((cat) => (
                <button key={cat} type="button" onClick={() => setCategory(cat)}
                  className={`px-3 py-1.5 rounded-lg text-sm font-medium ${
                    category === cat ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700'
                  }`}>
                  {CATEGORY_LABELS[cat]}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Descripción</label>
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-base" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Duración (min)</label>
            <input type="number" value={durationMin} onChange={(e) => setDurationMin(e.target.value)}
              min={1} max={120}
              className="w-full border border-gray-300 rounded-lg px-3 py-3 text-base" />
          </div>
          {concepts.length > 0 && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Conceptos</label>
              <div className="flex flex-wrap gap-2">
                {concepts.map((c) => (
                  <button key={c.id} type="button" onClick={() => toggleConcept(c.id)}
                    className={`px-3 py-1.5 rounded-full text-sm font-medium border ${
                      selectedConceptIds.includes(c.id)
                        ? 'bg-green-600 text-white border-green-600'
                        : 'bg-white text-gray-600 border-gray-300'
                    }`}>
                    {c.name}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="flex items-center gap-3">
            <input type="checkbox" id="shared" checked={isShared}
              onChange={(e) => setIsShared(e.target.checked)}
              className="w-4 h-4" />
            <label htmlFor="shared" className="text-sm text-gray-700">
              Compartir con todos los entrenadores del club
            </label>
          </div>
          {error && <p className="text-red-600 text-sm">{error}</p>}
          <div className="flex gap-2">
            {!isNew && (
              <button onClick={() => setEditing(false)}
                className="flex-1 py-3 rounded-lg bg-gray-100 text-gray-700 font-medium">
                Cancelar
              </button>
            )}
            <button onClick={handleSave} disabled={!name || saving}
              className="flex-1 py-3 rounded-lg bg-blue-600 text-white font-semibold disabled:opacity-50">
              {saving ? 'Guardando...' : 'Guardar'}
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="bg-white rounded-xl p-4 shadow-sm border border-gray-100 space-y-3">
            <div className="flex gap-2 flex-wrap">
              <span className="text-xs bg-blue-100 text-blue-700 px-2 py-1 rounded-full">
                {CATEGORY_LABELS[exercise!.category]}
              </span>
              {exercise!.duration_min && (
                <span className="text-xs text-gray-500 bg-gray-100 px-2 py-1 rounded-full">
                  {exercise!.duration_min} min
                </span>
              )}
              {exercise!.owner_id === null && (
                <span className="text-xs bg-green-100 text-green-700 px-2 py-1 rounded-full">
                  Biblioteca del club
                </span>
              )}
            </div>
            {exercise!.description && (
              <p className="text-gray-700 text-sm">{exercise!.description}</p>
            )}
            {exercise!.concepts.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {exercise!.concepts.map((c) => (
                  <span key={c.id} className="text-xs text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full">
                    {c.name}
                  </span>
                ))}
              </div>
            )}
          </div>
          {(exercise!.images.length > 0 || canEdit) && (
            <div className="space-y-2">
              {exercise!.images.map((img) => (
                <div key={img.id} className="relative">
                  <img src={mediaUrl(img.url) ?? undefined} alt="Diagrama" className="w-full rounded-xl object-contain max-h-64 bg-gray-100" />
                  {canEdit && (
                    <button
                      onClick={async () => {
                        const updated = await deleteImage(exercise!.id, img.id)
                        setExercise(updated)
                      }}
                      className="absolute top-2 right-2 bg-red-500 text-white rounded-full w-6 h-6 text-xs flex items-center justify-center"
                    >
                      ×
                    </button>
                  )}
                </div>
              ))}
              {canEdit && (
                <label className={`flex items-center justify-center gap-2 w-full py-3 rounded-xl border-2 border-dashed border-gray-300 text-sm text-gray-500 cursor-pointer hover:border-blue-400 hover:text-blue-600 transition-colors ${uploading ? 'opacity-50 pointer-events-none' : ''}`}>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0]
                      if (!file) return
                      setUploading(true)
                      try {
                        const updated = await uploadImage(exercise!.id, file)
                        setExercise(updated)
                      } finally {
                        setUploading(false)
                        e.target.value = ''
                      }
                    }}
                  />
                  {uploading ? 'Subiendo…' : '+ Añadir imagen'}
                </label>
              )}
            </div>
          )}
          {canEdit && (
            <button onClick={handleDelete}
              className="w-full py-3 rounded-lg bg-red-50 text-red-600 font-medium text-sm border border-red-200">
              Eliminar ejercicio
            </button>
          )}
        </div>
      )}
    </div>
  )
}
