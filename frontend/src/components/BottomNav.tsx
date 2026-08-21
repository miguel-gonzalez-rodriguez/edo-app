import { NavLink } from 'react-router-dom'
import { useAuthStore } from '../store/auth'

const navItems = [
  { to: '/', label: 'Inicio', icon: '🏠', exact: true },
  { to: '/teams', label: 'Equipos', icon: '👥', exact: false },
  { to: '/training', label: 'Entrenos', icon: '📋', exact: false },
  { to: '/matches', label: 'Partidos', icon: '🏆', exact: false },
  { to: '/players', label: 'Jugadores', icon: '🎯', exact: false },
  { to: '/stats', label: 'Stats', icon: '📊', exact: false },
]

export function BottomNav() {
  const isAdmin = useAuthStore((s) => s.isAdmin())

  return (
    <nav className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200">
      <div className="flex">
        {navItems.map(({ to, label, icon, exact }) => (
          <NavLink
            key={to}
            to={to}
            end={exact}
            className={({ isActive }) =>
              `flex-1 flex flex-col items-center py-2 text-xs font-medium transition-colors ${
                isActive ? 'text-blue-600' : 'text-gray-500'
              }`
            }
          >
            <span className="text-xl mb-0.5">{icon}</span>
            {label}
          </NavLink>
        ))}
        {isAdmin && (
          <NavLink
            to="/config"
            className={({ isActive }) =>
              `flex-1 flex flex-col items-center py-2 text-xs font-medium transition-colors ${
                isActive ? 'text-blue-600' : 'text-gray-500'
              }`
            }
          >
            <span className="text-xl mb-0.5">⚙️</span>
            Config
          </NavLink>
        )}
      </div>
    </nav>
  )
}
