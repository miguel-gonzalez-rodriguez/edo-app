import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { vi, describe, it, expect, beforeEach } from 'vitest'
import { PlayerDetailPage } from './PlayerDetailPage'
import * as playersApi from '../api/players'
import * as teamsApi from '../api/teams'

const { navigateMock } = vi.hoisted(() => ({ navigateMock: vi.fn() }))

vi.mock('../api/players')
vi.mock('../api/teams')
vi.mock('../components/PlayerMeasurementsPanel', () => ({
  PlayerMeasurementsPanel: () => <div>panel-mediciones</div>,
}))
vi.mock('../components/PlayerEvaluationsPanel', () => ({
  PlayerEvaluationsPanel: () => <div>panel-evaluaciones</div>,
}))
vi.mock('../components/PlayerTeamHistoryPanel', () => ({
  PlayerTeamHistoryPanel: () => <div>panel-equipo</div>,
}))
vi.mock('react-router-dom', async () => ({
  ...(await vi.importActual('react-router-dom')),
  useNavigate: () => navigateMock,
}))

const player = {
  id: 10, name: 'Carlos García', number: 7, position: 'base',
  birthdate: '2010-05-01', photo_url: null, is_active: true, team_id: 1,
  dni: '12345678A', phone: '600111222', email: 'carlos@example.com',
  address: 'Calle Mayor 1', father_name: 'Luis García', father_phone: null,
  father_email: null, mother_name: null, mother_phone: null, mother_email: null,
}

function renderPage() {
  vi.mocked(playersApi.getPlayers).mockResolvedValue([player])
  return render(
    <MemoryRouter initialEntries={['/teams/1/players/10']}>
      <Routes>
        <Route path="/teams/:teamId/players/:playerId" element={<PlayerDetailPage />} />
      </Routes>
    </MemoryRouter>
  )
}

describe('PlayerDetailPage', () => {
  beforeEach(() => vi.clearAllMocks())

  it('muestra la cabecera del jugador y la pestaña de Datos por defecto', async () => {
    renderPage()
    await screen.findByText('Carlos García')
    expect(screen.getByText('12345678A')).toBeInTheDocument()
    expect(screen.getByText('carlos@example.com')).toBeInTheDocument()
  })

  it('cambia a la pestaña de Mediciones al pulsarla', async () => {
    renderPage()
    await screen.findByText('Carlos García')
    fireEvent.click(screen.getByText('Mediciones'))
    await waitFor(() => expect(screen.getByText('panel-mediciones')).toBeInTheDocument())
  })

  it('cambia a la pestaña de Evaluaciones al pulsarla', async () => {
    renderPage()
    await screen.findByText('Carlos García')
    fireEvent.click(screen.getByText('Evaluaciones'))
    await waitFor(() => expect(screen.getByText('panel-evaluaciones')).toBeInTheDocument())
  })

  it('el botón de editar datos básicos enlaza al formulario de edición', async () => {
    renderPage()
    await screen.findByText('Carlos García')
    const link = screen.getByRole('link', { name: /Editar datos básicos/i })
    expect(link).toHaveAttribute('href', '/teams/1/players/10/edit')
  })

  it('muestra un mensaje de acceso denegado cuando la carga del jugador devuelve un 403', async () => {
    vi.mocked(playersApi.getPlayers).mockRejectedValue(new Error('Error 403'))
    render(
      <MemoryRouter initialEntries={['/teams/1/players/10']}>
        <Routes>
          <Route path="/teams/:teamId/players/:playerId" element={<PlayerDetailPage />} />
        </Routes>
      </MemoryRouter>
    )
    await waitFor(() => {
      expect(screen.getByText('No tienes acceso a este jugador')).toBeInTheDocument()
    })
  })

  it('muestra un mensaje de error genérico cuando la carga del jugador falla por otro motivo', async () => {
    vi.mocked(playersApi.getPlayers).mockRejectedValue(new Error('Error 500'))
    render(
      <MemoryRouter initialEntries={['/teams/1/players/10']}>
        <Routes>
          <Route path="/teams/:teamId/players/:playerId" element={<PlayerDetailPage />} />
        </Routes>
      </MemoryRouter>
    )
    await waitFor(() => {
      expect(screen.getByText('Error al cargar el jugador')).toBeInTheDocument()
    })
  })

  it('cambia a la pestaña de Equipo al pulsarla', async () => {
    renderPage()
    await screen.findByText('Carlos García')
    fireEvent.click(screen.getByText('Equipo'))
    await waitFor(() => expect(screen.getByText('panel-equipo')).toBeInTheDocument())
  })

  describe('con el panel de equipo real', () => {
    beforeEach(() => {
      vi.resetModules()
      vi.doUnmock('../components/PlayerTeamHistoryPanel')
    })

    it('navega a la URL del nuevo equipo tras un traslado real', async () => {
      const { useAuthStore } = await import('../store/auth')
      useAuthStore.setState({ token: 'x', user: { id: 1, name: 'Admin', email: 'a@a.com', role: 'admin' } })

      vi.mocked(playersApi.getPlayers).mockResolvedValue([player])
      vi.mocked(playersApi.getTeamHistory).mockResolvedValue([
        { id: 1, team_id: 1, team_name: 'Cadete A', start_date: null, end_date: null },
      ])
      vi.mocked(teamsApi.getTeams).mockResolvedValue([
        { id: 1, name: 'Cadete A', category: 'cadete', gender: 'masculino', season: '2025-26', is_active: true, coaches: [] },
        { id: 2, name: 'Infantil B', category: 'infantil', gender: 'masculino', season: '2025-26', is_active: true, coaches: [] },
      ])
      vi.mocked(playersApi.transferPlayer).mockResolvedValue({} as never)

      const { PlayerDetailPage: RealPlayerDetailPage } = await import('./PlayerDetailPage')

      render(
        <MemoryRouter initialEntries={['/teams/1/players/10']}>
          <Routes>
            <Route path="/teams/:teamId/players/:playerId" element={<RealPlayerDetailPage />} />
          </Routes>
        </MemoryRouter>
      )

      await screen.findByText('Carlos García')
      fireEvent.click(screen.getByText('Equipo'))
      await screen.findByText('Cadete A')

      fireEvent.click(screen.getByText('Cambiar de equipo'))
      await screen.findByText('Infantil B')
      fireEvent.change(screen.getByRole('combobox'), { target: { value: '2' } })
      fireEvent.click(screen.getByText('Confirmar traslado'))

      await waitFor(() => {
        expect(navigateMock).toHaveBeenCalledWith('/teams/2/players/10', { replace: true })
      })
    })
  })
})
