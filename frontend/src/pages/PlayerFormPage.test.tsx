import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { vi, describe, it, expect, beforeEach } from 'vitest'
import { PlayerFormPage } from './PlayerFormPage'
import * as playersApi from '../api/players'
import type { Player } from '../api/players'
import * as teamsApi from '../api/teams'

vi.mock('../api/players')
vi.mock('../api/teams')
const mockNavigate = vi.fn()
vi.mock('react-router-dom', async () => ({
  ...(await vi.importActual('react-router-dom')),
  useNavigate: () => mockNavigate,
}))

const mockPlayerWithPhoto = {
  id: 10, name: 'Carlos García', number: 7, position: 'base',
  birthdate: null, photo_url: '/uploads/foto.jpg', is_active: true, team_id: 1,
}

const mockPlayerNoPhoto = {
  ...mockPlayerWithPhoto,
  photo_url: null,
}

function renderEdit(player: Player = mockPlayerWithPhoto) {
  vi.mocked(playersApi.getPlayers).mockResolvedValue([player])
  return render(
    <MemoryRouter initialEntries={['/teams/1/players/10/edit']}>
      <Routes>
        <Route path="/teams/:teamId/players/:playerId/edit" element={<PlayerFormPage />} />
      </Routes>
    </MemoryRouter>
  )
}

function renderNew() {
  return render(
    <MemoryRouter initialEntries={['/teams/1/players/new']}>
      <Routes>
        <Route path="/teams/:teamId/players/new" element={<PlayerFormPage />} />
      </Routes>
    </MemoryRouter>
  )
}

describe('PlayerFormPage — foto (modo edición)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(playersApi.updatePlayer).mockResolvedValue(mockPlayerWithPhoto)
  })

  it('muestra la foto cuando el jugador tiene photo_url', async () => {
    renderEdit(mockPlayerWithPhoto)
    const img = await screen.findByRole('img', { name: 'Foto del jugador' })
    expect(img).toHaveAttribute('src', '/uploads/foto.jpg')
  })

  it('muestra placeholder cuando el jugador no tiene photo_url', async () => {
    renderEdit(mockPlayerNoPhoto)
    await screen.findByText('Carlos García')
    expect(screen.queryByRole('img', { name: 'Foto del jugador' })).not.toBeInTheDocument()
    expect(screen.getByText('Cambiar foto')).toBeInTheDocument()
  })

  it('no muestra el bloque de foto en modo nuevo', () => {
    renderNew()
    expect(screen.queryByText('Cambiar foto')).not.toBeInTheDocument()
    expect(screen.queryByRole('img', { name: 'Foto del jugador' })).not.toBeInTheDocument()
  })

  it('llama a uploadPhoto y actualiza el preview al seleccionar archivo', async () => {
    const updatedPlayer = { ...mockPlayerNoPhoto, photo_url: '/uploads/nueva.jpg' }
    vi.mocked(playersApi.uploadPhoto).mockResolvedValue(updatedPlayer)

    renderEdit(mockPlayerNoPhoto)
    await screen.findByText('Carlos García')

    const input = document.querySelector('input[type="file"]') as HTMLInputElement
    const file = new File(['img'], 'foto.png', { type: 'image/png' })
    fireEvent.change(input, { target: { files: [file] } })

    await waitFor(() => {
      const img = screen.getByRole('img', { name: 'Foto del jugador' })
      expect(img).toHaveAttribute('src', '/uploads/nueva.jpg')
    })
    expect(playersApi.uploadPhoto).toHaveBeenCalledWith(1, 10, file)
  })

  it('muestra error cuando uploadPhoto falla', async () => {
    vi.mocked(playersApi.uploadPhoto).mockRejectedValue(new Error('Error al subir foto'))

    renderEdit(mockPlayerNoPhoto)
    await screen.findByText('Carlos García')

    const input = document.querySelector('input[type="file"]') as HTMLInputElement
    fireEvent.change(input, { target: { files: [new File(['img'], 'foto.png', { type: 'image/png' })] } })

    await waitFor(() => {
      expect(screen.getByText('Error al subir la foto')).toBeInTheDocument()
    })
    expect(screen.getByText('Cambiar foto')).toBeInTheDocument()
  })

  it('muestra "Subiendo…" mientras carga la foto', async () => {
    let resolve: (p: typeof mockPlayerWithPhoto) => void
    vi.mocked(playersApi.uploadPhoto).mockReturnValue(new Promise(r => { resolve = r }))

    renderEdit(mockPlayerNoPhoto)
    await screen.findByText('Carlos García')

    const input = document.querySelector('input[type="file"]') as HTMLInputElement
    fireEvent.change(input, { target: { files: [new File(['img'], 'foto.png', { type: 'image/png' })] } })

    expect(await screen.findByText('Subiendo…')).toBeInTheDocument()
    resolve!(mockPlayerWithPhoto)
  })
})

describe('PlayerFormPage — datos de contacto', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(playersApi.updatePlayer).mockResolvedValue(mockPlayerWithPhoto)
    vi.mocked(playersApi.createPlayer).mockResolvedValue(mockPlayerWithPhoto)
  })

  it('precarga los datos de contacto en modo edición', async () => {
    const playerWithContact = {
      ...mockPlayerWithPhoto,
      dni: '12345678A', phone: '600111222', email: 'ana@example.com',
      address: 'Calle Mayor 1', father_name: 'Luis Ruiz', father_phone: '600333444',
      father_email: 'luis@example.com', mother_name: 'Marta Gómez',
      mother_phone: '600555666', mother_email: 'marta@example.com',
    }
    renderEdit(playerWithContact)
    await screen.findByText('Carlos García')
    expect(screen.getByDisplayValue('12345678A')).toBeInTheDocument()
    expect(screen.getByDisplayValue('Luis Ruiz')).toBeInTheDocument()
    expect(screen.getByDisplayValue('Marta Gómez')).toBeInTheDocument()
  })

  it('envía los datos de contacto rellenados al crear un jugador', async () => {
    renderNew()
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Nuevo Jugador' } })
    fireEvent.change(screen.getByLabelText('Dorsal'), { target: { value: '9' } })
    fireEvent.change(screen.getByLabelText('DNI'), { target: { value: '99999999R' } })
    fireEvent.change(screen.getByLabelText('Teléfono'), { target: { value: '611222333' } })
    fireEvent.click(screen.getByText('Crear jugador'))

    await waitFor(() => {
      expect(playersApi.createPlayer).toHaveBeenCalledWith(
        1,
        expect.objectContaining({ dni: '99999999R', phone: '611222333' })
      )
    })
  })

  it('vuelve a la ficha del jugador tras guardar en modo edición', async () => {
    renderEdit()
    await screen.findByText('Carlos García')
    fireEvent.click(screen.getByText('Guardar cambios'))

    await waitFor(() => {
      expect(playersApi.updatePlayer).toHaveBeenCalled()
    })
    expect(mockNavigate).toHaveBeenCalledWith('/teams/1/players/10')
  })

  it('vuelve al roster del equipo tras crear un jugador nuevo', async () => {
    renderNew()
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Nuevo Jugador' } })
    fireEvent.change(screen.getByLabelText('Dorsal'), { target: { value: '9' } })
    fireEvent.click(screen.getByText('Crear jugador'))

    await waitFor(() => {
      expect(playersApi.createPlayer).toHaveBeenCalled()
    })
    expect(mockNavigate).toHaveBeenCalledWith('/teams/1')
  })
})

describe('PlayerFormPage — sin equipo en la URL', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(teamsApi.getTeams).mockResolvedValue([
      { id: 1, name: 'Cadete A', category: 'cadete', gender: 'masculino', season: '2025-26', is_active: true, coaches: [] },
      { id: 2, name: 'Infantil B', category: 'infantil', gender: 'femenino', season: '2025-26', is_active: true, coaches: [] },
    ])
    vi.mocked(playersApi.createPlayerAny).mockResolvedValue(mockPlayerWithPhoto)
  })

  function renderNewWithoutTeam() {
    return render(
      <MemoryRouter initialEntries={['/players/new']}>
        <Routes>
          <Route path="/players/new" element={<PlayerFormPage />} />
        </Routes>
      </MemoryRouter>
    )
  }

  it('muestra un selector de equipo cuando no hay equipo en la URL', async () => {
    renderNewWithoutTeam()
    expect(await screen.findByLabelText('Equipo')).toBeInTheDocument()
  })

  it('crea el jugador con el equipo elegido y navega a /players', async () => {
    renderNewWithoutTeam()
    await screen.findByLabelText('Equipo')
    fireEvent.change(screen.getByLabelText('Equipo'), { target: { value: '2' } })
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Nuevo Jugador' } })
    fireEvent.change(screen.getByLabelText('Dorsal'), { target: { value: '11' } })
    fireEvent.click(screen.getByText('Crear jugador'))

    await waitFor(() => {
      expect(playersApi.createPlayerAny).toHaveBeenCalledWith(
        expect.objectContaining({ name: 'Nuevo Jugador', number: 11, team_id: 2 })
      )
    })
    expect(mockNavigate).toHaveBeenCalledWith('/players')
  })

  it('no muestra selector de equipo cuando sí hay equipo en la URL', () => {
    render(
      <MemoryRouter initialEntries={['/teams/1/players/new']}>
        <Routes>
          <Route path="/teams/:teamId/players/new" element={<PlayerFormPage />} />
        </Routes>
      </MemoryRouter>
    )
    expect(screen.queryByLabelText('Equipo')).not.toBeInTheDocument()
  })
})
