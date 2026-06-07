import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { vi, describe, it, expect, beforeEach } from 'vitest'
import { SeasonsPage } from './SeasonsPage'
import * as clubsApi from '../api/clubs'
import * as teamsApi from '../api/teams'

vi.mock('../api/clubs')
vi.mock('../api/teams')
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom')
  return { ...actual, useNavigate: () => vi.fn() }
})

const mockClub = { id: 1, name: 'Club Test', logo_url: null, active_season: '2024-25' }
const mockTeams = [
  { id: 1, name: 'Cadete A', category: 'Cadete', gender: 'masculino' as const, season: '2024-25', is_active: true, coaches: [] },
  { id: 2, name: 'Cadete B', category: 'Cadete', gender: 'femenino' as const, season: '2024-25', is_active: true, coaches: [] },
  { id: 3, name: 'Infantil 2012', category: 'Infantil', gender: 'masculino' as const, season: '2026-27', is_active: true, coaches: [] },
]

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(clubsApi.getClub).mockResolvedValue(mockClub)
  vi.mocked(teamsApi.getTeams).mockResolvedValue(mockTeams)
  vi.mocked(clubsApi.updateClub).mockResolvedValue({ ...mockClub, active_season: '2026-27' })
})

describe('SeasonsPage', () => {
  it('muestra la temporada activa del club', async () => {
    render(<MemoryRouter><SeasonsPage /></MemoryRouter>)
    const input = await screen.findByDisplayValue('2024-25')
    expect(input).toBeInTheDocument()
  })

  it('lista las temporadas únicas con número de equipos', async () => {
    render(<MemoryRouter><SeasonsPage /></MemoryRouter>)
    await screen.findByDisplayValue('2024-25')
    expect(screen.getByText('2 equipos')).toBeInTheDocument()
    expect(screen.getByText('1 equipo')).toBeInTheDocument()
  })

  it('llama a updateClub al guardar nueva temporada activa', async () => {
    render(<MemoryRouter><SeasonsPage /></MemoryRouter>)
    const input = await screen.findByDisplayValue('2024-25')
    fireEvent.change(input, { target: { value: '2026-27' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    await waitFor(() =>
      expect(clubsApi.updateClub).toHaveBeenCalledWith({ active_season: '2026-27' })
    )
  })
})
