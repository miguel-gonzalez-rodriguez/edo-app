import type { ShotAttempt, ShotZone } from '../api/matches'
import { ZONE_PATH, ZONE_LABEL } from '../constants/zoneGeometry'

const ALL_ZONES: ShotZone[] = [
  'paint_left', 'paint_center', 'paint_right',
  'mid_left', 'mid_center', 'mid_right',
  'three_left', 'three_center', 'three_right',
  'corner_left', 'corner_right',
]

function efficiencyColor(made: number, attempted: number): string {
  if (attempted === 0) return '#e2e8f0'
  const pct = made / attempted
  if (pct >= 0.70) return '#16a34a'
  if (pct >= 0.55) return '#86efac'
  if (pct >= 0.40) return '#eab308'
  if (pct >= 0.25) return '#f97316'
  return '#ef4444'
}

interface Props {
  shots: ShotAttempt[]
}

export function ShotHeatmap({ shots }: Props) {
  const zoneStats = new Map<ShotZone, { made: number; attempted: number }>()
  for (const s of shots) {
    if (!s.zone) continue
    const cur = zoneStats.get(s.zone) ?? { made: 0, attempted: 0 }
    zoneStats.set(s.zone, {
      made: cur.made + (s.made ? 1 : 0),
      attempted: cur.attempted + 1,
    })
  }

  return (
    <div className="space-y-2">
      <div className="relative w-full max-w-sm mx-auto">
        <img
          src="/media_pista.jpg"
          alt="Media pista"
          className="w-full block rounded-lg border border-slate-300"
        />
        <svg
          className="absolute inset-0 w-full h-full"
          viewBox="0 0 775 665"
          preserveAspectRatio="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          {ALL_ZONES.map((zone) => {
            const stats = zoneStats.get(zone) ?? { made: 0, attempted: 0 }
            const fill = efficiencyColor(stats.made, stats.attempted)
            return (
              <g key={zone}>
                <path
                  data-testid={`heatzone-${zone}`}
                  d={ZONE_PATH[zone]}
                  fill={fill}
                  opacity={0.75}
                  stroke="white"
                  strokeWidth={1.5}
                />
                {stats.attempted > 0 && (
                  <text
                    x={ZONE_LABEL[zone].x}
                    y={ZONE_LABEL[zone].y}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    fontSize="11"
                    fontWeight="700"
                    fill="white"
                    stroke="rgba(0,0,0,0.6)"
                    strokeWidth="3"
                    paintOrder="stroke"
                    style={{ pointerEvents: 'none' }}
                  >
                    {stats.made}/{stats.attempted}
                  </text>
                )}
              </g>
            )
          })}
        </svg>
      </div>

      {/* Leyenda */}
      <div className="flex justify-center gap-3 text-xs text-slate-600 flex-wrap">
        {[
          { color: '#16a34a', label: '>70%' },
          { color: '#86efac', label: '55–70%' },
          { color: '#eab308', label: '40–55%' },
          { color: '#f97316', label: '25–40%' },
          { color: '#ef4444', label: '<25%' },
        ].map(({ color, label }) => (
          <span key={label} className="flex items-center gap-1">
            <span className="inline-block w-3 h-3 rounded-sm" style={{ backgroundColor: color }} />
            {label}
          </span>
        ))}
      </div>
    </div>
  )
}
