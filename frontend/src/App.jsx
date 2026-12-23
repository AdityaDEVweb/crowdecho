import { useCallback, useEffect, useState } from 'react'
import { AlertCircle, Info, RefreshCw, ShieldCheck } from 'lucide-react'
import { api } from './api/client'
import Sidebar from './components/Sidebar'
import TopHeader from './components/TopHeader'
import StatCards from './components/StatCards'
import VenueMap from './components/VenueMap'
import ZoneCards from './components/ZoneCards'
import CongestionPanel from './components/CongestionPanel'
import AnalyticsCharts from './components/AnalyticsCharts'
import VideoReplayView from './components/VideoReplayView'
import ReportsView from './components/ReportsView'
import SettingsView from './components/SettingsView'

export default function App() {
  const [activeTab, setActiveTab] = useState('overview')
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [dashboard, setDashboard] = useState(null)
  const [selectedZoneId, setSelectedZoneId] = useState('food-court')
  const [backendOnline, setBackendOnline] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [isPlaying, setIsPlaying] = useState(true)
  const [busy, setBusy] = useState(false)

  const fetchDashboard = useCallback(async () => {
    try {
      const data = await api.dashboard()
      setDashboard(data)
      setBackendOnline(true)
      setErrorMsg('')
    } catch (err) {
      setBackendOnline(false)
      setErrorMsg(
        `Backend API unreachable at /api (expected Flask on port 5001). ${err.message}`
      )
    }
  }, [])

  // Initial load
  useEffect(() => {
    fetchDashboard()
  }, [fetchDashboard])

  // Auto-advance simulation tick when in demo mode and playing
  const tickIntervalMs = Math.max(
    1500,
    Math.min(10000, Number(dashboard?.settings?.tick_interval_seconds ?? 3) * 1000)
  )
  const mode = dashboard?.session?.mode || 'demo'

  useEffect(() => {
    if (!isPlaying || !backendOnline || mode !== 'demo') return
    const timer = setInterval(async () => {
      try {
        const next = await api.simTick(1)
        setDashboard(next)
      } catch {
        setBackendOnline(false)
      }
    }, tickIntervalMs)
    return () => clearInterval(timer)
  }, [isPlaying, backendOnline, mode, tickIntervalMs])

  const handleStepTick = async () => {
    setBusy(true)
    try {
      const next = await api.simTick(1)
      setDashboard(next)
      setBackendOnline(true)
    } catch (err) {
      setErrorMsg(err.message)
    } finally {
      setBusy(false)
    }
  }

  const handleReset = async () => {
    setBusy(true)
    try {
      const next = await api.simReset(0)
      setDashboard(next)
      setSelectedZoneId('food-court')
      setIsPlaying(true)
      setBackendOnline(true)
    } catch (err) {
      setErrorMsg(err.message)
    } finally {
      setBusy(false)
    }
  }

  const handleJumpScenario = async (stage) => {
    setBusy(true)
    try {
      const next = await api.simScenario(stage)
      setDashboard(next)
      setSelectedZoneId('food-court')
      setBackendOnline(true)
    } catch (err) {
      setErrorMsg(err.message)
    } finally {
      setBusy(false)
    }
  }

  const session = dashboard?.session
  const stats = dashboard?.stats
  const zones = dashboard?.zones || []
  const timeSeries = dashboard?.time_series || []
  const alerts = dashboard?.alerts || []
  const capabilities = dashboard?.capabilities
  const isSimulated = session?.is_simulated !== false

  return (
    <div className="flex min-h-screen text-slate-100">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        flaggedCount={alerts.length}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopHeader
          activeTab={activeTab}
          session={session}
          backendOnline={backendOnline}
          isPlaying={isPlaying && mode === 'demo'}
          onTogglePlay={() => setIsPlaying((p) => !p)}
          onReset={handleReset}
          onStepTick={handleStepTick}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          busy={busy}
        />

        <main className="mx-auto w-full max-w-[1440px] flex-1 space-y-5 px-4 py-5 sm:px-6">
          {/* API Offline Banner */}
          {errorMsg && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-400/35 bg-rose-500/12 px-4 py-3 text-xs text-rose-100">
              <span className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-300" />
                {errorMsg}
              </span>
              <button
                type="button"
                onClick={fetchDashboard}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-400/35 bg-rose-500/20 px-3 py-1 font-medium text-white hover:bg-rose-500/30"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retry Connection
              </button>
            </div>
          )}

          {/* Subtle Data Source / Prototype Notice Bar */}
          {session && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-400/12 bg-navy-900/50 px-3.5 py-2 text-[11px] text-slate-300">
              <span className="flex items-center gap-2">
                <Info className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
                <span>{session.notice}</span>
              </span>
              <span className="flex items-center gap-1.5 text-slate-400">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                Educational Prototype · Aggregate-Only · No Face Recognition
              </span>
            </div>
          )}

          {/* Loading Skeleton */}
          {!dashboard && !errorMsg && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {[1, 2, 3, 4].map((k) => (
                <div key={k} className="glass-card h-32 animate-pulse bg-navy-900/50" />
              ))}
            </div>
          )}

          {/* Page Views */}
          {dashboard && (
            <div className="animate-fade-in-up space-y-5">
              {activeTab === 'overview' && (
                <>
                  <StatCards stats={stats} isSimulated={isSimulated} />
                  <VenueMap
                    zones={zones}
                    flows={stats?.flows || []}
                    selectedZoneId={selectedZoneId}
                    onSelectZone={setSelectedZoneId}
                    isSimulated={isSimulated}
                    onJumpScenario={handleJumpScenario}
                    compact
                  />
                  <CongestionPanel
                    zones={zones}
                    alerts={alerts}
                    selectedZoneId={selectedZoneId}
                    onSelectZone={setSelectedZoneId}
                  />
                  <ZoneCards
                    zones={zones}
                    selectedZoneId={selectedZoneId}
                    onSelectZone={setSelectedZoneId}
                  />
                  <AnalyticsCharts
                    timeSeries={timeSeries}
                    zones={zones}
                    isSimulated={isSimulated}
                  />
                </>
              )}

              {activeTab === 'live' && (
                <>
                  <StatCards stats={stats} isSimulated={isSimulated} />
                  <ZoneCards
                    zones={zones}
                    selectedZoneId={selectedZoneId}
                    onSelectZone={setSelectedZoneId}
                  />
                  <AnalyticsCharts
                    timeSeries={timeSeries}
                    zones={zones}
                    isSimulated={isSimulated}
                    expanded
                  />
                  <CongestionPanel
                    zones={zones}
                    alerts={alerts}
                    selectedZoneId={selectedZoneId}
                    onSelectZone={setSelectedZoneId}
                  />
                </>
              )}

              {activeTab === 'map' && (
                <>
                  <VenueMap
                    zones={zones}
                    flows={stats?.flows || []}
                    selectedZoneId={selectedZoneId}
                    onSelectZone={setSelectedZoneId}
                    isSimulated={isSimulated}
                    onJumpScenario={handleJumpScenario}
                  />
                  <ZoneCards
                    zones={zones}
                    selectedZoneId={selectedZoneId}
                    onSelectZone={setSelectedZoneId}
                  />
                  <CongestionPanel
                    zones={zones}
                    alerts={alerts}
                    selectedZoneId={selectedZoneId}
                    onSelectZone={setSelectedZoneId}
                  />
                </>
              )}

              {activeTab === 'replay' && (
                <VideoReplayView
                  capabilities={capabilities}
                  onDashboardUpdated={fetchDashboard}
                />
              )}

              {activeTab === 'reports' && <ReportsView />}

              {activeTab === 'settings' && (
                <SettingsView
                  capabilities={capabilities}
                  onSettingsSaved={fetchDashboard}
                />
              )}
            </div>
          )}

          {/* Footer */}
          <footer className="mt-8 border-t border-slate-400/10 pt-4 pb-6 text-center text-[11px] text-slate-500">
            CrowdEcho MVP · Privacy-Conscious Crowd Flow Analytics Prototype · Not a certified safety or emergency prediction system.
          </footer>
        </main>
      </div>
    </div>
  )
}
