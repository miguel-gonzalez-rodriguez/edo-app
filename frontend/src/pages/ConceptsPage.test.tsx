import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { vi, describe, it, expect, beforeEach } from 'vitest'
import { ConceptsPage } from './ConceptsPage'
import * as conceptsApi from '../api/concepts'

vi.mock('../api/concepts')
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom')
  return { ...actual, useNavigate: () => vi.fn() }
})

const mockConcepts = [
  { id: 1, name: 'bote' },
  { id: 2, name: 'pase' },
  { id: 3, name: 'tiro' },
]

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(conceptsApi.getConcepts).mockResolvedValue(mockConcepts)
  vi.mocked(conceptsApi.createConcept).mockResolvedValue({ id: 4, name: 'defensa' })
  vi.mocked(conceptsApi.deleteConcept).mockResolvedValue(undefined)
})

describe('ConceptsPage', () => {
  it('lista los conceptos existentes', async () => {
    render(<MemoryRouter><ConceptsPage /></MemoryRouter>)
    expect(await screen.findByText('bote')).toBeInTheDocument()
    expect(screen.getByText('pase')).toBeInTheDocument()
    expect(screen.getByText('tiro')).toBeInTheDocument()
  })

  it('crea un concepto al enviar el formulario', async () => {
    render(<MemoryRouter><ConceptsPage /></MemoryRouter>)
    await screen.findByText('bote')
    fireEvent.change(screen.getByPlaceholderText('Nuevo concepto…'), { target: { value: 'defensa' } })
    fireEvent.click(screen.getByRole('button', { name: 'Añadir' }))
    await waitFor(() =>
      expect(conceptsApi.createConcept).toHaveBeenCalledWith('defensa')
    )
  })

  it('elimina un concepto al pulsar ×', async () => {
    render(<MemoryRouter><ConceptsPage /></MemoryRouter>)
    await screen.findByText('bote')
    const deleteButtons = screen.getAllByRole('button', { name: '×' })
    fireEvent.click(deleteButtons[0])
    await waitFor(() =>
      expect(conceptsApi.deleteConcept).toHaveBeenCalledWith(1)
    )
  })

  it('vacía el input tras crear un concepto', async () => {
    render(<MemoryRouter><ConceptsPage /></MemoryRouter>)
    await screen.findByText('bote')
    const input = screen.getByPlaceholderText('Nuevo concepto…')
    fireEvent.change(input, { target: { value: 'defensa' } })
    fireEvent.click(screen.getByRole('button', { name: 'Añadir' }))
    await waitFor(() => expect(conceptsApi.createConcept).toHaveBeenCalled())
    expect(input).toHaveValue('')
  })
})
