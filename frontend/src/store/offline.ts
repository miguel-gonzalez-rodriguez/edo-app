import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export interface PendingAttendance {
  id: string
  teamId: number
  sessionId: number
  records: Array<{ player_id: number; present: boolean; notes?: string }>
  timestamp: number
}

interface OfflineState {
  pendingAttendance: PendingAttendance[]
  queue: (item: Omit<PendingAttendance, 'id' | 'timestamp'>) => void
  remove: (id: string) => void
}

export const useOfflineStore = create<OfflineState>()(
  persist(
    (set) => ({
      pendingAttendance: [],
      queue: (item) =>
        set((s) => ({
          pendingAttendance: [
            ...s.pendingAttendance,
            {
              ...item,
              id: crypto.randomUUID(),
              timestamp: Date.now(),
            },
          ],
        })),
      remove: (id) =>
        set((s) => ({
          pendingAttendance: s.pendingAttendance.filter((x) => x.id !== id),
        })),
    }),
    { name: 'edo-offline' }
  )
)
