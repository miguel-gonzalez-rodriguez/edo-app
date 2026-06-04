import { useAuthStore } from '../store/auth'

export function DashboardPage() {
  const user = useAuthStore((s) => s.user)
  const logout = useAuthStore((s) => s.logout)

  return (
    <div className="p-4">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Hola, {user?.name} 👋</h1>
          <p className="text-sm text-gray-500 capitalize">{user?.role}</p>
        </div>
        <button onClick={logout} className="text-sm text-gray-500 bg-gray-100 px-3 py-1.5 rounded-lg">
          Salir
        </button>
      </div>

      <div className="space-y-3">
        <div className="bg-white rounded-xl p-4 shadow-sm border border-gray-100">
          <p className="text-xs text-gray-500 uppercase tracking-wide mb-1">Próximo entrenamiento</p>
          <p className="text-gray-400 text-sm italic">Sin sesiones programadas</p>
        </div>
        <div className="bg-white rounded-xl p-4 shadow-sm border border-gray-100">
          <p className="text-xs text-gray-500 uppercase tracking-wide mb-1">Próximo partido</p>
          <p className="text-gray-400 text-sm italic">Sin partidos programados</p>
        </div>
        <div className="bg-blue-50 rounded-xl p-4 border border-blue-100">
          <p className="text-xs text-blue-600 font-semibold uppercase tracking-wide mb-2">Accesos rápidos</p>
          <p className="text-sm text-blue-800">Los módulos de entrenamientos y partidos estarán disponibles en la siguiente versión.</p>
        </div>
      </div>
    </div>
  )
}
