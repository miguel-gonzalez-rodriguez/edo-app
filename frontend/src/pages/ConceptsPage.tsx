import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getConcepts, createConcept, deleteConcept, type Concept } from '../api/concepts'

export function ConceptsPage() {
  const navigate = useNavigate()
  const [concepts, setConcepts] = useState<Concept[]>([])
  const [loading, setLoading] = useState(true)
  const [newName, setNewName] = useState('')
  const [adding, setAdding] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    getConcepts().then((c) => { setConcepts(c); setLoading(false) })
  }, [])

  async function handleAdd() {
    const trimmed = newName.trim()
    if (!trimmed) return
    setAdding(true)
    setError(null)
    try {
      const created = await createConcept(trimmed)
      setConcepts((prev) => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)))
      setNewName('')
    } catch {
      setError('El concepto ya existe o no se pudo crear')
    } finally {
      setAdding(false)
    }
  }

  async function handleDelete(id: number) {
    await deleteConcept(id)
    setConcepts((prev) => prev.filter((c) => c.id !== id))
  }

  if (loading) return <div className="p-4 text-slate-500">Cargando…</div>

  return (
    <div className="p-4 max-w-lg mx-auto space-y-4">
      <div className="flex items-center gap-3">
        <button onClick={() => navigate(-1)} className="text-slate-500 text-lg">←</button>
        <h1 className="text-xl font-bold text-slate-800">Etiquetas de ejercicios</h1>
      </div>

      <div className="flex gap-2">
        <input
          value={newName}
          onChange={(e) => { setNewName(e.target.value); setError(null) }}
          onKeyDown={(e) => { if (e.key === 'Enter') handleAdd() }}
          placeholder="Nuevo concepto…"
          className="flex-1 border border-slate-300 rounded-lg px-3 py-2 text-sm"
        />
        <button
          onClick={handleAdd}
          disabled={adding || !newName.trim()}
          className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium disabled:opacity-50"
        >
          Añadir
        </button>
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <div className="bg-white rounded-xl shadow-sm border border-slate-100 divide-y divide-slate-50">
        {concepts.length === 0 && (
          <p className="p-4 text-slate-400 text-sm text-center">No hay etiquetas todavía</p>
        )}
        {concepts.map((concept) => (
          <div key={concept.id} className="flex items-center justify-between px-4 py-3">
            <span className="text-slate-800 text-sm">{concept.name}</span>
            <button
              onClick={() => handleDelete(concept.id)}
              className="text-slate-400 hover:text-red-500 text-sm font-medium transition-colors"
            >
              ×
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}
