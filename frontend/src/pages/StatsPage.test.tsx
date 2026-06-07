import { render, screen } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { vi, describe, it, expect, beforeEach } from 'vitest'
import { StatsPage } from './StatsPage'
import * as teamsApi from '../api/teams'

vi.mock('../api/teams')

const team1 = { id: 1, name: 'Cadete A', category: 'cadete', gender: 'masculino' as const, season: '2024-25', is_active: true, coaches: [] }
const team2 = { id: 2, name: 'Infantil B', category: 'infantil', gender: 'femenino' as const, season: '2024-25', is_active: true, coaches: [] }

describe('StatsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('muestra los equipos disponibles cuando hay más de uno', async () => {
    vi.mocked(teamsApi.getTeams).mockResolvedValue([team1, team2])
    render(<MemoryRouter><StatsPage /></MemoryRouter>)
    expect(await screen.findByText('Cadete A')).toBeInTheDocument()
    expect(screen.getByText('Infantil B')).toBeInTheDocument()
  })

  it('redirige directamente si solo hay un equipo', async () => {
    vi.mocked(teamsApi.getTeams).mockResolvedValue([team1])
    render(
      <MemoryRouter initialEntries={['/stats']}>
        <Routes>
          <Route path="/stats" element={<StatsPage />} />
          <Route path="/stats/teams/:teamId" element={<div>vista-equipo</div>} />
        </Routes>
      </MemoryRouter>
    )
    expect(await screen.findByText('vista-equipo')).toBeInTheDocument()
  })

  it('muestra spinner mientras carga', () => {
    vi.mocked(teamsApi.getTeams).mockReturnValue(new Promise(() => {}))
    render(<MemoryRouter><StatsPage /></MemoryRouter>)
    expect(screen.getByText(/Cargando/)).toBeInTheDocument()
  })
})
