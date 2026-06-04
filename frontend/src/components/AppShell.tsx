import type { ReactNode } from 'react'
import { BottomNav } from './BottomNav'
import { OfflineBanner } from './OfflineBanner'

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-gray-50 pb-16">
      <OfflineBanner />
      <main>{children}</main>
      <BottomNav />
    </div>
  )
}
