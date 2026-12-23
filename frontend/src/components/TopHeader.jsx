import {
  Cpu,
  Menu,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Sparkles,
  Video,
} from 'lucide-react'

const PAGE_TITLES = {
  overview: { title: 'Command Overview', subtitle: 'Aggregate crowd density & flow intelligence across venue zones' },
  live: { title: 'Live Analytics', subtitle: 'Real-time rolling windows, inflow/outflow balance, and trend diagnostics' },
  map: { title: 'Interactive Venue Map', subtitle: 'Simulated college fest layout with anonymous dots & aggregate flow arrows' },
  replay: { title: 'Video Replay & Detection', subtitle: 'Upload sample MP4 footage or inspect the built-in simulated demo clip' },
  reports: { title: 'Session Reports', subtitle: 'Exportable aggregate metrics, event audit trail, and privacy disclosures' },
  settings: { title: 'Analytics Settings', subtitle: 'Tune transparent congestion review rules and privacy retention policies' },
}

export default function TopHeader({
  activeTab,
  session,
  backendOnline,
  isPlaying,
  onTogglePlay,
  onReset,
  onStepTick,
  onOpenMobileMenu,
  busy = false,
}) {
  const page = PAGE_TITLES[activeTab] || PAGE_TITLES.overview
  const isSimulated = session?.is_simulated !== false
  const procStatus = session?.processing?.status || 'idle'

  const procPill = {
    processing: { label: 'Processing Video', color: 'border-blue-400/40 bg-blue-500/15 text-blue-200', dot: 'bg-blue-400 animate-ping' },
    complete: { label: 'CV Analysis Complete', color: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200', dot: 'bg-emerald-400' },
    fallback: { label: 'Simulated Fallback', color: 'border-amber-400/40 bg-amber-500/15 text-amber-200', dot: 'bg-amber-400' },
    error: { label: 'Processing Error', color: 'border-rose-400/40 bg-rose-500/15 text-rose-200', dot: 'bg-rose-400' },
    idle: { label: isPlaying ? 'Streaming Demo' : 'Paused', color: 'border-cyan-400/30 bg-cyan-500/10 text-cyan-200', dot: isPlaying ? 'bg-cyan-400 animate-pulse' : 'bg-slate-400' },
  }[procStatus] || { label: 'Ready', color: 'border-slate-400/20 bg-slate-500/10 text-slate-300', dot: 'bg-slate-400' }

  return (
    <header className="sticky top-0 z-30 border-b border-slate-400/10 bg-[#050914]/80 backdrop-blur-xl">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            className="rounded-xl border border-slate-400/15 bg-navy-900/70 p-2 text-slate-300 hover:border-cyan-400/40 hover:text-white lg:hidden"
            aria-label="Open navigation menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-white sm:text-xl">
              {page.title}
            </h1>
            <p className="hidden text-xs text-slate-400 sm:block">{page.subtitle}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Mode Indicator */}
          {isSimulated ? (
            <span className="pill border-amber-400/35 bg-amber-500/12 text-amber-200">
              <Sparkles className="h-3.5 w-3.5" />
              DEMO MODE · SIMULATED DATA
            </span>
          ) : (
            <span className="pill border-emerald-400/40 bg-emerald-500/15 text-emerald-200">
              <Video className="h-3.5 w-3.5" />
              REAL CV ({session?.detection_backend || 'YOLO'})
            </span>
          )}

          {/* Session Connectivity */}
          <span
            className={`pill ${
              backendOnline
                ? 'border-cyan-400/30 bg-cyan-500/10 text-cyan-200'
                : 'border-rose-400/35 bg-rose-500/15 text-rose-200'
            }`}
          >
            <Radio className="h-3.5 w-3.5" />
            {backendOnline ? 'API Connected' : 'API Offline'}
          </span>

          {/* Processing Status */}
          <span className={`pill hidden md:inline-flex ${procPill.color}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${procPill.dot}`} />
            {procPill.label}
          </span>

          {/* Quick Live Controls */}
          <div className="ml-1 flex items-center gap-1.5 rounded-xl border border-slate-400/15 bg-navy-900/75 p-1">
            <button
              type="button"
              onClick={onTogglePlay}
              disabled={busy}
              className="flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium text-slate-200 transition hover:bg-cyan-500/15 hover:text-cyan-200 disabled:opacity-50"
              title={isPlaying ? 'Pause auto-simulation' : 'Resume auto-simulation'}
            >
              {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{isPlaying ? 'Pause' : 'Live'}</span>
            </button>
            <button
              type="button"
              onClick={onStepTick}
              disabled={busy}
              className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-slate-300 transition hover:bg-white/10 hover:text-white disabled:opacity-50"
              title="Advance one time window"
            >
              <Cpu className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">Step</span>
            </button>
            <button
              type="button"
              onClick={onReset}
              disabled={busy}
              className="flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium text-cyan-200 transition hover:bg-cyan-500/20 disabled:opacity-50"
              title="Reset simulation back to calm baseline"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Reset</span>
            </button>
          </div>
        </div>
      </div>
    </header>
  )
}
