import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { vi, describe, it, expect, beforeEach } from 'vitest'
import { PlayersPage } from './PlayersPage'
import * as playersApi from '../api/players'
import * as teamsApi from '../api/teams'

vi.mock('../api/players')
vi.mock('../api/teams')
const mockNavigate = vi.fn()
vi.mock('react-router-dom', async () => ({
  ...(await vi.importActual('react-router-dom')),
  useNavigate: () => mockNavigate,
}))

const players = [
  { id: 1, name: 'Ana Ruiz', number: 5, team_id: 1, team_name: 'Cadete A' },
  { id: 2, name: 'Juan Pérez', number: 9, team_id: 2, team_name: 'Infantil B' },
]
const teams = [
  { id: 1, name: 'Cadete A', category: 'cadete', gender: 'masculino' as const, season: '2025-26', is_active: true, coaches: [] },
  { id: 2, name: 'Infantil B', category: 'infantil', gender: 'femenino' as const, season: '2025-26', is_active: true, coaches: [] },
]

function renderPage() {
  return render(<MemoryRouter><PlayersPage /></MemoryRouter>)
}

describe('PlayersPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(playersApi.getAllPlayers).mockResolvedValue(players)
    vi.mocked(teamsApi.getTeams).mockResolvedValue(teams)
  })

  it('lista todos los jugadores del club', async () => {
    renderPage()
    await screen.findByText('Ana Ruiz')
    expect(screen.getByText('Juan Pérez')).toBeInTheDocument()
  })

  it('filtra por nombre', async () => {
    renderPage()
    await screen.findByText('Ana Ruiz')
    fireEvent.change(screen.getByPlaceholderText('Buscar por nombre…'), { target: { value: 'Juan' } })
    expect(screen.queryByText('Ana Ruiz')).not.toBeInTheDocument()
    expect(screen.getByText('Juan Pérez')).toBeInTheDocument()
  })

  it('filtra por equipo', async () => {
    renderPage()
    await screen.findByText('Ana Ruiz')
    fireEvent.change(screen.getByDisplayValue('Todos los equipos'), { target: { value: '2' } })
    expect(screen.queryByText('Ana Ruiz')).not.toBeInTheDocument()
    expect(screen.getByText('Juan Pérez')).toBeInTheDocument()
  })

  it('navega a la ficha del jugador usando su equipo actual', async () => {
    renderPage()
    const row = await screen.findByText('Ana Ruiz')
    fireEvent.click(row)
    expect(mockNavigate).toHaveBeenCalledWith('/teams/1/players/1')
  })

  it('navega a nuevo jugador al pulsar "+ Nuevo jugador"', async () => {
    renderPage()
    await screen.findByText('Ana Ruiz')
    fireEvent.click(screen.getByText('+ Nuevo jugador'))
    expect(mockNavigate).toHaveBeenCalledWith('/players/new')
  })

  it('muestra un mensaje cuando ningún jugador coincide con el filtro', async () => {
    renderPage()
    await screen.findByText('Ana Ruiz')
    fireEvent.change(screen.getByPlaceholderText('Buscar por nombre…'), { target: { value: 'Nadie' } })
    expect(screen.getByText('No hay jugadores que coincidan')).toBeInTheDocument()
  })
})
