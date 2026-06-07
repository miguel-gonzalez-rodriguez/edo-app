import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { vi, describe, it, expect, beforeEach } from 'vitest'
import { CoachesPage } from './CoachesPage'
import * as usersApi from '../api/users'
import * as teamsApi from '../api/teams'

vi.mock('../api/users')
vi.mock('../api/teams')
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom')
  return { ...actual, useNavigate: () => vi.fn() }
})

const mockCoaches = [
  { id: 2, name: 'María García', email: 'maria@club.com', role: 'coach' as const, is_active: true },
  { id: 3, name: 'Juan López', email: 'juan@club.com', role: 'coach' as const, is_active: false },
]
const mockTeams = [
  { id: 1, name: 'Cadete A', category: 'Cadete', gender: 'masculino' as const, season: '2024-25', is_active: true, coaches: [{ id: 2, name: 'María García', email: 'maria@club.com', role: 'coach', is_active: true }] },
  { id: 2, name: 'Infantil 2012', category: 'Infantil', gender: 'masculino' as const, season: '2026-27', is_active: true, coaches: [] },
]

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(usersApi.getUsers).mockResolvedValue(mockCoaches)
  vi.mocked(teamsApi.getTeams).mockResolvedValue(mockTeams)
  vi.mocked(usersApi.updateUser).mockResolvedValue({ ...mockCoaches[0], is_active: false })
  vi.mocked(usersApi.createUser).mockResolvedValue({ id: 4, name: 'Nuevo', email: 'nuevo@club.com', role: 'coach', is_active: true })
})

describe('CoachesPage', () => {
  it('muestra la lista de entrenadores', async () => {
    render(<MemoryRouter><CoachesPage /></MemoryRouter>)
    expect(await screen.findByText('María García')).toBeInTheDocument()
    expect(screen.getByText('Juan López')).toBeInTheDocument()
    expect(screen.getByText('maria@club.com')).toBeInTheDocument()
  })

  it('muestra los equipos asignados a cada entrenador', async () => {
    render(<MemoryRouter><CoachesPage /></MemoryRouter>)
    await screen.findByText('María García')
    expect(screen.getByText(/Cadete A/)).toBeInTheDocument()
  })

  it('muestra etiqueta Inactivo para entrenadores desactivados', async () => {
    render(<MemoryRouter><CoachesPage /></MemoryRouter>)
    await screen.findByText('Juan López')
    expect(screen.getByText('Inactivo')).toBeInTheDocument()
  })

  it('llama a updateUser al pulsar Desactivar', async () => {
    render(<MemoryRouter><CoachesPage /></MemoryRouter>)
    await screen.findByText('María García')
    fireEvent.click(screen.getByRole('button', { name: 'Desactivar' }))
    await waitFor(() =>
      expect(usersApi.updateUser).toHaveBeenCalledWith(2, { is_active: false })
    )
  })

  it('muestra formulario de nuevo entrenador al pulsar el botón', async () => {
    render(<MemoryRouter><CoachesPage /></MemoryRouter>)
    await screen.findByText('María García')
    fireEvent.click(screen.getByRole('button', { name: '+ Nuevo' }))
    expect(screen.getByPlaceholderText('Nombre')).toBeInTheDocument()
    expect(screen.getByPlaceholderText('Email')).toBeInTheDocument()
    expect(screen.getByPlaceholderText('Contraseña')).toBeInTheDocument()
  })
})
