import { describe, it, expect, beforeEach } from 'vitest'
import { useOfflineStore } from './offline'

beforeEach(() => {
  useOfflineStore.setState({
    pendingAttendance: [],
    pendingEvents: [],
    pendingShots: [],
  })
})

describe('useOfflineStore — attendance', () => {
  it('queue añade item con id y timestamp a pendingAttendance', () => {
    useOfflineStore.getState().queue({ teamId: 1, sessionId: 2, records: [{ player_id: 3, present: true }] })
    const { pendingAttendance } = useOfflineStore.getState()
    expect(pendingAttendance).toHaveLength(1)
    expect(pendingAttendance[0].id).toBeDefined()
    expect(pendingAttendance[0].timestamp).toBeGreaterThan(0)
    expect(pendingAttendance[0].teamId).toBe(1)
  })

  it('removeAttendance elimina item por id de pendingAttendance', () => {
    useOfflineStore.getState().queue({ teamId: 1, sessionId: 2, records: [] })
    const id = useOfflineStore.getState().pendingAttendance[0].id
    useOfflineStore.getState().removeAttendance(id)
    expect(useOfflineStore.getState().pendingAttendance).toHaveLength(0)
  })
})

describe('useOfflineStore — events', () => {
  it('queueEvent añade item con id y timestamp a pendingEvents', () => {
    useOfflineStore.getState().queueEvent({ teamId: 1, matchId: 5, player_id: 3, event_type: 'rebound', quarter: 2 })
    const { pendingEvents } = useOfflineStore.getState()
    expect(pendingEvents).toHaveLength(1)
    expect(pendingEvents[0].id).toBeDefined()
    expect(pendingEvents[0].timestamp).toBeGreaterThan(0)
    expect(pendingEvents[0].event_type).toBe('rebound')
    expect(pendingEvents[0].matchId).toBe(5)
  })

  it('removeEvent elimina item por id de pendingEvents', () => {
    useOfflineStore.getState().queueEvent({ teamId: 1, matchId: 5, player_id: 3, event_type: 'rebound', quarter: 2 })
    const id = useOfflineStore.getState().pendingEvents[0].id
    useOfflineStore.getState().removeEvent(id)
    expect(useOfflineStore.getState().pendingEvents).toHaveLength(0)
  })
})

describe('useOfflineStore — shots', () => {
  it('queueShot añade item con id y timestamp a pendingShots', () => {
    useOfflineStore.getState().queueShot({ teamId: 1, matchId: 5, player_id: 3, shot_type: 'two_point', zone: 'paint_center', made: true, quarter: 1 })
    const { pendingShots } = useOfflineStore.getState()
    expect(pendingShots).toHaveLength(1)
    expect(pendingShots[0].id).toBeDefined()
    expect(pendingShots[0].timestamp).toBeGreaterThan(0)
    expect(pendingShots[0].made).toBe(true)
    expect(pendingShots[0].shot_type).toBe('two_point')
  })

  it('removeShot elimina item por id de pendingShots', () => {
    useOfflineStore.getState().queueShot({ teamId: 1, matchId: 5, player_id: 3, shot_type: 'free_throw', zone: null, made: false, quarter: 1 })
    const id = useOfflineStore.getState().pendingShots[0].id
    useOfflineStore.getState().removeShot(id)
    expect(useOfflineStore.getState().pendingShots).toHaveLength(0)
  })
})
