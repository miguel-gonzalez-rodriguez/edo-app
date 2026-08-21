import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { vi, describe, it, expect, beforeEach } from 'vitest'
import { AttendancePage } from './AttendancePage'
import * as trainingApi from '../api/training'
import * as playersApi from '../api/players'

vi.mock('../api/training')
vi.mock('../api/players')
vi.mock('react-router-dom', async () => ({
  ...(await vi.importActual('react-router-dom')),
  useNavigate: () => vi.fn(),
}))

const teamRecord = {
  id: 1, player_id: 10, present: false, notes: null,
  player_name: 'Carlos García', player_number: 7, player_team_id: 1,
}
const guestRecord = {
  id: 2, player_id: 20, present: false, notes: null,
  player_name: 'Juan Pérez', player_number: 9, player_team_id: 2,
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/training/sessions/5/attendance?team=1']}>
      <Routes>
        <Route path="/training/sessions/:sessionId/attendance" element={<AttendancePage />} />
      </Routes>
    </MemoryRouter>
  )
}

describe('AttendancePage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    Object.defineProperty(navigator, 'onLine', { value: true, writable: true })
  })

  it('separa jugadores del equipo e invitados en dos secciones', async () => {
    vi.mocked(trainingApi.getAttendance).mockResolvedValue([teamRecord, guestRecord])
    renderPage()
    await screen.findByText('Carlos García')
    expect(screen.getByText('Jugadores del equipo')).toBeInTheDocument()
    expect(screen.getByText('Invitados')).toBeInTheDocument()
    expect(screen.getByText('Juan Pérez')).toBeInTheDocument()
  })

  it('no muestra la sección de invitados si no hay ninguno', async () => {
    vi.mocked(trainingApi.getAttendance).mockResolvedValue([teamRecord])
    renderPage()
    await screen.findByText('Carlos García')
    expect(screen.queryByText('Invitados')).not.toBeInTheDocument()
  })

  it('muestra el botón de quitar solo en filas de invitados', async () => {
    vi.mocked(trainingApi.getAttendance).mockResolvedValue([teamRecord, guestRecord])
    renderPage()
    await screen.findByText('Carlos García')
    expect(screen.getByLabelText('Quitar a Juan Pérez')).toBeInTheDocument()
    expect(screen.queryByLabelText('Quitar a Carlos García')).not.toBeInTheDocument()
  })

  it('añade un invitado seleccionado en el buscador', async () => {
    vi.mocked(trainingApi.getAttendance).mockResolvedValue([teamRecord])
    vi.mocked(playersApi.searchPlayers).mockResolvedValue([
      { id: 20, name: 'Juan Pérez', number: 9, team_id: 2, team_name: 'Infantil 2012' },
    ])
    vi.mocked(trainingApi.addGuestAttendance).mockResolvedValue([teamRecord, guestRecord])

    renderPage()
    await screen.findByText('Carlos García')
    fireEvent.click(screen.getByText('+ Añadir invitado'))
    fireEvent.change(screen.getByPlaceholderText('Buscar jugador por nombre…'), { target: { value: 'Juan' } })

    const option = await screen.findByRole('button', { name: /Juan Pérez/ })
    fireEvent.click(option)

    await waitFor(() => {
      expect(trainingApi.addGuestAttendance).toHaveBeenCalledWith(1, 5, 20)
    })
    expect(await screen.findByText('Invitados')).toBeInTheDocument()
  })

  it('quita a un invitado de la lista', async () => {
    vi.mocked(trainingApi.getAttendance).mockResolvedValue([teamRecord, guestRecord])
    vi.mocked(trainingApi.removeAttendance).mockResolvedValue(undefined)

    renderPage()
    await screen.findByText('Juan Pérez')
    fireEvent.click(screen.getByLabelText('Quitar a Juan Pérez'))

    await waitFor(() => {
      expect(trainingApi.removeAttendance).toHaveBeenCalledWith(1, 5, 20)
    })
    await waitFor(() => expect(screen.queryByText('Juan Pérez')).not.toBeInTheDocument())
  })

  it('deshabilita "Añadir invitado" sin conexión', async () => {
    Object.defineProperty(navigator, 'onLine', { value: false, writable: true })
    vi.mocked(trainingApi.getAttendance).mockResolvedValue([teamRecord])
    renderPage()
    await screen.findByText('Carlos García')
    expect(screen.getByText('+ Añadir invitado')).toBeDisabled()
  })

  it('marca presente/ausente al tocar la fila', async () => {
    vi.mocked(trainingApi.getAttendance).mockResolvedValue([teamRecord])
    renderPage()
    await screen.findByText('Carlos García')
    fireEvent.click(screen.getByText('Carlos García'))
    expect(screen.getByText('1 / 1 presentes')).toBeInTheDocument()
  })

  it('conserva los toggles locales sin guardar al añadir un invitado', async () => {
    vi.mocked(trainingApi.getAttendance).mockResolvedValue([teamRecord])
    vi.mocked(playersApi.searchPlayers).mockResolvedValue([
      { id: 20, name: 'Juan Pérez', number: 9, team_id: 2, team_name: 'Infantil 2012' },
    ])
    // El servidor no conoce el toggle local en curso: sigue marcando a Carlos como ausente.
    vi.mocked(trainingApi.addGuestAttendance).mockResolvedValue([
      { ...teamRecord, present: false },
      guestRecord,
    ])

    renderPage()
    await screen.findByText('Carlos García')

    // Toggle local a presente, sin guardar todavía.
    fireEvent.click(screen.getByText('Carlos García'))
    expect(screen.getByText('1 / 1 presentes')).toBeInTheDocument()

    fireEvent.click(screen.getByText('+ Añadir invitado'))
    fireEvent.change(screen.getByPlaceholderText('Buscar jugador por nombre…'), { target: { value: 'Juan' } })
    const option = await screen.findByRole('button', { name: /Juan Pérez/ })
    fireEvent.click(option)

    await waitFor(() => {
      expect(trainingApi.addGuestAttendance).toHaveBeenCalledWith(1, 5, 20)
    })
    await screen.findByText('Invitados')

    // El toggle local de Carlos no debe haberse perdido al mezclar con la respuesta del servidor
    // (el invitado nuevo llega ausente del servidor, así que el total de presentes es 1 de 2).
    expect(screen.getByText('1 / 2 presentes')).toBeInTheDocument()
  })

  it('muestra el equipo de origen del invitado tras añadirlo por búsqueda', async () => {
    vi.mocked(trainingApi.getAttendance).mockResolvedValue([teamRecord])
    vi.mocked(playersApi.searchPlayers).mockResolvedValue([
      { id: 20, name: 'Juan Pérez', number: 9, team_id: 2, team_name: 'Infantil 2012' },
    ])
    vi.mocked(trainingApi.addGuestAttendance).mockResolvedValue([teamRecord, guestRecord])

    renderPage()
    await screen.findByText('Carlos García')
    fireEvent.click(screen.getByText('+ Añadir invitado'))
    fireEvent.change(screen.getByPlaceholderText('Buscar jugador por nombre…'), { target: { value: 'Juan' } })
    const option = await screen.findByRole('button', { name: /Juan Pérez/ })
    fireEvent.click(option)

    await waitFor(() => {
      expect(trainingApi.addGuestAttendance).toHaveBeenCalledWith(1, 5, 20)
    })
    expect(await screen.findByText('Juan Pérez (Infantil 2012)')).toBeInTheDocument()
  })

  it('muestra una alerta si falla al añadir un invitado', async () => {
    const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {})
    vi.mocked(trainingApi.getAttendance).mockResolvedValue([teamRecord])
    vi.mocked(playersApi.searchPlayers).mockResolvedValue([
      { id: 20, name: 'Juan Pérez', number: 9, team_id: 2, team_name: 'Infantil 2012' },
    ])
    vi.mocked(trainingApi.addGuestAttendance).mockRejectedValue(new Error('network error'))

    renderPage()
    await screen.findByText('Carlos García')
    fireEvent.click(screen.getByText('+ Añadir invitado'))
    fireEvent.change(screen.getByPlaceholderText('Buscar jugador por nombre…'), { target: { value: 'Juan' } })
    const option = await screen.findByRole('button', { name: /Juan Pérez/ })
    fireEvent.click(option)

    await waitFor(() => {
      expect(alertSpy).toHaveBeenCalledWith('Error al añadir el invitado. Inténtalo de nuevo.')
    })
    alertSpy.mockRestore()
  })

  it('muestra una alerta si falla al quitar un invitado', async () => {
    const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {})
    vi.mocked(trainingApi.getAttendance).mockResolvedValue([teamRecord, guestRecord])
    vi.mocked(trainingApi.removeAttendance).mockRejectedValue(new Error('network error'))

    renderPage()
    await screen.findByText('Juan Pérez')
    fireEvent.click(screen.getByLabelText('Quitar a Juan Pérez'))

    await waitFor(() => {
      expect(alertSpy).toHaveBeenCalledWith('Error al quitar al invitado. Inténtalo de nuevo.')
    })
    // El invitado no se elimina de la lista local al fallar.
    expect(screen.getByText('Juan Pérez')).toBeInTheDocument()
    alertSpy.mockRestore()
  })
})
