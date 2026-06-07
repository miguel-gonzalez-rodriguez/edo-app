import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getClub, updateClub, type Club } from '../api/clubs'
import { getTeams, type Team } from '../api/teams'

export function SeasonsPage() {
  const navigate = useNavigate()
  const [club, setClub] = useState<Club | null>(null)
  const [teams, setTeams] = useState<Team[]>([])
  const [activeSeason, setActiveSeason] = useState('')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([getClub(), getTeams()]).then(([c, t]) => {
      setClub(c)
      setActiveSeason(c?.active_season ?? '')
      setTeams(t)
      setLoading(false)
    })
  }, [])

  async function handleSave() {
    setSaving(true)
    const updated = await updateClub({ active_season: activeSeason })
    setClub(updated)
    setSaving(false)
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  if (loading) return <div className="p-4 text-slate-500">Cargando…</div>

  const seasonCounts = teams.reduce<Record<string, number>>((acc, t) => {
    acc[t.season] = (acc[t.season] ?? 0) + 1
    return acc
  }, {})
  const seasons = Object.entries(seasonCounts).sort(([a], [b]) => b.localeCompare(a))

  return (
    <div className="p-4 max-w-lg mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <button onClick={() => navigate(-1)} className="text-slate-500 text-lg">←</button>
        <h1 className="text-xl font-bold text-slate-800">Temporadas</h1>
      </div>

      <div className="bg-white rounded-xl p-4 shadow-sm border border-slate-100 space-y-3">
        <h2 className="font-semibold text-slate-700 text-sm uppercase tracking-wide">Temporada activa del club</h2>
        <div className="flex gap-2">
          <input
            value={activeSeason}
            onChange={(e) => { setActiveSeason(e.target.value); setSaved(false) }}
            placeholder="ej. 2024-25"
            className="flex-1 border border-slate-300 rounded-lg px-3 py-2 text-sm"
          />
          <button
            onClick={handleSave}
            disabled={saving || activeSeason === club?.active_season}
            className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium disabled:opacity-50"
          >
            {saved ? '✓ Guardado' : 'Guardar'}
          </button>
        </div>
      </div>

      <div className="bg-white rounded-xl p-4 shadow-sm border border-slate-100 space-y-2">
        <h2 className="font-semibold text-slate-700 text-sm uppercase tracking-wide mb-3">Temporadas registradas</h2>
        {seasons.length === 0 && (
          <p className="text-slate-400 text-sm">No hay equipos registrados todavía</p>
        )}
        {seasons.map(([season, count]) => (
          <div key={season} className="flex items-center justify-between py-2 border-b border-slate-50 last:border-0">
            <div className="flex items-center gap-2">
              <span className="font-medium text-slate-800">{season}</span>
              {season === club?.active_season && (
                <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full">Activa</span>
              )}
            </div>
            <span className="text-sm text-slate-500">{count === 1 ? '1 equipo' : `${count} equipos`}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
