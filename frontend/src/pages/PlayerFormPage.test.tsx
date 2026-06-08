import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { vi, describe, it, expect, beforeEach } from 'vitest'
import { PlayerFormPage } from './PlayerFormPage'
import * as playersApi from '../api/players'
import type { Player } from '../api/players'

vi.mock('../api/players')
vi.mock('react-router-dom', async () => ({
  ...(await vi.importActual('react-router-dom')),
  useNavigate: () => vi.fn(),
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
