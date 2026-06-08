import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest'
import { LiveMatchPage } from './LiveMatchPage'
import * as matchesApi from '../api/matches'
import * as playersApi from '../api/players'

vi.mock('../api/matches')
vi.mock('../api/players')

const mockQueueEvent = vi.fn()
const mockQueueShot = vi.fn()

vi.mock('../store/offline', () => ({
  useOfflineStore: () => ({ queueEvent: mockQueueEvent, queueShot: mockQueueShot }),
}))

const mockMatch = {
  id: 1, team_id: 1, opponent: 'Rival FC', date: '2026-06-08',
  location: null, score_us: null, score_them: null, notes: null,
  stats: [], shot_attempts: [], events: [],
}

const mockPlayers = [
  { id: 1, name: 'García', number: 4, position: 'base', birthdate: null, photo_url: null, is_active: true, team_id: 1 },
]

function renderPage() {
  vi.mocked(matchesApi.getMatch).mockResolvedValue(mockMatch)
  vi.mocked(playersApi.getPlayers).mockResolvedValue(mockPlayers)
  vi.mocked(matchesApi.recordEvent).mockResolvedValue(undefined as never)
  vi.mocked(matchesApi.recordShot).mockResolvedValue(undefined as never)
  return render(
    <MemoryRouter initialEntries={['/matches/1/live?teamId=1']}>
      <Routes>
        <Route path="/matches/:matchId/live" element={<LiveMatchPage />} />
      </Routes>
    </MemoryRouter>
  )
}

describe('LiveMatchPage — offline handling', () => {
  let onlineSpy: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    vi.clearAllMocks()
    onlineSpy = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
  })

  afterEach(() => {
    onlineSpy.mockRestore()
  })

  it('offline: registrar evento no llama a recordEvent, llama a queueEvent y resetea', async () => {
    onlineSpy.mockReturnValue(false)
    renderPage()
    await screen.findByText('#4')
    fireEvent.click(screen.getByText('#4'))
    await screen.findByText('Reb')
    fireEvent.click(screen.getByText('Reb'))
    await waitFor(() => expect(mockQueueEvent).toHaveBeenCalledOnce())
    expect(matchesApi.recordEvent).not.toHaveBeenCalled()
    expect(mockQueueEvent).toHaveBeenCalledWith({
      teamId: 1, matchId: 1, player_id: 1, event_type: 'rebound', quarter: 1,
    })
    await screen.findByText('#4')
  })

  it('offline: registrar tiro libre llama a queueShot, no a recordShot, y resetea', async () => {
    onlineSpy.mockReturnValue(false)
    renderPage()
    await screen.findByText('#4')
    fireEvent.click(screen.getByText('#4'))
    await screen.findByText('TL')
    fireEvent.click(screen.getByText('TL'))
    await screen.findByText('✓ Anotado')
    fireEvent.click(screen.getByText('✓ Anotado'))
    await waitFor(() => expect(mockQueueShot).toHaveBeenCalledOnce())
    expect(matchesApi.recordShot).not.toHaveBeenCalled()
    expect(mockQueueShot).toHaveBeenCalledWith({
      teamId: 1, matchId: 1, player_id: 1, shot_type: 'free_throw', zone: null, made: true, quarter: 1,
    })
    await screen.findByText('#4')
  })

  it('online + recordEvent falla: llama a queueEvent como fallback', async () => {
    renderPage()
    vi.mocked(matchesApi.recordEvent).mockRejectedValue(new Error('network error'))
    await screen.findByText('#4')
    fireEvent.click(screen.getByText('#4'))
    await screen.findByText('Reb')
    fireEvent.click(screen.getByText('Reb'))
    await waitFor(() => expect(mockQueueEvent).toHaveBeenCalledOnce())
    expect(matchesApi.recordEvent).toHaveBeenCalledOnce()
    expect(mockQueueEvent).toHaveBeenCalledWith({
      teamId: 1, matchId: 1, player_id: 1, event_type: 'rebound', quarter: 1,
    })
  })

  it('online + recordShot falla: llama a queueShot como fallback', async () => {
    renderPage()
    vi.mocked(matchesApi.recordShot).mockRejectedValue(new Error('network error'))
    await screen.findByText('#4')
    fireEvent.click(screen.getByText('#4'))
    await screen.findByText('TL')
    fireEvent.click(screen.getByText('TL'))
    await screen.findByText('✓ Anotado')
    fireEvent.click(screen.getByText('✓ Anotado'))
    await waitFor(() => expect(mockQueueShot).toHaveBeenCalledOnce())
    expect(matchesApi.recordShot).toHaveBeenCalledOnce()
    expect(mockQueueShot).toHaveBeenCalledWith({
      teamId: 1, matchId: 1, player_id: 1, shot_type: 'free_throw', zone: null, made: true, quarter: 1,
    })
  })

  it('online: evento guardado correctamente llama a recordEvent, no a queueEvent', async () => {
    renderPage()
    await screen.findByText('#4')
    fireEvent.click(screen.getByText('#4'))
    await screen.findByText('Reb')
    fireEvent.click(screen.getByText('Reb'))
    await waitFor(() => expect(matchesApi.recordEvent).toHaveBeenCalledOnce())
    expect(mockQueueEvent).not.toHaveBeenCalled()
  })
})
