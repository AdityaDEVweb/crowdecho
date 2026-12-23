import { useEffect, useState } from 'react'
import { Download, FileJson, FileSpreadsheet, RefreshCw, ShieldCheck, AlertTriangle } from 'lucide-react'
import { api } from '../api/client'

export default function ReportsView() {
  const [report, setReport] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const fetchReport = async () => {
    setLoading(true)
    setError('')
    try {
      const data = await api.getReports()
      setReport(data)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchReport()
  }, [])

  const handleDownloadJson = () => {
    if (!report) return
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `crowdecho-report-${report.session?.session_id || 'demo'}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  if (loading) {
    return (
      <div className="glass-card p-10 text-center text-sm text-slate-400">
        Generating aggregate session report…
      </div>
    )
  }

  if (error) {
    return (
      <div className="glass-card p-6 text-sm text-rose-300">
        Failed to load report: {error}
      </div>
    )
  }

  const zones = report?.zones || []
  const events = report?.events || []
  const session = report?.session || {}

  return (
    <div className="space-y-5">
      {/* Header & Exports */}
      <section className="glass-card flex flex-wrap items-center justify-between gap-4 p-5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold text-white">Aggregate Analytics Report</h2>
            <span
              className={`pill text-[10px] ${
                session.is_simulated
                  ? 'border-amber-400/35 bg-amber-500/12 text-amber-200'
                  : 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200'
              }`}
            >
              {session.is_simulated ? 'SIMULATED DATA' : `REAL CV (${session.detection_backend})`}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Session <span className="font-mono text-slate-200">{session.session_id}</span> · Generated{' '}
            {new Date(report.report_generated_at).toLocaleString()}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={fetchReport} className="btn-secondary text-xs">
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
          <a href={api.csvReportUrl()} download="crowdecho-report.csv" className="btn-secondary text-xs">
            <FileSpreadsheet className="h-3.5 w-3.5 text-cyan-300" />
            Export CSV
          </a>
          <button type="button" onClick={handleDownloadJson} className="btn-primary text-xs">
            <FileJson className="h-3.5 w-3.5" />
            Export JSON
          </button>
        </div>
      </section>

      {/* Zone Summary Table */}
      <section className="glass-card p-5">
        <h3 className="mb-3 text-sm font-semibold text-white">Zone Snapshot Summary</h3>
        <div className="overflow-x-auto rounded-xl border border-slate-400/15">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead className="border-b border-slate-400/15 bg-navy-950/70 text-[10px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-3">Zone</th>
                <th className="px-4 py-3">Est. Count</th>
                <th className="px-4 py-3">Rolling Mean</th>
                <th className="px-4 py-3">Density / 100m²</th>
                <th className="px-4 py-3">In / Out Flow</th>
                <th className="px-4 py-3">Streak</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-400/10 font-mono">
              {zones.map((z) => (
                <tr key={z.id} className={z.flagged ? 'bg-amber-500/[0.07]' : ''}>
                  <td className="px-4 py-3 font-sans font-semibold text-white">{z.name}</td>
                  <td className="px-4 py-3 text-white">~{z.estimated_count}</td>
                  <td className="px-4 py-3 text-slate-300">{z.rolling_count}</td>
                  <td className="px-4 py-3 text-slate-300">{z.density_per_100sqm}</td>
                  <td className="px-4 py-3 text-slate-300">
                    {z.incoming}/m in · {z.outgoing}/m out
                  </td>
                  <td className="px-4 py-3 text-slate-300">
                    {z.consecutive_both_rising}/{z.required_consecutive_windows}
                  </td>
                  <td className="px-4 py-3 font-sans">
                    <span
                      className={`pill text-[10px] ${
                        z.flagged
                          ? 'border-amber-400/45 bg-amber-500/15 text-amber-200'
                          : 'border-cyan-400/30 bg-cyan-500/10 text-cyan-200'
                      }`}
                    >
                      {z.status_label}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Audit Event Log + Privacy Card */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="glass-card p-5 lg:col-span-8">
          <h3 className="mb-3 text-sm font-semibold text-white">Event & Review Audit Log</h3>
          <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
            {events.length === 0 ? (
              <p className="text-xs text-slate-400">No events recorded yet in this session.</p>
            ) : (
              events.map((ev) => (
                <div
                  key={ev.id}
                  className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-slate-400/10 bg-navy-950/60 px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-[10px] uppercase ${
                          ev.event_type === 'congestion_review'
                            ? 'bg-amber-500/20 text-amber-200'
                            : 'bg-cyan-500/15 text-cyan-200'
                        }`}
                      >
                        {ev.event_type}
                      </span>
                      <span className="text-[10px] text-slate-500">{ev.data_source}</span>
                    </div>
                    <p className="mt-1 text-slate-200">{ev.message}</p>
                  </div>
                  <span className="font-mono text-[10px] text-slate-500">
                    {new Date(ev.created_at).toLocaleTimeString()}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="glass-card flex flex-col justify-between p-5 lg:col-span-4">
          <div>
            <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-white">
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              Privacy & Limitations
            </h3>
            <ul className="space-y-2 text-xs text-slate-300">
              <li className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                No face recognition or biometric templates collected.
              </li>
              <li className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                No persistent individual ID tracking across frames.
              </li>
              <li className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                Only aggregate zone counts and flow rates are stored in SQLite.
              </li>
              <li className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                Raw uploads can be purged immediately after processing.
              </li>
            </ul>
          </div>

          <div className="mt-4 rounded-xl border border-amber-400/25 bg-amber-500/10 p-3 text-[11px] text-amber-100">
            <div className="mb-1 flex items-center gap-1.5 font-semibold">
              <AlertTriangle className="h-3.5 w-3.5 text-amber-300" />
              Not a Certified Safety System
            </div>
            Educational hackathon prototype only. Congestion flags are transparent demo heuristics and never trigger automated emergency decisions.
          </div>
        </div>
      </section>
    </div>
  )
}
