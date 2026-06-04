import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { LoginPage } from './pages/LoginPage'
import { DashboardPage } from './pages/DashboardPage'
import { TeamsPage } from './pages/TeamsPage'
import { TeamDetailPage } from './pages/TeamDetailPage'
import { PlayerFormPage } from './pages/PlayerFormPage'
import { ConfigPage } from './pages/ConfigPage'
import { ProtectedRoute, AdminRoute } from './components/ProtectedRoute'
import { AppShell } from './components/AppShell'

export function App() {
  return (
    <BrowserRouter>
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
                  <Route path="/teams/:teamId/players/new" element={<PlayerFormPage />} />
                  <Route path="/teams/:teamId/players/:playerId/edit" element={<PlayerFormPage />} />
                  <Route path="/config" element={<AdminRoute><ConfigPage /></AdminRoute>} />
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
