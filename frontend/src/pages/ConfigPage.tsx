import { useNavigate } from 'react-router-dom'

export function ConfigPage() {
  const navigate = useNavigate()

  const sections = [
    { label: 'Equipos y categorías', icon: '👥', to: '/teams' },
    { label: 'Entrenadores', icon: '🧑‍💼', to: '/config/coaches' },
    { label: 'Temporadas', icon: '📅', to: '/config/seasons' },
    { label: 'Etiquetas de ejercicios', icon: '🏷️', to: '/config/concepts' },
  ]

  return (
    <div className="p-4">
      <h1 className="text-xl font-bold text-gray-900 mb-4">Configuración</h1>
      <div className="space-y-2">
        {sections.map(({ label, icon, to }) => (
          <button
            key={to}
            onClick={() => navigate(to)}
            className="w-full bg-white rounded-xl p-4 flex items-center gap-3 shadow-sm border border-gray-100 text-left"
          >
            <span className="text-2xl">{icon}</span>
            <span className="font-medium text-gray-900">{label}</span>
            <span className="ml-auto text-gray-400">›</span>
          </button>
        ))}
      </div>
    </div>
  )
}
