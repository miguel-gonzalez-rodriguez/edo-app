import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getUsers, createUser, updateUser, type User, type UserCreate } from '../api/users'
import { getTeams, assignCoach, removeCoach, type Team } from '../api/teams'

export function CoachesPage() {
  const navigate = useNavigate()
  const [coaches, setCoaches] = useState<User[]>([])
  const [teams, setTeams] = useState<Team[]>([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)

  useEffect(() => {
    Promise.all([getUsers(), getTeams()]).then(([c, t]) => {
      setCoaches(c)
      setTeams(t)
      setLoading(false)
    })
  }, [])

  async function reload() {
    const [c, t] = await Promise.all([getUsers(), getTeams()])
    setCoaches(c)
    setTeams(t)
  }

  async function handleCreate(data: UserCreate) {
    await createUser(data)
    setShowForm(false)
    reload()
  }

  async function handleToggleActive(coach: User) {
    await updateUser(coach.id, { is_active: !coach.is_active })
    reload()
  }

  async function handleAssign(teamId: number, coachId: number) {
    await assignCoach(teamId, coachId)
    reload()
  }

  async function handleUnassign(teamId: number, coachId: number) {
    await removeCoach(teamId, coachId)
    reload()
  }

  if (loading) return <div className="p-4 text-slate-500">Cargando…</div>

  return (
    <div className="p-4 max-w-lg mx-auto space-y-4">
      <div className="flex items-center gap-3">
        <button onClick={() => navigate(-1)} className="text-slate-500 text-lg">←</button>
        <h1 className="text-xl font-bold text-slate-800 flex-1">Entrenadores</h1>
        <button
          onClick={() => setShowForm(true)}
          className="bg-blue-600 text-white px-3 py-1.5 rounded-lg text-sm font-medium"
        >
          + Nuevo
        </button>
      </div>

      {showForm && (
        <CoachForm onSubmit={handleCreate} onCancel={() => setShowForm(false)} />
      )}

      <div className="space-y-3">
        {coaches.map((coach) => {
          const assignedTeams = teams.filter((t) =>
            t.coaches.some((c) => c.id === coach.id)
          )
          const unassignedTeams = teams.filter(
            (t) => !t.coaches.some((c) => c.id === coach.id)
          )
          return (
            <CoachCard
              key={coach.id}
              coach={coach}
              assignedTeams={assignedTeams}
              unassignedTeams={unassignedTeams}
              onToggleActive={() => handleToggleActive(coach)}
              onAssign={(teamId) => handleAssign(teamId, coach.id)}
              onUnassign={(teamId) => handleUnassign(teamId, coach.id)}
            />
          )
        })}
        {coaches.length === 0 && (
          <p className="text-center text-slate-400 py-8">No hay entrenadores todavía</p>
        )}
      </div>
    </div>
  )
}

interface CoachCardProps {
  coach: User
  assignedTeams: Team[]
  unassignedTeams: Team[]
  onToggleActive: () => void
  onAssign: (teamId: number) => void
  onUnassign: (teamId: number) => void
}

function CoachCard({ coach, assignedTeams, unassignedTeams, onToggleActive, onAssign, onUnassign }: CoachCardProps) {
  const [showAssign, setShowAssign] = useState(false)

  return (
    <div className={`bg-white rounded-xl p-4 shadow-sm border ${coach.is_active ? 'border-slate-100' : 'border-slate-200 opacity-70'}`}>
      <div className="flex items-start justify-between">
        <div>
          <p className="font-semibold text-slate-800">{coach.name}</p>
          <p className="text-sm text-slate-500">{coach.email}</p>
        </div>
        {!coach.is_active && (
          <span className="text-xs bg-slate-200 text-slate-600 px-2 py-0.5 rounded-full">Inactivo</span>
        )}
      </div>

      {assignedTeams.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {assignedTeams.map((t) => (
            <button
              key={t.id}
              onClick={() => onUnassign(t.id)}
              className="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full hover:bg-red-100 hover:text-red-700 transition-colors"
              title="Pulsa para desasignar"
            >
              {t.name} ×
            </button>
          ))}
        </div>
      )}

      <div className="mt-3 flex gap-2 flex-wrap">
        <button
          onClick={onToggleActive}
          className="text-xs px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
        >
          {coach.is_active ? 'Desactivar' : 'Activar'}
        </button>
        {unassignedTeams.length > 0 && (
          <div className="relative">
            <button
              onClick={() => setShowAssign((v) => !v)}
              className="text-xs px-3 py-1.5 rounded-lg border border-blue-200 text-blue-600 hover:bg-blue-50"
            >
              Asignar equipo ▾
            </button>
            {showAssign && (
              <div className="absolute left-0 mt-1 bg-white border border-slate-200 rounded-lg shadow-lg z-10 min-w-max">
                {unassignedTeams.map((t) => (
                  <button
                    key={t.id}
                    onClick={() => { onAssign(t.id); setShowAssign(false) }}
                    className="block w-full text-left px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
                  >
                    {t.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

function CoachForm({ onSubmit, onCancel }: { onSubmit: (d: UserCreate) => void; onCancel: () => void }) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  return (
    <div className="bg-white rounded-xl p-4 shadow-sm border border-blue-200 space-y-3">
      <h2 className="font-semibold text-slate-800">Nuevo entrenador</h2>
      <input
        value={name} onChange={(e) => setName(e.target.value)}
        placeholder="Nombre"
        className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
      />
      <input
        value={email} onChange={(e) => setEmail(e.target.value)}
        placeholder="Email" type="email"
        className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
      />
      <input
        value={password} onChange={(e) => setPassword(e.target.value)}
        placeholder="Contraseña" type="password"
        className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
      />
      <div className="flex gap-2">
        <button onClick={onCancel} className="flex-1 py-2 rounded-lg bg-slate-100 text-slate-700 text-sm font-medium">
          Cancelar
        </button>
        <button
          onClick={() => onSubmit({ name, email, password, role: 'coach' })}
          disabled={!name || !email || !password}
          className="flex-1 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium disabled:opacity-50"
        >
          Crear
        </button>
      </div>
    </div>
  )
}
