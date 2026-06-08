import { useEffect, useState } from 'react'
import type { FormEvent, ChangeEvent } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { getPlayers, createPlayer, updatePlayer, uploadPhoto, type PlayerCreate } from '../api/players'

export function PlayerFormPage() {
  const { teamId, playerId } = useParams<{ teamId: string; playerId?: string }>()
  const navigate = useNavigate()
  const tId = Number(teamId)
  const isEdit = Boolean(playerId)

  const [name, setName] = useState('')
  const [number, setNumber] = useState('')
  const [position, setPosition] = useState('')
  const [birthdate, setBirthdate] = useState('')
  const [photoUrl, setPhotoUrl] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (isEdit) {
      getPlayers(tId).then((players) => {
        const p = players.find((p) => p.id === Number(playerId))
        if (p) {
          setName(p.name)
          setNumber(String(p.number))
          setPosition(p.position ?? '')
          setBirthdate(p.birthdate ?? '')
          setPhotoUrl(p.photo_url)
        }
      })
    }
  }, [isEdit, playerId, tId])

  async function handlePhotoChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setError('')
    setUploading(true)
    try {
      const updated = await uploadPhoto(tId, Number(playerId), file)
      setPhotoUrl(updated.photo_url)
    } catch {
      setError('Error al subir la foto')
    } finally {
      setUploading(false)
      e.target.value = ''
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)
    const data: PlayerCreate = {
      name,
      number: Number(number),
      ...(position && { position }),
      ...(birthdate && { birthdate }),
    }
    try {
      if (isEdit) {
        await updatePlayer(tId, Number(playerId), data)
      } else {
        await createPlayer(tId, data)
      }
      navigate(`/teams/${tId}`)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al guardar')
    } finally {
      setLoading(false)
    }
  }

  const positions = ['base', 'escolta', 'alero', 'ala-pívot', 'pívot']

  return (
    <div className="p-4">
      <div className="flex items-center gap-3 mb-6">
        <button onClick={() => navigate(`/teams/${tId}`)} className="text-blue-600 text-lg">←</button>
        <h1 className="text-xl font-bold text-gray-900">{isEdit ? 'Editar jugador' : 'Nuevo jugador'}</h1>
      </div>

      {isEdit && (
        <div className="flex flex-col items-center mb-6">
          <div className="w-16 h-16 rounded-full overflow-hidden bg-gray-200 flex items-center justify-center mb-2">
            {photoUrl
              ? <img src={photoUrl} alt="Foto del jugador" className="w-full h-full object-cover" />
              : <span className="text-2xl text-gray-400">📷</span>
            }
          </div>
          {name && <p className="text-sm font-medium text-gray-800 mb-1">{name}</p>}
          <label className="text-sm text-blue-600 font-medium cursor-pointer">
            {uploading ? 'Subiendo…' : 'Cambiar foto'}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={handlePhotoChange}
              disabled={uploading}
            />
          </label>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Nombre</label>
          <input value={name} onChange={(e) => setName(e.target.value)} required
            className="w-full border border-gray-300 rounded-lg px-3 py-3 text-base" />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Dorsal</label>
          <input type="number" value={number} onChange={(e) => setNumber(e.target.value)} required min={0} max={99}
            className="w-full border border-gray-300 rounded-lg px-3 py-3 text-base" />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Posición</label>
          <div className="flex flex-wrap gap-2">
            {positions.map((p) => (
              <button type="button" key={p} onClick={() => setPosition(p)}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium ${position === p ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700'}`}>
                {p}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Fecha de nacimiento</label>
          <input type="date" value={birthdate} onChange={(e) => setBirthdate(e.target.value)}
            className="w-full border border-gray-300 rounded-lg px-3 py-3 text-base" />
        </div>
        {error && <p className="text-red-600 text-sm">{error}</p>}
        <button type="submit" disabled={loading}
          className="w-full bg-blue-600 text-white rounded-lg py-3 font-semibold text-base disabled:opacity-50">
          {loading ? 'Guardando...' : isEdit ? 'Guardar cambios' : 'Crear jugador'}
        </button>
      </form>
    </div>
  )
}
