import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { vi, describe, it, expect, beforeEach } from 'vitest'
import { PlayerTeamHistoryPanel } from './PlayerTeamHistoryPanel'
import * as playersApi from '../api/players'
import * as teamsApi from '../api/teams'

vi.mock('../api/players')
vi.mock('../api/teams')

const history = [
  { id: 2, team_id: 2, team_name: 'Infantil B', start_date: '2026-02-01', end_date: null },
  { id: 1, team_id: 1, team_name: 'Cadete A', start_date: null, end_date: '2026-02-01' },
]
const teams = [
  { id: 1, name: 'Cadete A', category: 'cadete', gender: 'masculino' as const, season: '2025-26', is_active: true, coaches: [] },
  { id: 3, name: 'Junior', category: 'junior', gender: 'masculino' as const, season: '2025-26', is_active: true, coaches: [] },
]

describe('PlayerTeamHistoryPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(playersApi.getTeamHistory).mockResolvedValue(history)
    vi.mocked(teamsApi.getTeams).mockResolvedValue(teams)
  })

  it('lista el historial con el más reciente primero', async () => {
    render(<PlayerTeamHistoryPanel playerId={10} isAdmin={false} onTransferred={vi.fn()} />)
    await screen.findByText('Infantil B')
    const rows = screen.getAllByText(/Cadete A|Infantil B/)
    expect(rows[0]).toHaveTextContent('Infantil B')
  })

  it('no muestra el botón de cambiar de equipo si no es admin', async () => {
    render(<PlayerTeamHistoryPanel playerId={10} isAdmin={false} onTransferred={vi.fn()} />)
    await screen.findByText('Infantil B')
    expect(screen.queryByText('Cambiar de equipo')).not.toBeInTheDocument()
  })

  it('permite a un admin trasladar al jugador', async () => {
    vi.mocked(playersApi.transferPlayer).mockResolvedValue({} as never)
    const onTransferred = vi.fn()
    render(<PlayerTeamHistoryPanel playerId={10} isAdmin={true} onTransferred={onTransferred} />)
    await screen.findByText('Infantil B')

    fireEvent.click(screen.getByText('Cambiar de equipo'))
    await screen.findByText('Junior')
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '3' } })
    fireEvent.click(screen.getByText('Confirmar traslado'))

    await waitFor(() => {
      expect(playersApi.transferPlayer).toHaveBeenCalledWith(10, 3)
    })
    expect(onTransferred).toHaveBeenCalledWith(3)
  })

  it('refresca el historial cuando cambia el equipo actual tras un traslado', async () => {
    const { rerender } = render(
      <PlayerTeamHistoryPanel playerId={10} isAdmin={false} currentTeamId={1} onTransferred={vi.fn()} />
    )
    await screen.findByText('Infantil B')
    expect(playersApi.getTeamHistory).toHaveBeenCalledTimes(1)

    rerender(
      <PlayerTeamHistoryPanel playerId={10} isAdmin={false} currentTeamId={2} onTransferred={vi.fn()} />
    )

    await waitFor(() => {
      expect(playersApi.getTeamHistory).toHaveBeenCalledTimes(2)
    })
  })
})
