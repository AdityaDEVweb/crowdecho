import { AlertTriangle, CheckCircle2, Info, ShieldAlert, TrendingUp } from 'lucide-react'

export default function CongestionPanel({ zones = [], alerts = [], selectedZoneId, onSelectZone }) {
  const inspectedZone =
    zones.find((z) => z.id === selectedZoneId) ||
    zones.find((z) => z.flagged) ||
    zones[0]

  if (!inspectedZone) return null

  const ev = inspectedZone.evidence || {}
  const windows = ev.windows || []
  const flagged = inspectedZone.flagged

  return (
    <section
      className={`p-5 ${flagged ? 'glass-card-alert' : 'glass-card'}`}
      aria-label="Congestion analysis and evidence"
    >
      {/* Top Row */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div
            className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
              flagged
                ? 'border-amber-400/45 bg-amber-500/20 text-amber-300'
                : 'border-cyan-400/30 bg-cyan-500/15 text-cyan-300'
            }`}
          >
            {flagged ? <AlertTriangle className="h-5 w-5" /> : <CheckCircle2 className="h-5 w-5" />}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-white">
                {flagged
                  ? 'Potential Congestion – Review This Zone'
                  : 'Transparent Congestion Analysis'}
              </h2>
              <span className="pill border-slate-400/25 bg-navy-950/70 text-[10px] text-slate-300">
                Inspecting: {inspectedZone.name}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-300/90">
              {ev.rule_description}
            </p>
          </div>
        </div>

        {/* Zone Switcher Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          {zones.map((z) => (
            <button
              key={z.id}
              type="button"
              onClick={() => onSelectZone?.(z.id)}
              className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                z.id === inspectedZone.id
                  ? z.flagged
                    ? 'border-amber-400/60 bg-amber-500/20 text-amber-100'
                    : 'border-cyan-400/50 bg-cyan-500/18 text-white'
                  : 'border-slate-400/15 bg-navy-950/60 text-slate-400 hover:text-white'
              }`}
            >
              {z.name}
              {z.flagged ? ' • Review' : ''}
            </button>
          ))}
        </div>
      </div>

      {/* Persistence Progress Meter */}
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-5">
          <div className="rounded-xl border border-slate-400/15 bg-navy-950/70 p-4">
            <div className="flex items-center justify-between">
              <span className="metric-label">Consecutive Trigger Windows</span>
              <span
                className={`font-mono text-sm font-bold ${
                  flagged ? 'text-amber-300' : 'text-cyan-300'
                }`}
              >
                {inspectedZone.consecutive_both_rising} / {inspectedZone.required_consecutive_windows}
              </span>
            </div>
            <div className="mt-2.5 flex gap-1.5">
              {Array.from({ length: inspectedZone.required_consecutive_windows }).map((_, idx) => {
                const active = idx < inspectedZone.consecutive_both_rising
                return (
                  <div
                    key={idx}
                    className={`h-2.5 flex-1 rounded-full transition-all ${
                      active
                        ? flagged
                          ? 'bg-gradient-to-r from-amber-400 to-orange-400 shadow-glow-amber'
                          : 'bg-gradient-to-r from-cyan-400 to-blue-400'
                        : 'bg-slate-800'
                    }`}
                  />
                )
              })}
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
              <div className="rounded-lg border border-slate-400/10 bg-navy-900/60 p-2">
                <div className="text-slate-400">Count rising streak</div>
                <div className="mt-0.5 font-mono text-sm font-semibold text-white">
                  {inspectedZone.consecutive_count_rising} win
                </div>
              </div>
              <div className="rounded-lg border border-slate-400/10 bg-navy-900/60 p-2">
                <div className="text-slate-400">Inflow rising streak</div>
                <div className="mt-0.5 font-mono text-sm font-semibold text-white">
                  {inspectedZone.consecutive_incoming_rising} win
                </div>
              </div>
            </div>
          </div>

          {/* Evidence bullet points */}
          <div className="rounded-xl border border-slate-400/15 bg-navy-950/70 p-4">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-200">
              <TrendingUp className="h-3.5 w-3.5 text-cyan-300" />
              Why {inspectedZone.name} has this status
            </div>
            <ul className="space-y-1.5 text-xs text-slate-300">
              {(ev.reasons || []).map((r, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span
                    className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${
                      flagged ? 'bg-amber-400' : 'bg-cyan-400'
                    }`}
                  />
                  <span>{r}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Window-by-Window Evidence Table */}
        <div className="flex flex-col justify-between lg:col-span-7">
          <div className="overflow-x-auto rounded-xl border border-slate-400/15 bg-navy-950/75">
            <table className="w-full min-w-[460px] text-left text-xs">
              <thead className="border-b border-slate-400/10 bg-white/[0.02] text-[10px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-3 py-2.5">Window</th>
                  <th className="px-3 py-2.5">Est. Count (Roll)</th>
                  <th className="px-3 py-2.5">Count Δ</th>
                  <th className="px-3 py-2.5">Incoming (Roll)</th>
                  <th className="px-3 py-2.5">Inflow Δ</th>
                  <th className="px-3 py-2.5 text-right">Demo Rule</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-400/10 font-mono">
                {windows.map((w) => (
                  <tr
                    key={`${inspectedZone.id}-${w.tick}`}
                    className={w.meets_demo_rule ? 'bg-amber-500/[0.08]' : ''}
                  >
                    <td className="px-3 py-2 text-slate-300">{w.label}</td>
                    <td className="px-3 py-2 text-white">
                      {w.raw_count} <span className="text-slate-400">({w.rolling_count})</span>
                    </td>
                    <td
                      className={`px-3 py-2 ${
                        w.count_rising ? 'text-amber-300 font-semibold' : 'text-slate-400'
                      }`}
                    >
                      {w.count_delta >= 0 ? '+' : ''}
                      {w.count_delta}
                    </td>
                    <td className="px-3 py-2 text-white">
                      {w.raw_incoming} <span className="text-slate-400">({w.rolling_incoming})</span>
                    </td>
                    <td
                      className={`px-3 py-2 ${
                        w.incoming_rising ? 'text-amber-300 font-semibold' : 'text-slate-400'
                      }`}
                    >
                      {w.incoming_delta >= 0 ? '+' : ''}
                      {w.incoming_delta}
                    </td>
                    <td className="px-3 py-2 text-right font-sans">
                      {w.meets_demo_rule ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-200 ring-1 ring-amber-400/35">
                          Match
                        </span>
                      ) : (
                        <span className="text-[10px] text-slate-500">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-3 flex items-start gap-2 rounded-xl border border-slate-400/15 bg-navy-950/60 px-3 py-2.5 text-[11px] text-slate-400">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-400" />
            <span>
              <strong className="text-slate-200">Prototype Disclosure:</strong>{' '}
              {ev.disclaimer ||
                'These demo rules are NOT validated safety thresholds and do not trigger automated emergency actions.'}
              {alerts.length > 0 && (
                <span className="ml-1 text-amber-300">
                  ({alerts.length} zone{alerts.length > 1 ? 's' : ''} currently flagged for human review.)
                </span>
              )}
            </span>
          </div>
        </div>
      </div>
    </section>
  )
}
