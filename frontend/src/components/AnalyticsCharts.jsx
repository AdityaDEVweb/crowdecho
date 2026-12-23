import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

function CustomTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-xl border border-cyan-400/30 bg-[#060c1d]/95 p-3 text-xs shadow-2xl backdrop-blur-md">
      <div className="mb-1.5 font-mono text-[11px] font-semibold text-cyan-300">{label}</div>
      <div className="space-y-1">
        {payload.map((entry) => (
          <div key={entry.dataKey} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-slate-300">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: entry.color }}
              />
              {entry.name}
            </span>
            <span className="font-mono font-semibold text-white">{entry.value}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

export default function AnalyticsCharts({
  timeSeries = [],
  zones = [],
  isSimulated = true,
  expanded = false,
}) {
  const comparisonData = zones.map((z) => ({
    name: z.name,
    count: z.estimated_count,
    rolling: z.rolling_count,
    softCap: z.demo_soft_capacity,
    flagged: z.flagged,
  }))

  const flowData = timeSeries.slice(-18).map((pt) => ({
    label: pt.label,
    total_in: pt.total_in,
    total_out: pt.total_out,
    food_in: pt.food_court_in,
    food_out: pt.food_court_out,
  }))

  const chartHeight = expanded ? 'h-72' : 'h-60'

  return (
    <section
      aria-label="Crowd analytics charts"
      className="grid grid-cols-1 gap-4 xl:grid-cols-2"
    >
      {/* 1. Crowd Density Over Time */}
      <div className="glass-card p-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-white">Crowd Density Over Time</h3>
            <p className="text-[11px] text-slate-400">
              Estimated attendees per zone ({isSimulated ? 'simulated' : 'CV detections'})
            </p>
          </div>
          <span className="pill border-cyan-400/20 bg-cyan-500/10 text-[10px] text-cyan-200">
            Live Series
          </span>
        </div>
        <div className={chartHeight}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={timeSeries} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
              <CartesianGrid stroke="rgba(148,163,184,0.1)" strokeDasharray="3 3" />
              <XAxis dataKey="label" tick={{ fill: '#64748b', fontSize: 10 }} minTickGap={18} />
              <YAxis tick={{ fill: '#64748b', fontSize: 10 }} />
              <Tooltip content={<CustomTooltip />} />
              <Legend wrapperStyle={{ fontSize: 11, color: '#cbd5e1' }} />
              <Line
                type="monotone"
                dataKey="main_gate"
                name="Main Gate"
                stroke="#38bdf8"
                strokeWidth={2}
                dot={false}
                isAnimationActive={false}
              />
              <Line
                type="monotone"
                dataKey="food_court"
                name="Food Court"
                stroke="#fbbf24"
                strokeWidth={2.5}
                dot={false}
                isAnimationActive={false}
              />
              <Line
                type="monotone"
                dataKey="stage"
                name="Stage"
                stroke="#3b82f6"
                strokeWidth={2}
                dot={false}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* 2. Zone-wise Population Comparison */}
      <div className="glass-card p-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-white">Zone-wise Population Comparison</h3>
            <p className="text-[11px] text-slate-400">
              Current estimated count vs demo soft-capacity reference
            </p>
          </div>
          <span className="pill border-blue-400/20 bg-blue-500/10 text-[10px] text-blue-200">
            Snapshot
          </span>
        </div>
        <div className={chartHeight}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={comparisonData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
              <CartesianGrid stroke="rgba(148,163,184,0.1)" strokeDasharray="3 3" />
              <XAxis dataKey="name" tick={{ fill: '#94a3b8', fontSize: 11 }} />
              <YAxis tick={{ fill: '#64748b', fontSize: 10 }} />
              <Tooltip content={<CustomTooltip />} />
              <Legend wrapperStyle={{ fontSize: 11, color: '#cbd5e1' }} />
              <Bar dataKey="count" name="Estimated Count" radius={[8, 8, 0, 0]} maxBarSize={54}>
                {comparisonData.map((entry) => (
                  <Cell
                    key={entry.name}
                    fill={entry.flagged ? '#f59e0b' : '#22d3ee'}
                  />
                ))}
              </Bar>
              <Bar
                dataKey="softCap"
                name="Demo Reference Load"
                fill="rgba(59,130,246,0.28)"
                stroke="#60a5fa"
                radius={[8, 8, 0, 0]}
                maxBarSize={54}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* 3. Incoming vs Outgoing Movement */}
      <div className="glass-card p-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-white">Incoming vs Outgoing Movement</h3>
            <p className="text-[11px] text-slate-400">
              Aggregate flow rate (people/min) across the venue
            </p>
          </div>
          <span className="pill border-cyan-400/20 bg-cyan-500/10 text-[10px] text-cyan-200">
            Flow Balance
          </span>
        </div>
        <div className={chartHeight}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={flowData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
              <CartesianGrid stroke="rgba(148,163,184,0.1)" strokeDasharray="3 3" />
              <XAxis dataKey="label" tick={{ fill: '#64748b', fontSize: 10 }} minTickGap={18} />
              <YAxis tick={{ fill: '#64748b', fontSize: 10 }} />
              <Tooltip content={<CustomTooltip />} />
              <Legend wrapperStyle={{ fontSize: 11, color: '#cbd5e1' }} />
              <Bar dataKey="total_in" name="Incoming / min" fill="#22d3ee" radius={[4, 4, 0, 0]} />
              <Bar dataKey="total_out" name="Outgoing / min" fill="#3b82f6" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* 4. Historical Density Trends (Total + Rolling Average) */}
      <div className="glass-card p-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-white">Historical Density Trend</h3>
            <p className="text-[11px] text-slate-400">
              Venue total estimate smoothed with rolling-window average
            </p>
          </div>
          <span className="pill border-indigo-400/25 bg-indigo-500/10 text-[10px] text-indigo-200">
            Rolling Mean
          </span>
        </div>
        <div className={chartHeight}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={timeSeries} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
              <defs>
                <linearGradient id="gradTotal" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#22d3ee" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#3b82f6" stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="rgba(148,163,184,0.1)" strokeDasharray="3 3" />
              <XAxis dataKey="label" tick={{ fill: '#64748b', fontSize: 10 }} minTickGap={18} />
              <YAxis tick={{ fill: '#64748b', fontSize: 10 }} />
              <Tooltip content={<CustomTooltip />} />
              <Legend wrapperStyle={{ fontSize: 11, color: '#cbd5e1' }} />
              <Area
                type="monotone"
                dataKey="total"
                name="Total Estimated"
                stroke="#38bdf8"
                strokeWidth={2}
                fill="url(#gradTotal)"
                isAnimationActive={false}
              />
              <Line
                type="monotone"
                dataKey="total_rolling"
                name="Rolling Average"
                stroke="#f8fafc"
                strokeWidth={2}
                strokeDasharray="4 4"
                dot={false}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    </section>
  )
}
