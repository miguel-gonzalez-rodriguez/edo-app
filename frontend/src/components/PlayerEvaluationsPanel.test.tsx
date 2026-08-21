import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { vi, describe, it, expect, beforeEach } from 'vitest'
import { PlayerEvaluationsPanel } from './PlayerEvaluationsPanel'
import * as playersApi from '../api/players'

vi.mock('../api/players')

const evaluation1 = { id: 1, player_id: 10, date: '2026-02-01', score: 4, notes: 'Buena progresión', created_by_id: 1 }
const evaluation2 = { id: 2, player_id: 10, date: '2026-04-01', score: 5, notes: null, created_by_id: 1 }

describe('PlayerEvaluationsPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('lista las evaluaciones con su puntuación', async () => {
    vi.mocked(playersApi.getEvaluations).mockResolvedValue([evaluation2, evaluation1])
    render(<PlayerEvaluationsPanel teamId={1} playerId={10} />)
    await screen.findByText('Buena progresión')
    const rows = screen.getAllByTestId('evaluation-row')
    expect(rows).toHaveLength(2)
    expect(rows[0]).toHaveTextContent('2026-04-01')
  })

  it('muestra un mensaje cuando no hay evaluaciones', async () => {
    vi.mocked(playersApi.getEvaluations).mockResolvedValue([])
    render(<PlayerEvaluationsPanel teamId={1} playerId={10} />)
    expect(await screen.findByText('Sin evaluaciones registradas')).toBeInTheDocument()
  })

  it('crea una evaluación con puntuación y notas, y refresca la lista', async () => {
    vi.mocked(playersApi.getEvaluations)
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([evaluation1])
    vi.mocked(playersApi.createEvaluation).mockResolvedValue(evaluation1)

    render(<PlayerEvaluationsPanel teamId={1} playerId={10} />)
    await screen.findByText('Sin evaluaciones registradas')

    fireEvent.click(screen.getByText('+ Añadir evaluación'))
    fireEvent.click(screen.getByLabelText('Puntuación 4'))
    fireEvent.change(screen.getByLabelText('Notas'), { target: { value: 'Buena progresión' } })
    fireEvent.click(screen.getByText('Guardar'))

    await waitFor(() => {
      expect(playersApi.createEvaluation).toHaveBeenCalledWith(
        1, 10, expect.objectContaining({ score: 4, notes: 'Buena progresión' })
      )
    })
    expect(playersApi.getEvaluations).toHaveBeenCalledTimes(2)
  })

  it('elimina una evaluación', async () => {
    vi.mocked(playersApi.getEvaluations).mockResolvedValue([evaluation1])
    vi.mocked(playersApi.deleteEvaluation).mockResolvedValue(undefined)

    render(<PlayerEvaluationsPanel teamId={1} playerId={10} />)
    await screen.findByText('Buena progresión')
    fireEvent.click(screen.getByLabelText('Eliminar evaluación del 2026-02-01'))

    await waitFor(() => {
      expect(playersApi.deleteEvaluation).toHaveBeenCalledWith(1, 10, 1)
    })
  })

  it('edita una evaluación existente precargando sus valores', async () => {
    vi.mocked(playersApi.getEvaluations)
      .mockResolvedValueOnce([evaluation1])
      .mockResolvedValueOnce([{ ...evaluation1, score: 5 }])
    vi.mocked(playersApi.updateEvaluation).mockResolvedValue({ ...evaluation1, score: 5 })

    render(<PlayerEvaluationsPanel teamId={1} playerId={10} />)
    await screen.findByText('Buena progresión')

    fireEvent.click(screen.getByLabelText('Editar evaluación del 2026-02-01'))
    expect((screen.getByLabelText('Notas') as HTMLTextAreaElement).value).toBe('Buena progresión')
    fireEvent.click(screen.getByLabelText('Puntuación 5'))
    fireEvent.click(screen.getByText('Guardar'))

    await waitFor(() => {
      expect(playersApi.updateEvaluation).toHaveBeenCalledWith(
        1, 10, 1, expect.objectContaining({ score: 5 })
      )
    })
  })
})
