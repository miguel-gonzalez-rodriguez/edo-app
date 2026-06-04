import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getTeams, createTeam, type Team, type TeamCreate } from '../api/teams'
import { useAuthStore } from '../store/auth'

export function TeamsPage() {
  const [teams, setTeams] = useState<Team[]>([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const isAdmin = useAuthStore((s) => s.isAdmin())
  const navigate = useNavigate()

  useEffect(() => {
    getTeams().then(setTeams).finally(() => setLoading(false))
  }, [])

  async function handleCreate(data: TeamCreate) {
    const team = await createTeam(data)
    setTeams((prev) => [...prev, team])
    setShowForm(false)
  }

  if (loading) return <div className="p-4 text-center text-gray-500">Cargando equipos...</div>

  return (
    <div className="p-4">
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-xl font-bold text-gray-900">Equipos</h1>
        {isAdmin && (
          <button
            onClick={() => setShowForm(true)}
            className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium"
          >
            + Nuevo equipo
          </button>
        )}
      </div>

      {showForm && <TeamForm onSubmit={handleCreate} onCancel={() => setShowForm(false)} />}

      <div className="space-y-3">
        {teams.map((team) => (
          <button
            key={team.id}
            onClick={() => navigate(`/teams/${team.id}`)}
            className="w-full bg-white rounded-xl p-4 text-left shadow-sm border border-gray-100 flex items-center justify-between"
          >
            <div>
              <p className="font-semibold text-gray-900">{team.name}</p>
              <p className="text-sm text-gray-500">
                {team.category} · {team.gender} · {team.season}
              </p>
            </div>
            <span className="text-gray-400">›</span>
          </button>
        ))}
        {teams.length === 0 && (
          <p className="text-center text-gray-400 py-8">No hay equipos todavía</p>
        )}
      </div>
    </div>
  )
}

function TeamForm({ onSubmit, onCancel }: { onSubmit: (d: TeamCreate) => void; onCancel: () => void }) {
  const [name, setName] = useState('')
  const [category, setCategory] = useState('')
  const [gender, setGender] = useState<'masculino' | 'femenino'>('masculino')
  const [season, setSeason] = useState('2024-25')

  return (
    <div className="bg-white rounded-xl p-4 mb-4 shadow-sm border border-blue-200 space-y-3">
      <h2 className="font-semibold text-gray-900">Nuevo equipo</h2>
      <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nombre del equipo"
        className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" />
      <input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Categoría (cadete, infantil...)"
        className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" />
      <div className="flex gap-2">
        {(['masculino', 'femenino'] as const).map((g) => (
          <button key={g} onClick={() => setGender(g)}
            className={`flex-1 py-2 rounded-lg text-sm font-medium ${gender === g ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700'}`}>
            {g}
          </button>
        ))}
      </div>
      <input value={season} onChange={(e) => setSeason(e.target.value)} placeholder="Temporada (2024-25)"
        className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" />
      <div className="flex gap-2">
        <button onClick={onCancel} className="flex-1 py-2 rounded-lg bg-gray-100 text-gray-700 text-sm font-medium">Cancelar</button>
        <button onClick={() => onSubmit({ name, category, gender, season })}
          disabled={!name || !category}
          className="flex-1 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium disabled:opacity-50">
          Crear equipo
        </button>
      </div>
    </div>
  )
}
