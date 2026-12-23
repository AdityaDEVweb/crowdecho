import { ArrowDownLeft, ArrowUpRight, Minus, TrendingDown, TrendingUp } from 'lucide-react'
import { Area, AreaChart, ResponsiveContainer } from 'recharts'
import { statusMeta, trendMeta } from '../utils/formatters'

function TrendBadge({ label, trend }) {
  const meta = trendMeta(trend)
  const Icon = trend === 'rising' ? TrendingUp : trend === 'falling' ? TrendingDown : Minus
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium ${meta.badgeClass}`}>
      <Icon className="h-3 w-3" />
      {label}: {meta.label}
    </span>
  )
}

export default function ZoneCards({ zones = [], selectedZoneId, onSelectZone }) {
  return (
    <section aria-label="Zone analytics" className="grid grid-cols-1 gap-4 md:grid-cols-3">
      {zones.map((z) => {
        const sm = statusMeta(z.status)
        const selected = selectedZoneId === z.id
        const sparkColor = z.flagged ? '#f59e0b' : z.status === 'watch' ? '#38bdf8' : '#22d3ee'

        return (
          <button
            key={z.id}
            type="button"
            onClick={() => onSelectZone?.(z.id)}
            className={`group flex flex-col justify-between p-5 text-left transition-all ${
              z.flagged
                ? 'glass-card-alert'
                : 'glass-card-hover'
            } ${selected ? 'ring-2 ring-cyan-400/60' : ''}`}
          >
            <div className="w-full">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-base font-semibold text-white group-hover:text-cyan-200 transition">
                    {z.name}
                  </h3>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    {z.area_sqm} m² · ~{z.density_per_100sqm} ppl/100m²
                  </p>
                </div>
                <span className={`pill shrink-0 text-[10px] ${sm.badge}`}>
                  {z.flagged ? 'Review' : sm.short}
                </span>
              </div>

              <div className="mt-4 flex items-end justify-between gap-3">
                <div>
                  <div className="metric-label">Estimated Count</div>
                  <div className={`mt-1 text-3xl font-bold tabular-nums ${z.flagged ? 'text-amber-200' : 'text-white'}`}>
                    ~{z.estimated_count}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-400">
                    Rolling avg: <span className="font-mono text-slate-200">{z.rolling_count}</span>{' '}
                    ({z.count_delta >= 0 ? '+' : ''}{z.count_delta})
                  </div>
                </div>

                {/* Mini Sparkline */}
                <div className="h-14 w-28 shrink-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={z.sparkline || []}>
                      <defs>
                        <linearGradient id={`spark-${z.id}`} x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor={sparkColor} stopOpacity={0.35} />
                          <stop offset="95%" stopColor={sparkColor} stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <Area
                        type="monotone"
                        dataKey="rolling"
                        stroke={sparkColor}
                        strokeWidth={2}
                        fill={`url(#spark-${z.id})`}
                        isAnimationActive={false}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Load progress bar */}
              <div className="mt-4">
                <div className="mb-1 flex justify-between text-[10px] text-slate-400">
                  <span>Demo soft-load indicator</span>
                  <span className="font-mono text-slate-200">{z.utilization_pct}%</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      z.flagged
                        ? 'bg-gradient-to-r from-amber-400 to-orange-500'
                        : 'bg-gradient-to-r from-cyan-400 to-blue-500'
                    }`}
                    style={{ width: `${Math.min(100, z.utilization_pct)}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Incoming / Outgoing footer */}
            <div className="mt-4 w-full space-y-2 border-t border-slate-400/10 pt-3">
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="flex items-center justify-between rounded-lg bg-navy-950/60 px-2.5 py-1.5">
                  <span className="flex items-center gap-1 text-slate-400">
                    <ArrowDownLeft className="h-3.5 w-3.5 text-cyan-400" /> In
                  </span>
                  <span className="font-mono font-semibold text-slate-100">{z.incoming}/m</span>
                </div>
                <div className="flex items-center justify-between rounded-lg bg-navy-950/60 px-2.5 py-1.5">
                  <span className="flex items-center gap-1 text-slate-400">
                    <ArrowUpRight className="h-3.5 w-3.5 text-blue-400" /> Out
                  </span>
                  <span className="font-mono font-semibold text-slate-100">{z.outgoing}/m</span>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <TrendBadge label="Density" trend={z.density_trend} />
                <TrendBadge label="Inflow" trend={z.incoming_trend} />
                <TrendBadge label="Outflow" trend={z.outgoing_trend} />
              </div>
            </div>
          </button>
        )
      })}
    </section>
  )
}
