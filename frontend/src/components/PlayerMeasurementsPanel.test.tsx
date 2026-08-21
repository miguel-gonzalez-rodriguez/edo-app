import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { vi, describe, it, expect, beforeEach } from 'vitest'
import { PlayerMeasurementsPanel } from './PlayerMeasurementsPanel'
import * as playersApi from '../api/players'

vi.mock('../api/players')

const measurement1 = {
  id: 1, player_id: 10, date: '2026-01-15',
  height_cm: 170, wingspan_cm: 172, weight_kg: 62, shoe_size: 42, created_by_id: 1,
}
const measurement2 = {
  id: 2, player_id: 10, date: '2026-03-01',
  height_cm: 172, wingspan_cm: null, weight_kg: 64, shoe_size: null, created_by_id: 1,
}

describe('PlayerMeasurementsPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('lista las mediciones ordenadas del backend (más reciente primero)', async () => {
    vi.mocked(playersApi.getMeasurements).mockResolvedValue([measurement2, measurement1])
    render(<PlayerMeasurementsPanel teamId={1} playerId={10} />)
    await screen.findByText('170')
    const rows = screen.getAllByTestId('measurement-row')
    expect(rows).toHaveLength(2)
    expect(rows[0]).toHaveTextContent('2026-03-01')
  })

  it('muestra un mensaje cuando no hay mediciones', async () => {
    vi.mocked(playersApi.getMeasurements).mockResolvedValue([])
    render(<PlayerMeasurementsPanel teamId={1} playerId={10} />)
    expect(await screen.findByText('Sin mediciones registradas')).toBeInTheDocument()
  })

  it('crea una medición y refresca la lista', async () => {
    vi.mocked(playersApi.getMeasurements)
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([measurement1])
    vi.mocked(playersApi.createMeasurement).mockResolvedValue(measurement1)

    render(<PlayerMeasurementsPanel teamId={1} playerId={10} />)
    await screen.findByText('Sin mediciones registradas')

    fireEvent.click(screen.getByText('+ Añadir medición'))
    fireEvent.change(screen.getByLabelText('Altura (cm)'), { target: { value: '170' } })
    fireEvent.click(screen.getByText('Guardar'))

    await waitFor(() => {
      expect(playersApi.createMeasurement).toHaveBeenCalledWith(
        1, 10, expect.objectContaining({ height_cm: 170 })
      )
    })
    expect(playersApi.getMeasurements).toHaveBeenCalledTimes(2)
  })

  it('elimina una medición', async () => {
    vi.mocked(playersApi.getMeasurements).mockResolvedValue([measurement1])
    vi.mocked(playersApi.deleteMeasurement).mockResolvedValue(undefined)

    render(<PlayerMeasurementsPanel teamId={1} playerId={10} />)
    await screen.findByText('170')
    fireEvent.click(screen.getByLabelText('Eliminar medición del 2026-01-15'))

    await waitFor(() => {
      expect(playersApi.deleteMeasurement).toHaveBeenCalledWith(1, 10, 1)
    })
  })

  it('edita una medición existente precargando sus valores', async () => {
    vi.mocked(playersApi.getMeasurements)
      .mockResolvedValueOnce([measurement1])
      .mockResolvedValueOnce([{ ...measurement1, height_cm: 175 }])
    vi.mocked(playersApi.updateMeasurement).mockResolvedValue({ ...measurement1, height_cm: 175 })

    render(<PlayerMeasurementsPanel teamId={1} playerId={10} />)
    await screen.findByText('170')

    fireEvent.click(screen.getByLabelText('Editar medición del 2026-01-15'))
    const heightInput = screen.getByLabelText('Altura (cm)') as HTMLInputElement
    expect(heightInput.value).toBe('170')
    fireEvent.change(heightInput, { target: { value: '175' } })
    fireEvent.click(screen.getByText('Guardar'))

    await waitFor(() => {
      expect(playersApi.updateMeasurement).toHaveBeenCalledWith(
        1, 10, 1, expect.objectContaining({ height_cm: 175 })
      )
    })
  })
})
