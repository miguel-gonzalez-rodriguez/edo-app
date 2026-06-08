import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { EventType, ShotType, ShotZone } from '../api/matches'

export interface PendingAttendance {
  id: string
  teamId: number
  sessionId: number
  records: Array<{ player_id: number; present: boolean; notes?: string }>
  timestamp: number
}

export interface PendingEvent {
  id: string
  teamId: number
  matchId: number
  player_id: number
  event_type: EventType
  quarter: number
  timestamp: number
}

export interface PendingShot {
  id: string
  teamId: number
  matchId: number
  player_id: number
  shot_type: ShotType
  zone: ShotZone | null
  made: boolean
  quarter: number
  timestamp: number
}

interface OfflineState {
  pendingAttendance: PendingAttendance[]
  pendingEvents: PendingEvent[]
  pendingShots: PendingShot[]
  queue: (item: Omit<PendingAttendance, 'id' | 'timestamp'>) => void
  removeAttendance: (id: string) => void
  queueEvent: (item: Omit<PendingEvent, 'id' | 'timestamp'>) => void
  removeEvent: (id: string) => void
  queueShot: (item: Omit<PendingShot, 'id' | 'timestamp'>) => void
  removeShot: (id: string) => void
}

export const useOfflineStore = create<OfflineState>()(
  persist(
    (set) => ({
      pendingAttendance: [],
      pendingEvents: [],
      pendingShots: [],
      queue: (item) =>
        set((s) => ({
          pendingAttendance: [...s.pendingAttendance, { ...item, id: crypto.randomUUID(), timestamp: Date.now() }],
        })),
      removeAttendance: (id) =>
        set((s) => ({ pendingAttendance: s.pendingAttendance.filter((x) => x.id !== id) })),
      queueEvent: (item) =>
        set((s) => ({
          pendingEvents: [...s.pendingEvents, { ...item, id: crypto.randomUUID(), timestamp: Date.now() }],
        })),
      removeEvent: (id) =>
        set((s) => ({ pendingEvents: s.pendingEvents.filter((x) => x.id !== id) })),
      queueShot: (item) =>
        set((s) => ({
          pendingShots: [...s.pendingShots, { ...item, id: crypto.randomUUID(), timestamp: Date.now() }],
        })),
      removeShot: (id) =>
        set((s) => ({ pendingShots: s.pendingShots.filter((x) => x.id !== id) })),
    }),
    { name: 'edo-offline' }
  )
)
