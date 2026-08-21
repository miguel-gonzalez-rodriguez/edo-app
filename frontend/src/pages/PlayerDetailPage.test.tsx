import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { vi, describe, it, expect, beforeEach } from 'vitest'
import { PlayerDetailPage } from './PlayerDetailPage'
import * as playersApi from '../api/players'

vi.mock('../api/players')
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
  useNavigate: () => vi.fn(),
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

  it('cambia a la pestaña de Equipo al pulsarla', async () => {
    renderPage()
    await screen.findByText('Carlos García')
    fireEvent.click(screen.getByText('Equipo'))
    await waitFor(() => expect(screen.getByText('panel-equipo')).toBeInTheDocument())
  })
})
