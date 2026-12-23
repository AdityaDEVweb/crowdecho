import {
  Activity,
  FileBarChart2,
  Film,
  LayoutDashboard,
  Map,
  Settings,
  ShieldCheck,
  X,
} from 'lucide-react'

const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'live', label: 'Live Analytics', icon: Activity },
  { id: 'map', label: 'Venue Map', icon: Map },
  { id: 'replay', label: 'Video Replay', icon: Film },
  { id: 'reports', label: 'Reports', icon: FileBarChart2 },
  { id: 'settings', label: 'Settings', icon: Settings },
]

export function CrowdEchoLogo({ compact = false }) {
  return (
    <div className="flex items-center gap-3">
      <div className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-cyan-400/35 bg-gradient-to-br from-cyan-500/20 via-blue-600/25 to-navy-900 shadow-glow">
        <svg viewBox="0 0 36 36" className="h-7 w-7" aria-hidden="true">
          <circle cx="18" cy="18" r="14" fill="none" stroke="rgba(34,211,238,0.22)" strokeWidth="1.5" />
          <circle cx="18" cy="18" r="9.5" fill="none" stroke="rgba(56,189,248,0.5)" strokeWidth="1.6" strokeDasharray="4 2" />
          <circle cx="18" cy="18" r="4.2" fill="#22d3ee" />
          <circle cx="26.5" cy="11.5" r="2.2" fill="#60a5fa" />
          <circle cx="10" cy="24" r="1.9" fill="#38bdf8" />
        </svg>
      </div>
      {!compact && (
        <div className="min-w-0">
          <div className="flex items-baseline gap-1.5">
            <span className="text-lg font-bold tracking-tight text-white">
              Crowd<span className="bg-gradient-to-r from-cyan-300 to-blue-400 bg-clip-text text-transparent">Echo</span>
            </span>
          </div>
          <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-cyan-300/70">
            Flow Analytics AI
          </p>
        </div>
      )}
    </div>
  )
}

export default function Sidebar({
  activeTab,
  onSelectTab,
  flaggedCount = 0,
  mobileOpen = false,
  onCloseMobile,
}) {
  const navContent = (
    <div className="flex h-full flex-col justify-between p-4">
      <div>
        <div className="mb-8 flex items-center justify-between px-1">
          <CrowdEchoLogo />
          {mobileOpen && (
            <button
              type="button"
              onClick={onCloseMobile}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-white/5 hover:text-white lg:hidden"
              aria-label="Close navigation menu"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        <div className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">
          Workspace
        </div>
        <nav className="space-y-1" aria-label="Primary navigation">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  onSelectTab(id)
                  onCloseMobile?.()
                }}
                className={`group flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-150 ${
                  active
                    ? 'border border-cyan-400/30 bg-gradient-to-r from-cyan-500/18 to-blue-500/10 text-white shadow-glow'
                    : 'border border-transparent text-slate-400 hover:border-slate-400/10 hover:bg-white/[0.04] hover:text-slate-100'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon
                    className={`h-4 w-4 transition ${
                      active ? 'text-cyan-300' : 'text-slate-500 group-hover:text-cyan-300/80'
                    }`}
                  />
                  {label}
                </span>
                {id === 'overview' && flaggedCount > 0 && (
                  <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-amber-500/20 px-1.5 text-[11px] font-semibold text-amber-300 ring-1 ring-amber-400/40">
                    {flaggedCount}
                  </span>
                )}
              </button>
            )
          })}
        </nav>
      </div>

      {/* Privacy & Prototype Pledge */}
      <div className="mt-6 rounded-2xl border border-cyan-400/15 bg-navy-950/80 p-3.5">
        <div className="mb-1.5 flex items-center gap-2 text-xs font-semibold text-cyan-300">
          <ShieldCheck className="h-4 w-4" />
          Privacy-First Mode
        </div>
        <p className="text-[11px] leading-relaxed text-slate-400">
          Aggregate zone counts only. No face recognition, no identity tracking, no automated safety decisions.
        </p>
        <div className="mt-2.5 flex items-center gap-1.5 text-[10px] font-medium text-slate-500">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
          Educational Hackathon MVP
        </div>
      </div>
    </div>
  )

  return (
    <>
      {/* Desktop fixed sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-slate-400/10 bg-[#060b18]/85 backdrop-blur-2xl lg:sticky lg:top-0 lg:block lg:h-screen">
        {navContent}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/65 backdrop-blur-sm"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 h-full w-64 border-r border-cyan-400/20 bg-[#060b18] shadow-2xl">
            {navContent}
          </aside>
        </div>
      )}
    </>
  )
}
