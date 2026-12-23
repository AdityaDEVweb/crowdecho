import { useMemo } from 'react'
import { AlertTriangle, ArrowRight, Eye, Sparkles } from 'lucide-react'
import { statusMeta, trendMeta } from '../utils/formatters'

const MAP_WIDTH = 900
const MAP_HEIGHT = 420

// Deterministic visual layout for the three college fest zones
const ZONE_LAYOUT = {
  'main-gate': { x: 46, y: 102, w: 210, h: 216, cx: 151, cy: 210, tagY: 84 },
  'food-court': { x: 326, y: 62, w: 248, h: 296, cx: 450, cy: 210, tagY: 44 },
  stage: { x: 644, y: 86, w: 210, h: 248, cx: 749, cy: 210, tagY: 68 },
}

function generateFallbackDots(layout, count, zoneId) {
  const renderCount = Math.min(Math.max(5, Math.round(count / 2)), 42)
  const dots = []
  let seed = zoneId.split('').reduce((acc, ch) => acc + ch.charCodeAt(0) * 17, 13)
  const rand = () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }
  for (let i = 0; i < renderCount; i++) {
    const u = (rand() + rand()) / 2
    const v = (rand() + rand()) / 2
    dots.push({
      x: layout.x + 22 + u * (layout.w - 44),
      y: layout.y + 42 + v * (layout.h - 68),
      delay: (i % 7) * 0.45,
      r: rand() > 0.72 ? 3.9 : 3.0,
    })
  }
  return dots
}

export default function VenueMap({
  zones = [],
  flows = [],
  selectedZoneId,
  onSelectZone,
  isSimulated = true,
  onJumpScenario,
  compact = false,
}) {
  const flowMap = useMemo(() => {
    const map = {}
    for (const f of flows) map[f.id] = f
    return map
  }, [flows])

  const dotSets = useMemo(() => {
    const out = {}
    for (const z of zones) {
      const layout = ZONE_LAYOUT[z.id]
      if (!layout) continue
      if (z.dots && z.dots.length > 0 && z.bounds) {
        out[z.id] = z.dots.map((d, i) => {
          const rx = Math.max(0.06, Math.min(0.94, (d.x - z.bounds.x) / z.bounds.w))
          const ry = Math.max(0.14, Math.min(0.92, (d.y - z.bounds.y) / z.bounds.h))
          return {
            x: layout.x + 18 + rx * (layout.w - 36),
            y: layout.y + 38 + ry * (layout.h - 60),
            delay: (i % 7) * 0.42,
            r: i % 4 === 0 ? 3.8 : 2.9,
          }
        })
      } else {
        out[z.id] = generateFallbackDots(layout, z.estimated_count || 16, z.id)
      }
    }
    return out
  }, [zones])

  const gateToFood = flowMap['gate-to-food']?.rate ?? 12
  const foodToGate = flowMap['food-to-gate']?.rate ?? 5
  const foodToStage = flowMap['food-to-stage']?.rate ?? 10
  const stageToFood = flowMap['stage-to-food']?.rate ?? 7
  const entryRate = flowMap['entry-to-gate']?.rate ?? 12
  const foodZone = zones.find((z) => z.id === 'food-court')
  const foodSurge = foodZone?.incoming_trend === 'rising' || foodZone?.flagged

  return (
    <section className="glass-card relative overflow-hidden p-5">
      {/* Header */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold text-white">Interactive Venue Flow Map</h2>
            <span className="pill border-cyan-400/25 bg-cyan-500/10 text-cyan-200 text-[10px]">
              {isSimulated ? 'Simulated College Fest' : 'Zone Aggregate Projection'}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-slate-400">
            Anonymous spatial dots & aggregate directional flow rates. Click any zone to inspect its evidence.
          </p>
        </div>

        {onJumpScenario && isSimulated && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              <Sparkles className="h-3 w-3 text-cyan-400" />
              Scenario:
            </span>
            {[
              { id: 'baseline', label: 'Baseline' },
              { id: 'buildup', label: 'Buildup' },
              { id: 'flagged', label: 'Flagged' },
              { id: 'easing', label: 'Easing' },
            ].map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => onJumpScenario(s.id)}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                  s.id === 'flagged'
                    ? 'border-amber-400/35 bg-amber-500/12 text-amber-200 hover:bg-amber-500/20'
                    : 'border-slate-400/15 bg-navy-950/70 text-slate-300 hover:border-cyan-400/40 hover:text-white'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* SVG Map Surface */}
      <div className="bg-cyber-grid relative overflow-hidden rounded-2xl border border-cyan-400/15 bg-[#050a18]">
        <svg
          viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
          className={`w-full select-none ${compact ? 'max-h-[340px]' : 'max-h-[460px]'}`}
          role="img"
          aria-label="Simulated college fest venue map showing Main Gate, Food Court, and Stage zones with aggregate crowd flows"
        >
          <defs>
            <marker
              id="arrow-cyan"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#22d3ee" />
            </marker>
            <marker
              id="arrow-amber"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6.5"
              markerHeight="6.5"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#fbbf24" />
            </marker>
            <marker
              id="arrow-blue"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#60a5fa" />
            </marker>
            <radialGradient id="glow-food-alert" cx="50%" cy="50%" r="55%">
              <stop offset="0%" stopColor="rgba(245, 158, 11, 0.24)" />
              <stop offset="100%" stopColor="rgba(245, 158, 11, 0.0)" />
            </radialGradient>
            <radialGradient id="glow-zone-cyan" cx="50%" cy="50%" r="55%">
              <stop offset="0%" stopColor="rgba(34, 211, 238, 0.16)" />
              <stop offset="100%" stopColor="rgba(34, 211, 238, 0.0)" />
            </radialGradient>
            <filter id="soft-blur" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="8" />
            </filter>
          </defs>

          {/* Venue perimeter path */}
          <rect
            x="22"
            y="22"
            width={MAP_WIDTH - 44}
            height={MAP_HEIGHT - 44}
            rx="24"
            fill="rgba(10, 18, 36, 0.45)"
            stroke="rgba(56, 189, 248, 0.14)"
            strokeWidth="1.5"
            strokeDasharray="6 6"
          />

          {/* Walkway corridors */}
          <rect x="256" y="156" width="70" height="108" rx="10" fill="rgba(30, 58, 138, 0.18)" />
          <rect x="574" y="156" width="70" height="108" rx="10" fill="rgba(30, 58, 138, 0.18)" />
          <rect x="4" y="176" width="42" height="68" rx="8" fill="rgba(14, 165, 233, 0.15)" />

          {/* Architectural details */}
          {/* Entry arches */}
          <line x1="46" y1="162" x2="46" y2="258" stroke="#38bdf8" strokeWidth="4" strokeLinecap="round" opacity="0.65" />
          {/* Stage arc */}
          <path
            d="M 832 132 Q 802 210 832 288"
            fill="none"
            stroke="#60a5fa"
            strokeWidth="5"
            strokeLinecap="round"
            opacity="0.55"
          />
          <text
            x="842"
            y="214"
            fill="rgba(148, 163, 184, 0.6)"
            fontSize="9"
            fontFamily="monospace"
            textAnchor="middle"
            transform="rotate(90 842 214)"
          >
            MAIN STAGE
          </text>

          {/* Subtle food stalls icons along top/bottom of food court */}
          {[356, 408, 460, 512].map((sx) => (
            <g key={`stall-${sx}`} opacity="0.45">
              <rect x={sx} y={70} width="32" height="10" rx="3" fill="rgba(34,211,238,0.28)" />
              <rect x={sx} y={340} width="32" height="10" rx="3" fill="rgba(34,211,238,0.28)" />
            </g>
          ))}

          {/* Aggregate Flow Arrows */}
          {/* External -> Main Gate */}
          <g>
            <line
              x1="6"
              y1="210"
              x2="40"
              y2="210"
              stroke="#38bdf8"
              strokeWidth="3"
              strokeDasharray="6 5"
              className="animate-flow-dash"
              markerEnd="url(#arrow-cyan)"
            />
            <rect x="6" y="138" width="60" height="20" rx="6" fill="rgba(6,11,24,0.9)" stroke="rgba(56,189,248,0.3)" />
            <text x="36" y="151" fill="#bae6fd" fontSize="9.5" fontFamily="monospace" textAnchor="middle">
              IN {entryRate}/m
            </text>
          </g>

          {/* Gate -> Food Court */}
          <g>
            <line
              x1="258"
              y1="188"
              x2="322"
              y2="188"
              stroke={foodSurge ? '#fbbf24' : '#22d3ee'}
              strokeWidth={foodSurge ? '4.5' : '3'}
              strokeDasharray="8 6"
              className={foodSurge ? 'animate-flow-dash-fast' : 'animate-flow-dash'}
              markerEnd={foodSurge ? 'url(#arrow-amber)' : 'url(#arrow-cyan)'}
            />
            <rect
              x="261"
              y="158"
              width="58"
              height="20"
              rx="6"
              fill="rgba(6,11,24,0.92)"
              stroke={foodSurge ? 'rgba(251,191,36,0.55)' : 'rgba(34,211,238,0.35)'}
            />
            <text
              x="290"
              y="171"
              fill={foodSurge ? '#fde68a' : '#a5f3fc'}
              fontSize="10"
              fontFamily="monospace"
              fontWeight="600"
              textAnchor="middle"
            >
              +{gateToFood}/m
            </text>
          </g>

          {/* Food Court -> Gate */}
          <g opacity="0.82">
            <line
              x1="324"
              y1="234"
              x2="260"
              y2="234"
              stroke="#60a5fa"
              strokeWidth="2.2"
              strokeDasharray="6 6"
              className="animate-flow-dash"
              markerEnd="url(#arrow-blue)"
            />
            <text x="291" y="253" fill="#93c5fd" fontSize="9.5" fontFamily="monospace" textAnchor="middle">
              {foodToGate}/m
            </text>
          </g>

          {/* Food Court -> Stage */}
          <g>
            <line
              x1="576"
              y1="188"
              x2="640"
              y2="188"
              stroke="#22d3ee"
              strokeWidth="3"
              strokeDasharray="8 6"
              className="animate-flow-dash"
              markerEnd="url(#arrow-cyan)"
            />
            <rect
              x="580"
              y="158"
              width="58"
              height="20"
              rx="6"
              fill="rgba(6,11,24,0.92)"
              stroke="rgba(34,211,238,0.35)"
            />
            <text x="609" y="171" fill="#a5f3fc" fontSize="10" fontFamily="monospace" textAnchor="middle">
              +{foodToStage}/m
            </text>
          </g>

          {/* Stage -> Food Court */}
          <g opacity="0.85">
            <line
              x1="642"
              y1="234"
              x2="578"
              y2="234"
              stroke="#60a5fa"
              strokeWidth="2.4"
              strokeDasharray="6 6"
              className="animate-flow-dash"
              markerEnd="url(#arrow-blue)"
            />
            <text x="609" y="253" fill="#93c5fd" fontSize="9.5" fontFamily="monospace" textAnchor="middle">
              {stageToFood}/m
            </text>
          </g>

          {/* Interactive Zones */}
          {zones.map((z) => {
            const layout = ZONE_LAYOUT[z.id]
            if (!layout) return null
            const sm = statusMeta(z.status)
            const tm = trendMeta(z.density_trend)
            const isSelected = selectedZoneId === z.id
            const dots = dotSets[z.id] || []

            return (
              <g
                key={z.id}
                onClick={() => onSelectZone?.(z.id)}
                className="cursor-pointer transition-opacity focus:outline-none"
                role="button"
                tabIndex={0}
                aria-label={`${z.name}: ${z.estimated_count} estimated people, status ${sm.short}`}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    onSelectZone?.(z.id)
                  }
                }}
              >
                {/* Radial heat aura */}
                <ellipse
                  cx={layout.cx}
                  cy={layout.cy}
                  rx={layout.w * 0.46}
                  ry={layout.h * 0.42}
                  fill={z.flagged ? 'url(#glow-food-alert)' : 'url(#glow-zone-cyan)'}
                  filter="url(#soft-blur)"
                />

                {/* Animated pulse ring for flagged zone */}
                {z.flagged && (
                  <rect
                    x={layout.x - 5}
                    y={layout.y - 5}
                    width={layout.w + 10}
                    height={layout.h + 10}
                    rx="22"
                    fill="none"
                    stroke="#f59e0b"
                    strokeWidth="2"
                    opacity="0.55"
                    className="animate-pulse"
                  />
                )}

                {/* Zone boundary box */}
                <rect
                  x={layout.x}
                  y={layout.y}
                  width={layout.w}
                  height={layout.h}
                  rx="18"
                  fill={sm.fill}
                  stroke={isSelected ? '#ffffff' : sm.stroke}
                  strokeWidth={isSelected ? 2.5 : z.flagged ? 2.2 : 1.5}
                />

                {/* Anonymous crowd dots */}
                {dots.map((d, idx) => (
                  <circle
                    key={`${z.id}-d-${idx}`}
                    cx={d.x}
                    cy={d.y}
                    r={d.r}
                    fill={sm.dotColor}
                    opacity={z.flagged ? 0.9 : 0.78}
                    className="animate-float-dot"
                    style={{ animationDelay: `${d.delay}s` }}
                  />
                ))}

                {/* Zone header label pill */}
                <g transform={`translate(${layout.cx - 80}, ${layout.tagY - 12})`}>
                  <rect
                    width="160"
                    height="24"
                    rx="12"
                    fill="rgba(6, 11, 24, 0.92)"
                    stroke={z.flagged ? 'rgba(245,158,11,0.6)' : 'rgba(56,189,248,0.4)'}
                  />
                  <text
                    x="80"
                    y="15.5"
                    fill="#f8fafc"
                    fontSize="11.5"
                    fontWeight="600"
                    textAnchor="middle"
                  >
                    {z.name.toUpperCase()}
                  </text>
                </g>

                {/* Center translucent count badge */}
                <g transform={`translate(${layout.cx - 56}, ${layout.cy - 28})`}>
                  <rect
                    width="112"
                    height="56"
                    rx="14"
                    fill="rgba(4, 7, 17, 0.82)"
                    stroke={z.flagged ? 'rgba(245,158,11,0.55)' : 'rgba(34,211,238,0.35)'}
                  />
                  <text
                    x="56"
                    y="27"
                    fill={z.flagged ? '#fde68a' : '#ffffff'}
                    fontSize="24"
                    fontWeight="700"
                    fontFamily="monospace"
                    textAnchor="middle"
                  >
                    ~{z.estimated_count}
                  </text>
                  <text
                    x="56"
                    y="44"
                    fill={z.flagged ? '#fbbf24' : '#94a3b8'}
                    fontSize="9.5"
                    fontWeight="600"
                    textAnchor="middle"
                  >
                    {z.flagged ? 'REVIEW ZONE' : `${tm.label.toUpperCase()} · ${z.utilization_pct}%`}
                  </text>
                </g>

                {/* Bottom flow chip */}
                <g transform={`translate(${layout.cx - 66}, ${layout.y + layout.h - 28})`}>
                  <rect
                    width="132"
                    height="20"
                    rx="10"
                    fill="rgba(4, 7, 17, 0.82)"
                    stroke="rgba(148,163,184,0.22)"
                  />
                  <text
                    x="66"
                    y="13.5"
                    fill="#cbd5e1"
                    fontSize="9.5"
                    fontFamily="monospace"
                    textAnchor="middle"
                  >
                    IN {z.incoming}/m  ·  OUT {z.outgoing}/m
                  </text>
                </g>
              </g>
            )
          })}
        </svg>

        {/* Subtle corner privacy watermark */}
        <div className="pointer-events-none absolute bottom-2.5 left-3 flex items-center gap-1.5 rounded-full border border-slate-400/15 bg-navy-950/80 px-2.5 py-1 text-[10px] text-slate-400">
          <Eye className="h-3 w-3 text-cyan-400" />
          Anonymous dots only · No individual tracking
        </div>

        {/* Legend */}
        <div className="absolute bottom-2.5 right-3 hidden items-center gap-3 rounded-full border border-slate-400/15 bg-navy-950/85 px-3 py-1 text-[10px] text-slate-300 sm:flex">
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-cyan-400" /> Stable
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-sky-400" /> Watch
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-amber-400" /> Review
          </span>
          <span className="flex items-center gap-1">
            <ArrowRight className="h-3 w-3 text-cyan-300" /> Aggregate Flow
          </span>
        </div>
      </div>

      {/* Quick status strip beneath map */}
      {foodZone?.flagged && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/35 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-100">
          <span className="flex items-center gap-2 font-medium">
            <AlertTriangle className="h-4 w-4 text-amber-300" />
            <strong>Food Court:</strong> Potential Congestion – Review This Zone ({foodZone.consecutive_both_rising}/
            {foodZone.required_consecutive_windows} consecutive rising windows)
          </span>
          <button
            type="button"
            onClick={() => onSelectZone?.('food-court')}
            className="rounded-lg border border-amber-400/40 bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/25"
          >
            Inspect Evidence
          </button>
        </div>
      )}
    </section>
  )
}
