import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { useEffect } from 'react'
import { LoginPage } from './pages/LoginPage'
import { DashboardPage } from './pages/DashboardPage'
import { TeamsPage } from './pages/TeamsPage'
import { TeamDetailPage } from './pages/TeamDetailPage'
import { PlayerFormPage } from './pages/PlayerFormPage'
import { PlayerDetailPage } from './pages/PlayerDetailPage'
import { PlayersPage } from './pages/PlayersPage'
import { ExercisesPage } from './pages/ExercisesPage'
import { ExerciseDetailPage } from './pages/ExerciseDetailPage'
import { TrainingPage } from './pages/TrainingPage'
import { NewSessionPage } from './pages/NewSessionPage'
import { SessionDetailPage } from './pages/SessionDetailPage'
import { AttendancePage } from './pages/AttendancePage'
import { MatchesPage } from './pages/MatchesPage'
import { NewMatchPage } from './pages/NewMatchPage'
import { MatchDetailPage } from './pages/MatchDetailPage'
import { LiveMatchPage } from './pages/LiveMatchPage'
import { ConfigPage } from './pages/ConfigPage'
import { CoachesPage } from './pages/CoachesPage'
import { SeasonsPage } from './pages/SeasonsPage'
import { ConceptsPage } from './pages/ConceptsPage'
import { StatsPage } from './pages/StatsPage'
import { TeamStatsPage } from './pages/TeamStatsPage'
import { PlayerStatsPage } from './pages/PlayerStatsPage'
import { ProtectedRoute, AdminRoute } from './components/ProtectedRoute'
import { AppShell } from './components/AppShell'
import { useOfflineStore } from './store/offline'
import { saveAttendance } from './api/training'
import { recordEvent, recordShot } from './api/matches'

function useSyncOffline() {
  const {
    pendingAttendance, removeAttendance,
    pendingEvents, removeEvent,
    pendingShots, removeShot,
  } = useOfflineStore()

  useEffect(() => {
    async function sync() {
      for (const item of pendingAttendance) {
        try {
          await saveAttendance(item.teamId, item.sessionId, item.records)
          removeAttendance(item.id)
        } catch {}
      }
      for (const item of pendingEvents) {
        try {
          await recordEvent(item.teamId, item.matchId, { player_id: item.player_id, event_type: item.event_type, quarter: item.quarter })
          removeEvent(item.id)
        } catch {}
      }
      for (const item of pendingShots) {
        try {
          await recordShot(item.teamId, item.matchId, { player_id: item.player_id, shot_type: item.shot_type, zone: item.zone ?? undefined, made: item.made, quarter: item.quarter })
          removeShot(item.id)
        } catch {}
      }
    }

    const hasWork = pendingAttendance.length > 0 || pendingEvents.length > 0 || pendingShots.length > 0
    if (navigator.onLine && hasWork) sync()
    window.addEventListener('online', sync)
    return () => window.removeEventListener('online', sync)
  }, [pendingAttendance, pendingEvents, pendingShots, removeAttendance, removeEvent, removeShot])
}

function AppWithSync() {
  useSyncOffline()
  return null
}

export function App() {
  return (
    <BrowserRouter>
      <AppWithSync />
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route
          path="/*"
          element={
            <ProtectedRoute>
              <AppShell>
                <Routes>
                  <Route path="/" element={<DashboardPage />} />
                  <Route path="/teams" element={<TeamsPage />} />
                  <Route path="/teams/:teamId" element={<TeamDetailPage />} />
                  <Route path="/teams/:teamId/players/:playerId" element={<PlayerDetailPage />} />
                  <Route path="/teams/:teamId/players/new" element={<PlayerFormPage />} />
                  <Route path="/teams/:teamId/players/:playerId/edit" element={<PlayerFormPage />} />
                  <Route path="/players" element={<PlayersPage />} />
                  <Route path="/players/new" element={<PlayerFormPage />} />
                  <Route path="/exercises" element={<ExercisesPage />} />
                  <Route path="/exercises/:exerciseId" element={<ExerciseDetailPage />} />
                  <Route path="/training" element={<TrainingPage />} />
                  <Route path="/training/new" element={<NewSessionPage />} />
                  <Route path="/training/sessions/:sessionId" element={<SessionDetailPage />} />
                  <Route path="/training/sessions/:sessionId/attendance" element={<AttendancePage />} />
                  <Route path="/matches" element={<MatchesPage />} />
                  <Route path="/matches/new" element={<NewMatchPage />} />
                  <Route path="/matches/:matchId" element={<MatchDetailPage />} />
                  <Route path="/matches/:matchId/live" element={<LiveMatchPage />} />
                  <Route path="/config" element={<AdminRoute><ConfigPage /></AdminRoute>} />
                  <Route path="/config/coaches" element={<AdminRoute><CoachesPage /></AdminRoute>} />
                  <Route path="/config/seasons" element={<AdminRoute><SeasonsPage /></AdminRoute>} />
                  <Route path="/config/concepts" element={<AdminRoute><ConceptsPage /></AdminRoute>} />
                  <Route path="/stats" element={<StatsPage />} />
                  <Route path="/stats/teams/:teamId" element={<TeamStatsPage />} />
                  <Route path="/stats/teams/:teamId/players/:playerId" element={<PlayerStatsPage />} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </AppShell>
            </ProtectedRoute>
          }
        />
      </Routes>
    </BrowserRouter>
  )
}
