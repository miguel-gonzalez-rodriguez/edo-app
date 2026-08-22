import { useEffect, useState } from 'react'
import type { FormEvent, ChangeEvent } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import {
  getPlayers, createPlayer, createPlayerAny, updatePlayer, uploadPhoto,
  type PlayerCreate,
} from '../api/players'
import { getTeams, type Team } from '../api/teams'
import { mediaUrl } from '../api/client'

export function PlayerFormPage() {
  const { teamId, playerId } = useParams<{ teamId?: string; playerId?: string }>()
  const navigate = useNavigate()
  const tId = Number(teamId)
  const hasTeam = Boolean(teamId)
  const isEdit = Boolean(playerId)

  const [name, setName] = useState('')
  const [number, setNumber] = useState('')
  const [position, setPosition] = useState('')
  const [birthdate, setBirthdate] = useState('')
  const [dni, setDni] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [address, setAddress] = useState('')
  const [fatherName, setFatherName] = useState('')
  const [fatherPhone, setFatherPhone] = useState('')
  const [fatherEmail, setFatherEmail] = useState('')
  const [motherName, setMotherName] = useState('')
  const [motherPhone, setMotherPhone] = useState('')
  const [motherEmail, setMotherEmail] = useState('')
  const [photoUrl, setPhotoUrl] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [teams, setTeams] = useState<Team[]>([])
  const [selectedTeamId, setSelectedTeamId] = useState('')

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
          setDni(p.dni ?? '')
          setPhone(p.phone ?? '')
          setEmail(p.email ?? '')
          setAddress(p.address ?? '')
          setFatherName(p.father_name ?? '')
          setFatherPhone(p.father_phone ?? '')
          setFatherEmail(p.father_email ?? '')
          setMotherName(p.mother_name ?? '')
          setMotherPhone(p.mother_phone ?? '')
          setMotherEmail(p.mother_email ?? '')
        }
      })
    } else if (!hasTeam) {
      getTeams().then(setTeams)
    }
  }, [isEdit, hasTeam, playerId, tId])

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
      ...(dni && { dni }),
      ...(phone && { phone }),
      ...(email && { email }),
      ...(address && { address }),
      ...(fatherName && { father_name: fatherName }),
      ...(fatherPhone && { father_phone: fatherPhone }),
      ...(fatherEmail && { father_email: fatherEmail }),
      ...(motherName && { mother_name: motherName }),
      ...(motherPhone && { mother_phone: motherPhone }),
      ...(motherEmail && { mother_email: motherEmail }),
    }
    try {
      if (isEdit) {
        await updatePlayer(tId, Number(playerId), data)
        navigate(`/teams/${tId}/players/${playerId}`)
      } else if (hasTeam) {
        await createPlayer(tId, data)
        navigate(`/teams/${tId}`)
      } else {
        await createPlayerAny({ ...data, team_id: Number(selectedTeamId) })
        navigate('/players')
      }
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
        <button onClick={() => navigate(hasTeam ? `/teams/${tId}` : '/players')} className="text-blue-600 text-lg">←</button>
        <h1 className="text-xl font-bold text-gray-900">{isEdit ? 'Editar jugador' : 'Nuevo jugador'}</h1>
      </div>

      {isEdit && (
        <div className="flex flex-col items-center mb-6">
          <div className="w-16 h-16 rounded-full overflow-hidden bg-gray-200 flex items-center justify-center mb-2">
            {photoUrl
              ? <img src={mediaUrl(photoUrl) ?? undefined} alt="Foto del jugador" className="w-full h-full object-cover" />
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
        {!isEdit && !hasTeam && (
          <div>
            <label htmlFor="player-team" className="block text-sm font-medium text-gray-700 mb-1">Equipo</label>
            <select id="player-team" value={selectedTeamId} onChange={(e) => setSelectedTeamId(e.target.value)} required
              className="w-full border border-gray-300 rounded-lg px-3 py-3 text-base">
              <option value="" disabled>Selecciona un equipo</option>
              {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </div>
        )}
        <div>
          <label htmlFor="player-name" className="block text-sm font-medium text-gray-700 mb-1">Nombre</label>
          <input id="player-name" value={name} onChange={(e) => setName(e.target.value)} required
            className="w-full border border-gray-300 rounded-lg px-3 py-3 text-base" />
        </div>
        <div>
          <label htmlFor="player-number" className="block text-sm font-medium text-gray-700 mb-1">Dorsal</label>
          <input id="player-number" type="number" value={number} onChange={(e) => setNumber(e.target.value)} required min={0} max={99}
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
        <div className="pt-2">
          <h2 className="text-sm font-semibold text-gray-700 mb-3">Datos de contacto</h2>
          <div className="space-y-4">
            <div>
              <label htmlFor="player-dni" className="block text-sm font-medium text-gray-700 mb-1">DNI</label>
              <input id="player-dni" value={dni} onChange={(e) => setDni(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-3 text-base" />
            </div>
            <div>
              <label htmlFor="player-phone" className="block text-sm font-medium text-gray-700 mb-1">Teléfono</label>
              <input id="player-phone" value={phone} onChange={(e) => setPhone(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-3 text-base" />
            </div>
            <div>
              <label htmlFor="player-email" className="block text-sm font-medium text-gray-700 mb-1">Email</label>
              <input id="player-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-3 text-base" />
            </div>
            <div>
              <label htmlFor="player-address" className="block text-sm font-medium text-gray-700 mb-1">Dirección</label>
              <input id="player-address" value={address} onChange={(e) => setAddress(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-3 text-base" />
            </div>
            <div>
              <label htmlFor="player-father-name" className="block text-sm font-medium text-gray-700 mb-1">Nombre del padre</label>
              <input id="player-father-name" value={fatherName} onChange={(e) => setFatherName(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-3 text-base" />
            </div>
            <div>
              <label htmlFor="player-father-phone" className="block text-sm font-medium text-gray-700 mb-1">Teléfono del padre</label>
              <input id="player-father-phone" value={fatherPhone} onChange={(e) => setFatherPhone(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-3 text-base" />
            </div>
            <div>
              <label htmlFor="player-father-email" className="block text-sm font-medium text-gray-700 mb-1">Email del padre</label>
              <input id="player-father-email" type="email" value={fatherEmail} onChange={(e) => setFatherEmail(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-3 text-base" />
            </div>
            <div>
              <label htmlFor="player-mother-name" className="block text-sm font-medium text-gray-700 mb-1">Nombre de la madre</label>
              <input id="player-mother-name" value={motherName} onChange={(e) => setMotherName(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-3 text-base" />
            </div>
            <div>
              <label htmlFor="player-mother-phone" className="block text-sm font-medium text-gray-700 mb-1">Teléfono de la madre</label>
              <input id="player-mother-phone" value={motherPhone} onChange={(e) => setMotherPhone(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-3 text-base" />
            </div>
            <div>
              <label htmlFor="player-mother-email" className="block text-sm font-medium text-gray-700 mb-1">Email de la madre</label>
              <input id="player-mother-email" type="email" value={motherEmail} onChange={(e) => setMotherEmail(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-3 text-base" />
            </div>
          </div>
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
