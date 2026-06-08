import { useEffect, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { getMatch, recordShot, recordEvent, updateMatch } from '../api/matches'
import type { MatchDetail, ShotType, ShotZone, EventType } from '../api/matches'
import { ZonePicker } from '../components/ZonePicker'
import { getPlayers } from '../api/players'
import type { Player } from '../api/players'
import { useOfflineStore } from '../store/offline'

type Step = 'player' | 'action' | 'zone' | 'result'

const ACTION_BUTTONS: Array<{ label: string; value: string; color: string }> = [
  { label: 'T2', value: 'two_point', color: 'bg-pink-100 border-pink-400 text-pink-800' },
  { label: 'T3', value: 'three_point', color: 'bg-blue-100 border-blue-400 text-blue-800' },
  { label: 'TL', value: 'free_throw', color: 'bg-purple-100 border-purple-400 text-purple-800' },
  { label: 'Reb', value: 'rebound', color: 'bg-green-100 border-green-400 text-green-800' },
  { label: 'Ast', value: 'assist', color: 'bg-green-100 border-green-400 text-green-800' },
  { label: 'Rob', value: 'steal', color: 'bg-yellow-100 border-yellow-400 text-yellow-800' },
  { label: 'Pér', value: 'turnover', color: 'bg-red-100 border-red-400 text-red-800' },
  { label: 'Tap', value: 'block', color: 'bg-orange-100 border-orange-400 text-orange-800' },
  { label: 'Fal', value: 'foul', color: 'bg-slate-100 border-slate-400 text-slate-800' },
]

const SHOT_TYPES = new Set(['two_point', 'three_point', 'free_throw'])

export function LiveMatchPage() {
  const { matchId } = useParams<{ matchId: string }>()
  const [params] = useSearchParams()
  const teamId = Number(params.get('teamId'))
  const navigate = useNavigate()

  const [match, setMatch] = useState<MatchDetail | null>(null)
  const [players, setPlayers] = useState<Player[]>([])
  const [step, setStep] = useState<Step>('player')
  const [selectedPlayer, setSelectedPlayer] = useState<Player | null>(null)
  const [selectedAction, setSelectedAction] = useState<string | null>(null)
  const [selectedZone, setSelectedZone] = useState<ShotZone | null>(null)
  const [quarter, setQuarter] = useState(1)
  const [scoreUs, setScoreUs] = useState('')
  const [scoreThem, setScoreThem] = useState('')
  const [saving, setSaving] = useState(false)
  const { queueEvent, queueShot } = useOfflineStore()

  useEffect(() => {
    getMatch(teamId, Number(matchId)).then((match) => {
      setMatch(match)
      setScoreUs(String(match.score_us ?? ''))
      setScoreThem(String(match.score_them ?? ''))
    })
    getPlayers(teamId).then((players) => setPlayers(players))
  }, [matchId, teamId])

  const saveScore = () => {
    if (!match) return
    updateMatch(teamId, match.id, {
      score_us: scoreUs ? Number(scoreUs) : undefined,
      score_them: scoreThem ? Number(scoreThem) : undefined,
    })
  }

  const reset = () => {
    setStep('player')
    setSelectedPlayer(null)
    setSelectedAction(null)
    setSelectedZone(null)
  }

  const handleActionSelect = async (action: string) => {
    setSelectedAction(action)
    if (!SHOT_TYPES.has(action)) {
      setSaving(true)
      try {
        if (!navigator.onLine) {
          queueEvent({ teamId, matchId: Number(matchId), player_id: selectedPlayer!.id, event_type: action as EventType, quarter })
        } else {
          try {
            await recordEvent(teamId, Number(matchId), { player_id: selectedPlayer!.id, event_type: action as EventType, quarter })
          } catch {
            queueEvent({ teamId, matchId: Number(matchId), player_id: selectedPlayer!.id, event_type: action as EventType, quarter })
          }
        }
      } finally {
        setSaving(false)
        reset()
      }
      return
    }
    if (action === 'free_throw') {
      setStep('result')
    } else {
      setStep('zone')
    }
  }

  const handleZoneSelect = (zone: ShotZone) => {
    setSelectedZone(zone)
    setStep('result')
  }

  const handleResult = async (made: boolean) => {
    setSaving(true)
    try {
      if (!navigator.onLine) {
        queueShot({ teamId, matchId: Number(matchId), player_id: selectedPlayer!.id, shot_type: selectedAction as ShotType, zone: selectedZone, made, quarter })
      } else {
        try {
          await recordShot(teamId, Number(matchId), { player_id: selectedPlayer!.id, shot_type: selectedAction as ShotType, zone: selectedZone ?? undefined, made, quarter })
        } catch {
          queueShot({ teamId, matchId: Number(matchId), player_id: selectedPlayer!.id, shot_type: selectedAction as ShotType, zone: selectedZone, made, quarter })
        }
      }
    } finally {
      setSaving(false)
      reset()
    }
  }

  if (!match) return <div className="p-4 text-slate-500">Cargando…</div>

  return (
    <div className="p-4 max-w-lg mx-auto">
      {/* Header: marcador + cuarto */}
      <div className="bg-slate-800 text-white rounded-2xl p-3 mb-4 flex items-center justify-between">
        <button onClick={() => navigate(-1)} className="text-slate-400 text-sm">←</button>
        <div className="flex items-center gap-3">
          <input
            type="number"
            value={scoreUs}
            onChange={(e) => setScoreUs(e.target.value)}
            onBlur={saveScore}
            className="w-12 text-center text-xl font-bold bg-slate-700 rounded p-1"
          />
          <span className="text-slate-400">–</span>
          <input
            type="number"
            value={scoreThem}
            onChange={(e) => setScoreThem(e.target.value)}
            onBlur={saveScore}
            className="w-12 text-center text-xl font-bold bg-slate-700 rounded p-1"
          />
        </div>
        <select
          value={quarter}
          onChange={(e) => setQuarter(Number(e.target.value))}
          className="bg-slate-700 text-white text-sm rounded p-1"
        >
          <option value={1}>Q1</option>
          <option value={2}>Q2</option>
          <option value={3}>Q3</option>
          <option value={4}>Q4</option>
          <option value={5}>PT</option>
        </select>
      </div>

      {/* Breadcrumb del paso actual */}
      <div className="flex gap-2 mb-4 text-xs">
        {(['player', 'action', 'zone', 'result'] as Step[]).map((s) => (
          <span
            key={s}
            className={`px-2 py-1 rounded-full ${step === s ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-500'}`}
          >
            {s === 'player' ? 'Jugador' : s === 'action' ? 'Acción' : s === 'zone' ? 'Zona' : 'Resultado'}
          </span>
        ))}
      </div>

      {/* Paso 1: Seleccionar jugador */}
      {step === 'player' && (
        <div className="grid grid-cols-3 gap-2">
          {players.map((p) => (
            <button
              key={p.id}
              onClick={() => { setSelectedPlayer(p); setStep('action') }}
              className="bg-white border-2 border-slate-200 rounded-xl p-3 text-center hover:border-blue-400"
            >
              <p className="text-2xl font-bold text-slate-800">#{p.number}</p>
              <p className="text-xs text-slate-600 truncate">{p.name}</p>
            </button>
          ))}
        </div>
      )}

      {/* Paso 2: Seleccionar acción */}
      {step === 'action' && (
        <div>
          <p className="text-sm text-slate-600 mb-3">
            #{selectedPlayer?.number} {selectedPlayer?.name}
            <button onClick={reset} className="ml-2 text-slate-400 text-xs">(cambiar)</button>
          </p>
          <div className="grid grid-cols-3 gap-2">
            {ACTION_BUTTONS.map((btn) => (
              <button
                key={btn.value}
                onClick={() => handleActionSelect(btn.value)}
                disabled={saving}
                className={`border-2 rounded-xl py-3 font-bold text-sm ${btn.color} disabled:opacity-50`}
              >
                {btn.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Paso 3: Seleccionar zona */}
      {step === 'zone' && selectedAction && (
        <div>
          <p className="text-sm text-slate-600 mb-3">
            #{selectedPlayer?.number} · {selectedAction === 'two_point' ? 'T2' : 'T3'} — elige zona
            <button onClick={() => setStep('action')} className="ml-2 text-slate-400 text-xs">(volver)</button>
          </p>
          <ZonePicker
            shotType={selectedAction as ShotType}
            selected={selectedZone}
            onSelect={handleZoneSelect}
          />
        </div>
      )}

      {/* Paso 4: Anotado / Fallado */}
      {step === 'result' && (
        <div className="space-y-3">
          <p className="text-sm text-slate-600">
            #{selectedPlayer?.number} · {selectedAction} {selectedZone ? `(${selectedZone})` : ''}
            <button onClick={() => selectedAction !== 'free_throw' ? setStep('zone') : setStep('action')} className="ml-2 text-slate-400 text-xs">(volver)</button>
          </p>
          <button
            onClick={() => handleResult(true)}
            disabled={saving}
            className="w-full bg-green-500 text-white py-5 rounded-2xl text-2xl font-bold disabled:opacity-50"
          >
            ✓ Anotado
          </button>
          <button
            onClick={() => handleResult(false)}
            disabled={saving}
            className="w-full bg-red-500 text-white py-5 rounded-2xl text-2xl font-bold disabled:opacity-50"
          >
            ✗ Fallado
          </button>
        </div>
      )}
    </div>
  )
}
