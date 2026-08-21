import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { vi, describe, it, expect, beforeEach } from 'vitest'
import { TeamDetailPage } from './TeamDetailPage'
import * as teamsApi from '../api/teams'
import * as playersApi from '../api/players'
import { useAuthStore } from '../store/auth'

vi.mock('../api/teams')
vi.mock('../api/players')

const mockNavigate = vi.fn()
vi.mock('react-router-dom', async () => ({
  ...(await vi.importActual('react-router-dom')),
  useNavigate: () => mockNavigate,
}))

const team = { id: 1, name: 'Cadete Masc', category: 'cadete', gender: 'masculino', season: '2024-25', is_active: true }
const player = {
  id: 10, name: 'Carlos García', number: 7, position: 'base', birthdate: null,
  photo_url: null, is_active: true, team_id: 1, dni: null, phone: null, email: null,
  address: null, father_name: null, father_phone: null, father_email: null,
  mother_name: null, mother_phone: null, mother_email: null,
}

function renderPage() {
  vi.mocked(teamsApi.getTeam).mockResolvedValue(team)
  vi.mocked(playersApi.getPlayers).mockResolvedValue([player])
  useAuthStore.setState({ token: 'x', user: { id: 1, name: 'Admin', email: 'a@a.com', role: 'admin' } })
  return render(
    <MemoryRouter initialEntries={['/teams/1']}>
      <Routes>
        <Route path="/teams/:teamId" element={<TeamDetailPage />} />
      </Routes>
    </MemoryRouter>
  )
}

describe('TeamDetailPage — navegación a la ficha', () => {
  beforeEach(() => vi.clearAllMocks())

  it('navega a la ficha del jugador al tocar su fila', async () => {
    renderPage()
    await screen.findByText('Carlos García')
    fireEvent.click(screen.getByText('Carlos García'))
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith('/teams/1/players/10'))
  })
})
