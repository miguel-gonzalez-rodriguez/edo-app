import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getSessions, type TrainingSession } from '../api/training'
import { getTeams, type Team } from '../api/teams'

export function TrainingPage() {
  const [teams, setTeams] = useState<Team[]>([])
  const [selectedTeamId, setSelectedTeamId] = useState<number | null>(null)
  const [sessions, setSessions] = useState<TrainingSession[]>([])
  const [loading, setLoading] = useState(true)
  const navigate = useNavigate()

  useEffect(() => {
    getTeams().then((ts) => {
      setTeams(ts)
      if (ts.length > 0) setSelectedTeamId(ts[0].id)
    })
  }, [])

  useEffect(() => {
    if (!selectedTeamId) return
    setLoading(true)
    getSessions(selectedTeamId)
      .then(setSessions)
      .finally(() => setLoading(false))
  }, [selectedTeamId])

  return (
    <div className="p-4">
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-xl font-bold text-gray-900">Entrenamientos</h1>
        {selectedTeamId && (
          <button
            onClick={() => navigate(`/training/new?team=${selectedTeamId}`)}
            className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium"
          >
            + Nueva sesión
          </button>
        )}
      </div>

      {teams.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-2 mb-3">
          {teams.map((t) => (
            <button
              key={t.id}
              onClick={() => setSelectedTeamId(t.id)}
              className={`flex-shrink-0 px-3 py-1.5 rounded-full text-sm font-medium ${
                selectedTeamId === t.id
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-100 text-gray-700'
              }`}
            >
              {t.name}
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <p className="text-center text-gray-400 py-8">Cargando...</p>
      ) : (
        <div className="space-y-2">
          {sessions.map((s) => (
            <button
              key={s.id}
              onClick={() => navigate(`/training/sessions/${s.id}?team=${selectedTeamId}`)}
              className="w-full bg-white rounded-xl p-4 text-left shadow-sm border border-gray-100 flex items-center justify-between"
            >
              <div>
                <p className="font-semibold text-gray-900">
                  {new Date(s.date + 'T00:00:00').toLocaleDateString('es-ES', {
                    weekday: 'long',
                    day: 'numeric',
                    month: 'long',
                  })}
                </p>
                <p className="text-sm text-gray-500">
                  {s.duration_min ? `${s.duration_min} min` : 'Sin duración'}
                  {s.objectives ? ` · ${s.objectives}` : ''}
                </p>
                <p className="text-xs text-gray-400 mt-0.5">
                  {s.exercises.length} ejercicio{s.exercises.length !== 1 ? 's' : ''}
                </p>
              </div>
              <span className="text-gray-400">›</span>
            </button>
          ))}
          {sessions.length === 0 && (
            <p className="text-center text-gray-400 py-8">No hay sesiones todavía</p>
          )}
        </div>
      )}
    </div>
  )
}
