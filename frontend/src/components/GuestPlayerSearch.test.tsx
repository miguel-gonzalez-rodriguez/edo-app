import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest'
import { GuestPlayerSearch } from './GuestPlayerSearch'
import * as playersApi from '../api/players'

vi.mock('../api/players')

// @testing-library/dom's waitFor/findBy* only detect fake timers via a global
// `jest` object (see @testing-library/dom/dist/helpers.js#jestFakeTimersAreEnabled).
// Vitest doesn't define that global, so without this shim, waitFor falls back to
// setInterval-based polling that is itself faked by vi.useFakeTimers() below and
// never fires, hanging until the test timeout. This shim lets waitFor detect fake
// timers and drive them itself. Scoped locally to this file (not test-setup.ts)
// since this is currently the only test combining vi.useFakeTimers() with waitFor.
if (typeof (globalThis as { jest?: unknown }).jest === 'undefined') {
  ;(globalThis as unknown as { jest: { advanceTimersByTime: typeof vi.advanceTimersByTime } }).jest = {
    advanceTimersByTime: vi.advanceTimersByTime.bind(vi),
  }
}

const results = [
  { id: 10, name: 'Ana Ruiz', number: 5, team_id: 2, team_name: 'Infantil 2012' },
  { id: 11, name: 'Ana López', number: 8, team_id: 3, team_name: 'Junior' },
]

describe('GuestPlayerSearch', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('busca tras un debounce cuando hay al menos 2 caracteres', async () => {
    vi.mocked(playersApi.searchPlayers).mockResolvedValue(results)
    render(<GuestPlayerSearch onSelect={vi.fn()} />)
    fireEvent.change(screen.getByPlaceholderText('Buscar jugador por nombre…'), { target: { value: 'An' } })

    expect(playersApi.searchPlayers).not.toHaveBeenCalled()
    vi.advanceTimersByTime(300)

    await waitFor(() => expect(playersApi.searchPlayers).toHaveBeenCalledWith('An'))
    expect(await screen.findByRole('button', { name: /Ana Ruiz/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Ana López/ })).toBeInTheDocument()
  })

  it('no busca con menos de 2 caracteres', () => {
    render(<GuestPlayerSearch onSelect={vi.fn()} />)
    fireEvent.change(screen.getByPlaceholderText('Buscar jugador por nombre…'), { target: { value: 'A' } })
    vi.advanceTimersByTime(300)
    expect(playersApi.searchPlayers).not.toHaveBeenCalled()
  })

  it('llama a onSelect y limpia la búsqueda al elegir un resultado', async () => {
    vi.mocked(playersApi.searchPlayers).mockResolvedValue(results)
    const onSelect = vi.fn()
    render(<GuestPlayerSearch onSelect={onSelect} />)
    fireEvent.change(screen.getByPlaceholderText('Buscar jugador por nombre…'), { target: { value: 'Ana' } })
    vi.advanceTimersByTime(300)
    const option = await screen.findByRole('button', { name: /Ana Ruiz/ })

    fireEvent.click(option)
    expect(onSelect).toHaveBeenCalledWith(results[0])
  })

  it('excluye ids ya presentes en la lista', async () => {
    vi.mocked(playersApi.searchPlayers).mockResolvedValue(results)
    render(<GuestPlayerSearch onSelect={vi.fn()} excludeIds={[10]} />)
    fireEvent.change(screen.getByPlaceholderText('Buscar jugador por nombre…'), { target: { value: 'Ana' } })
    vi.advanceTimersByTime(300)
    await screen.findByRole('button', { name: /Ana López/ })
    expect(screen.queryByRole('button', { name: /Ana Ruiz/ })).not.toBeInTheDocument()
  })

  it('muestra un estado de error distinto de "sin resultados" si falla la búsqueda', async () => {
    vi.mocked(playersApi.searchPlayers).mockRejectedValue(new Error('network error'))
    render(<GuestPlayerSearch onSelect={vi.fn()} />)
    fireEvent.change(screen.getByPlaceholderText('Buscar jugador por nombre…'), { target: { value: 'Ana' } })
    vi.advanceTimersByTime(300)

    await waitFor(() => expect(screen.getByText('Error al buscar')).toBeInTheDocument())
    expect(screen.queryByText('Sin resultados')).not.toBeInTheDocument()
  })
})
