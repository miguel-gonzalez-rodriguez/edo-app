import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, Legend } from 'recharts'
import {
  getMeasurements, createMeasurement, updateMeasurement, deleteMeasurement,
  type PlayerMeasurement,
} from '../api/players'
import { todayISO } from '../utils/date'

interface Props {
  teamId: number
  playerId: number
}

export function PlayerMeasurementsPanel({ teamId, playerId }: Props) {
  const [measurements, setMeasurements] = useState<PlayerMeasurement[]>([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [date, setDate] = useState(todayISO())
  const [heightCm, setHeightCm] = useState('')
  const [wingspanCm, setWingspanCm] = useState('')
  const [weightKg, setWeightKg] = useState('')
  const [shoeSize, setShoeSize] = useState('')

  const load = () => getMeasurements(teamId, playerId).then(setMeasurements).finally(() => setLoading(false))

  useEffect(() => { load() }, [teamId, playerId])

  function resetForm() {
    setDate(todayISO()); setHeightCm(''); setWingspanCm(''); setWeightKg(''); setShoeSize('')
    setEditingId(null)
    setShowForm(false)
  }

  function startEdit(m: PlayerMeasurement) {
    setDate(m.date)
    setHeightCm(m.height_cm != null ? String(m.height_cm) : '')
    setWingspanCm(m.wingspan_cm != null ? String(m.wingspan_cm) : '')
    setWeightKg(m.weight_kg != null ? String(m.weight_kg) : '')
    setShoeSize(m.shoe_size != null ? String(m.shoe_size) : '')
    setEditingId(m.id)
    setShowForm(true)
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const payload = {
      date,
      ...(heightCm && { height_cm: Number(heightCm) }),
      ...(wingspanCm && { wingspan_cm: Number(wingspanCm) }),
      ...(weightKg && { weight_kg: Number(weightKg) }),
      ...(shoeSize && { shoe_size: Number(shoeSize) }),
    }
    if (editingId != null) {
      await updateMeasurement(teamId, playerId, editingId, payload)
    } else {
      await createMeasurement(teamId, playerId, payload)
    }
    resetForm()
    setLoading(true)
    await load()
  }

  async function handleDelete(id: number) {
    await deleteMeasurement(teamId, playerId, id)
    load()
  }

  const chartData = [...measurements]
    .filter(m => m.height_cm != null || m.weight_kg != null)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map(m => ({ date: m.date.slice(5).replace('-', '/'), height: m.height_cm, weight: m.weight_kg }))

  if (loading) return <div className="text-slate-400 text-sm text-center py-8">Cargando…</div>

  return (
    <div className="space-y-4">
      <button
        onClick={() => (showForm ? resetForm() : setShowForm(true))}
        className="w-full bg-blue-600 text-white rounded-lg py-2.5 font-medium text-sm"
      >
        {showForm ? 'Cancelar' : '+ Añadir medición'}
      </button>

      {showForm && (
        <form onSubmit={handleSubmit} className="bg-white border border-gray-200 rounded-xl p-4 space-y-3">
          <div>
            <label htmlFor="measurement-date" className="block text-sm font-medium text-gray-700 mb-1">Fecha</label>
            <input id="measurement-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" />
          </div>
          <div>
            <label htmlFor="measurement-height" className="block text-sm font-medium text-gray-700 mb-1">Altura (cm)</label>
            <input id="measurement-height" type="number" step="0.1" value={heightCm} onChange={(e) => setHeightCm(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" />
          </div>
          <div>
            <label htmlFor="measurement-wingspan" className="block text-sm font-medium text-gray-700 mb-1">Envergadura (cm)</label>
            <input id="measurement-wingspan" type="number" step="0.1" value={wingspanCm} onChange={(e) => setWingspanCm(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" />
          </div>
          <div>
            <label htmlFor="measurement-weight" className="block text-sm font-medium text-gray-700 mb-1">Peso (kg)</label>
            <input id="measurement-weight" type="number" step="0.1" value={weightKg} onChange={(e) => setWeightKg(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" />
          </div>
          <div>
            <label htmlFor="measurement-shoe" className="block text-sm font-medium text-gray-700 mb-1">Número de pie</label>
            <input id="measurement-shoe" type="number" step="0.5" value={shoeSize} onChange={(e) => setShoeSize(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" />
          </div>
          <button type="submit" className="w-full bg-blue-600 text-white rounded-lg py-2 font-medium text-sm">
            Guardar
          </button>
        </form>
      )}

      {chartData.length >= 2 && (
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <p className="text-xs text-gray-400 uppercase tracking-wide font-semibold mb-2">Evolución</p>
          <ResponsiveContainer width="100%" height={160}>
            <LineChart data={chartData}>
              <XAxis dataKey="date" tick={{ fontSize: 11 }} />
              <YAxis yAxisId="height" tick={{ fontSize: 11 }} width={28} />
              <YAxis yAxisId="weight" orientation="right" tick={{ fontSize: 11 }} width={28} />
              <Tooltip />
              <Legend />
              <Line yAxisId="height" type="monotone" dataKey="height" stroke="#2563eb" strokeWidth={2} dot={{ r: 3 }} name="Altura" />
              <Line yAxisId="weight" type="monotone" dataKey="weight" stroke="#16a34a" strokeWidth={2} dot={{ r: 3 }} name="Peso" />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}

      <div className="space-y-2">
        {measurements.map((m) => (
          <div key={m.id} data-testid="measurement-row" className="bg-white rounded-xl border border-gray-200 p-3 flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-800">{m.date}</p>
              <p className="text-xs text-gray-500 space-x-2">
                {(() => {
                  const fields: { key: string; node: JSX.Element }[] = []
                  if (m.height_cm != null) {
                    fields.push({ key: 'height', node: <><span>{m.height_cm}</span> cm</> })
                  }
                  if (m.wingspan_cm != null) {
                    fields.push({ key: 'wingspan', node: <>env. <span>{m.wingspan_cm}</span> cm</> })
                  }
                  if (m.weight_kg != null) {
                    fields.push({ key: 'weight', node: <><span>{m.weight_kg}</span> kg</> })
                  }
                  if (m.shoe_size != null) {
                    fields.push({ key: 'shoe', node: <>pie <span>{m.shoe_size}</span></> })
                  }
                  if (fields.length === 0) {
                    return <span>Sin valores</span>
                  }
                  return fields.map((f, i) => (
                    <span key={f.key}>
                      {i > 0 && <span aria-hidden="true"> · </span>}
                      {f.node}
                    </span>
                  ))
                })()}
              </p>
            </div>
            <div className="flex gap-1">
              <button
                onClick={() => startEdit(m)}
                aria-label={`Editar medición del ${m.date}`}
                className="text-blue-500 text-xs px-2 py-1"
              >
                ✎
              </button>
              <button
                onClick={() => handleDelete(m.id)}
                aria-label={`Eliminar medición del ${m.date}`}
                className="text-red-400 text-xs px-2 py-1"
              >
                ✕
              </button>
            </div>
          </div>
        ))}
        {measurements.length === 0 && (
          <p className="text-center text-gray-400 py-6">Sin mediciones registradas</p>
        )}
      </div>
    </div>
  )
}
