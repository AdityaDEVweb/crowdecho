import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Layers,
  Minus,
  TrendingDown,
  TrendingUp,
  Users,
} from 'lucide-react'
import { trendMeta } from '../utils/formatters'

export default function StatCards({ stats, isSimulated = true }) {
  const total = stats?.total_estimated_people ?? 0
  const delta = stats?.total_people_delta ?? 0
  const activeZones = stats?.active_zones ?? 3
  const toReview = stats?.zones_to_review ?? 0
  const overallTrend = stats?.overall_density_trend ?? 'stable'
  const trendInfo = trendMeta(overallTrend)

  const TrendIcon =
    overallTrend === 'rising'
      ? TrendingUp
      : overallTrend === 'falling'
      ? TrendingDown
      : Minus

  const cards = [
    {
      title: 'Total Estimated People',
      value: total.toLocaleString(),
      sub: `${delta >= 0 ? '+' : ''}${delta.toFixed(1)} vs prior rolling window`,
      badge: isSimulated ? 'Est. · Sim' : 'Est. · CV',
      icon: Users,
      accent: 'from-cyan-500/20 to-blue-600/10 text-cyan-300 border-cyan-400/25',
      valueClass: 'text-white',
    },
    {
      title: 'Active Zones',
      value: `${activeZones}`,
      sub: 'Main Gate · Food Court · Stage',
      badge: `${stats?.avg_utilization_pct ?? 0}% avg demo load`,
      icon: Layers,
      accent: 'from-blue-500/20 to-indigo-600/10 text-blue-300 border-blue-400/25',
      valueClass: 'text-white',
    },
    {
      title: 'Zones to Review',
      value: `${toReview}`,
      sub:
        toReview > 0
          ? 'Potential Congestion – Review This Zone'
          : stats?.zones_watching > 0
          ? `${stats.zones_watching} zone showing early upward drift`
          : 'No zones currently flagged by demo rules',
      badge: toReview > 0 ? 'Review Active' : 'All Clear',
      icon: AlertTriangle,
      accent:
        toReview > 0
          ? 'from-amber-500/25 to-orange-600/10 text-amber-300 border-amber-400/40'
          : 'from-emerald-500/15 to-cyan-600/10 text-emerald-300 border-emerald-400/25',
      valueClass: toReview > 0 ? 'text-amber-200' : 'text-white',
      alert: toReview > 0,
    },
    {
      title: 'Overall Density Trend',
      value: trendInfo.label,
      sub: `${stats?.total_incoming ?? 0}/min in · ${stats?.total_outgoing ?? 0}/min out`,
      badge: delta > 0 ? (
        <span className="inline-flex items-center gap-0.5">
          <ArrowUpRight className="h-3 w-3" /> +{delta.toFixed(1)}
        </span>
      ) : delta < 0 ? (
        <span className="inline-flex items-center gap-0.5">
          <ArrowDownRight className="h-3 w-3" /> {delta.toFixed(1)}
        </span>
      ) : (
        'Flat'
      ),
      icon: TrendIcon,
      accent:
        overallTrend === 'rising'
          ? 'from-amber-500/20 to-cyan-600/10 text-amber-300 border-amber-400/30'
          : overallTrend === 'falling'
          ? 'from-emerald-500/20 to-teal-600/10 text-emerald-300 border-emerald-400/30'
          : 'from-cyan-500/20 to-blue-600/10 text-cyan-300 border-cyan-400/25',
      valueClass: trendInfo.textClass,
    },
  ]

  return (
    <section
      aria-label="Key crowd metrics"
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
    >
      {cards.map((c) => {
        const Icon = c.icon
        return (
          <article
            key={c.title}
            className={`relative overflow-hidden p-5 ${
              c.alert ? 'glass-card-alert' : 'glass-card-hover'
            }`}
          >
            {/* Subtle corner glow */}
            <div
              className="pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full bg-cyan-400/10 blur-2xl"
              aria-hidden="true"
            />
            <div className="flex items-start justify-between gap-3">
              <span className="metric-label">{c.title}</span>
              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border bg-gradient-to-br ${c.accent}`}
              >
                <Icon className="h-4.5 w-4.5 h-[18px] w-[18px]" />
              </div>
            </div>

            <div className="mt-3 flex items-baseline justify-between gap-2">
              <div className={`text-3xl font-bold tracking-tight tabular-nums ${c.valueClass}`}>
                {c.value}
              </div>
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                  c.alert
                    ? 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                    : 'border-slate-400/20 bg-white/[0.04] text-slate-300'
                }`}
              >
                {c.badge}
              </span>
            </div>

            <p className="mt-2 truncate text-xs text-slate-400" title={c.sub}>
              {c.sub}
            </p>
          </article>
        )
      })}
    </section>
  )
}
