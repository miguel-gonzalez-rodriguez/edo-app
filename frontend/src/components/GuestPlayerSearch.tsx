import { useEffect, useState } from 'react'
import { searchPlayers, type PlayerSearchResult } from '../api/players'

interface Props {
  onSelect: (player: PlayerSearchResult) => void
  excludeIds?: number[]
}

const EMPTY_EXCLUDE_IDS: number[] = []

export function GuestPlayerSearch({ onSelect, excludeIds = EMPTY_EXCLUDE_IDS }: Props) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<PlayerSearchResult[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)

  useEffect(() => {
    if (query.trim().length < 2) {
      setResults([])
      setError(false)
      return
    }
    setLoading(true)
    setError(false)
    const handle = setTimeout(() => {
      searchPlayers(query.trim())
        .then((players) => setResults(players.filter((p) => !excludeIds.includes(p.id))))
        .catch(() => {
          setResults([])
          setError(true)
        })
        .finally(() => setLoading(false))
    }, 300)
    return () => clearTimeout(handle)
  }, [query, excludeIds])

  return (
    <div className="space-y-2">
      <input
        type="text"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Buscar jugador por nombre…"
        className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
      />
      {loading && <p className="text-xs text-gray-400">Buscando…</p>}
      {results.length > 0 && (
        <div className="space-y-1">
          {results.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => { onSelect(p); setQuery(''); setResults([]) }}
              className="w-full text-left bg-white border border-gray-200 rounded-lg px-3 py-2 text-sm hover:bg-gray-50"
            >
              {p.name} <span className="text-gray-400">({p.team_name})</span>
            </button>
          ))}
        </div>
      )}
      {!loading && error && (
        <p className="text-xs text-red-500">Error al buscar</p>
      )}
      {!loading && !error && query.trim().length >= 2 && results.length === 0 && (
        <p className="text-xs text-gray-400">Sin resultados</p>
      )}
    </div>
  )
}
