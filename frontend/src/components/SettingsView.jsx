import { useEffect, useState } from 'react'
import { CheckCircle2, Cpu, RotateCcw, Save, ShieldCheck } from 'lucide-react'
import { api } from '../api/client'

export default function SettingsView({ capabilities, onSettingsSaved }) {
  const [form, setForm] = useState(null)
  const [defaults, setDefaults] = useState(null)
  const [saving, setSaving] = useState(false)
  const [savedMsg, setSavedMsg] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    api
      .getSettings()
      .then((res) => {
        setForm(res.settings)
        setDefaults(res.defaults)
      })
      .catch((err) => setError(err.message))
  }, [])

  const updateField = (key, val) => {
    setForm((prev) => ({ ...prev, [key]: val }))
    setSavedMsg('')
  }

  const handleSave = async (e) => {
    e.preventDefault()
    setSaving(true)
    setError('')
    setSavedMsg('')
    try {
      const res = await api.updateSettings(form)
      setForm(res.settings)
      setSavedMsg('Settings saved and applied immediately to rolling-window analysis.')
      onSettingsSaved?.(res.settings)
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const handleRestoreDefaults = () => {
    if (defaults) {
      setForm({ ...defaults })
      setSavedMsg('')
    }
  }

  if (!form) {
    return (
      <div className="glass-card p-8 text-center text-sm text-slate-400">
        Loading configuration…
      </div>
    )
  }

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      <form onSubmit={handleSave} className="glass-card space-y-5 p-6 lg:col-span-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-white">Congestion Demo Rule Parameters</h2>
            <p className="text-xs text-slate-400">
              Adjust rolling-window sensitivity transparently. Changes re-evaluate all zones immediately.
            </p>
          </div>
          <button type="button" onClick={handleRestoreDefaults} className="btn-secondary text-xs">
            <RotateCcw className="h-3.5 w-3.5" />
            Defaults
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="rounded-xl border border-slate-400/15 bg-navy-950/60 p-4">
            <div className="flex items-center justify-between text-xs font-medium text-slate-200">
              <span>Rolling Window Size</span>
              <span className="font-mono text-cyan-300">{form.rolling_window_size} samples</span>
            </div>
            <input
              type="range"
              min={1}
              max={8}
              value={form.rolling_window_size}
              onChange={(e) => updateField('rolling_window_size', Number(e.target.value))}
              className="mt-2.5 w-full accent-cyan-400"
            />
            <span className="text-[11px] text-slate-400">Number of readings averaged to smooth noise.</span>
          </label>

          <label className="rounded-xl border border-slate-400/15 bg-navy-950/60 p-4">
            <div className="flex items-center justify-between text-xs font-medium text-slate-200">
              <span>Consecutive Windows to Flag</span>
              <span className="font-mono text-amber-300">{form.consecutive_windows} windows</span>
            </div>
            <input
              type="range"
              min={1}
              max={6}
              value={form.consecutive_windows}
              onChange={(e) => updateField('consecutive_windows', Number(e.target.value))}
              className="mt-2.5 w-full accent-amber-400"
            />
            <span className="text-[11px] text-slate-400">Persistence required before review badge appears.</span>
          </label>

          <label className="rounded-xl border border-slate-400/15 bg-navy-950/60 p-4">
            <div className="flex items-center justify-between text-xs font-medium text-slate-200">
              <span>Count Rise Threshold</span>
              <span className="font-mono text-cyan-300">+{form.count_rise_threshold} ppl/win</span>
            </div>
            <input
              type="range"
              min={0.5}
              max={10}
              step={0.5}
              value={form.count_rise_threshold}
              onChange={(e) => updateField('count_rise_threshold', Number(e.target.value))}
              className="mt-2.5 w-full accent-cyan-400"
            />
            <span className="text-[11px] text-slate-400">Minimum rolling count gain per window.</span>
          </label>

          <label className="rounded-xl border border-slate-400/15 bg-navy-950/60 p-4">
            <div className="flex items-center justify-between text-xs font-medium text-slate-200">
              <span>Incoming Flow Rise Threshold</span>
              <span className="font-mono text-cyan-300">+{form.incoming_rise_threshold}/min</span>
            </div>
            <input
              type="range"
              min={0.5}
              max={6}
              step={0.5}
              value={form.incoming_rise_threshold}
              onChange={(e) => updateField('incoming_rise_threshold', Number(e.target.value))}
              className="mt-2.5 w-full accent-cyan-400"
            />
            <span className="text-[11px] text-slate-400">Minimum rolling incoming flow increase per window.</span>
          </label>

          <label className="rounded-xl border border-slate-400/15 bg-navy-950/60 p-4">
            <div className="flex items-center justify-between text-xs font-medium text-slate-200">
              <span>Demo Auto-Update Interval</span>
              <span className="font-mono text-cyan-300">{form.tick_interval_seconds}s</span>
            </div>
            <input
              type="range"
              min={1}
              max={10}
              value={form.tick_interval_seconds}
              onChange={(e) => updateField('tick_interval_seconds', Number(e.target.value))}
              className="mt-2.5 w-full accent-blue-400"
            />
            <span className="text-[11px] text-slate-400">Seconds between synthetic live ticks.</span>
          </label>

          <div className="flex flex-col justify-center gap-3 rounded-xl border border-slate-400/15 bg-navy-950/60 p-4 text-xs text-slate-200">
            <label className="flex cursor-pointer items-center justify-between">
              <span>Auto-tick simulation on load</span>
              <input
                type="checkbox"
                checked={Boolean(form.auto_tick_enabled)}
                onChange={(e) => updateField('auto_tick_enabled', e.target.checked)}
                className="h-4 w-4 accent-cyan-400"
              />
            </label>
            <label className="flex cursor-pointer items-center justify-between">
              <span>Retain raw MP4 uploads by default</span>
              <input
                type="checkbox"
                checked={Boolean(form.retain_raw_uploads)}
                onChange={(e) => updateField('retain_raw_uploads', e.target.checked)}
                className="h-4 w-4 accent-cyan-400"
              />
            </label>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={saving} className="btn-primary text-xs">
            <Save className="h-4 w-4" />
            {saving ? 'Saving…' : 'Save Parameters'}
          </button>
          {savedMsg && (
            <span className="flex items-center gap-1.5 text-xs text-emerald-300">
              <CheckCircle2 className="h-4 w-4" />
              {savedMsg}
            </span>
          )}
          {error && <span className="text-xs text-rose-300">{error}</span>}
        </div>
      </form>

      {/* Diagnostics & Privacy Column */}
      <div className="space-y-4 lg:col-span-4">
        <div className="glass-card p-5">
          <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-white">
            <Cpu className="h-4 w-4 text-cyan-400" />
            Computer Vision Runtime
          </h3>
          <dl className="space-y-2.5 text-xs">
            <div className="flex justify-between">
              <dt className="text-slate-400">OpenCV Available</dt>
              <dd className={capabilities?.opencv_available ? 'text-emerald-300 font-semibold' : 'text-amber-300'}>
                {capabilities?.opencv_available ? `Yes (${capabilities.opencv_version})` : 'Not installed'}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-400">Ultralytics YOLO</dt>
              <dd className={capabilities?.yolo_available ? 'text-emerald-300 font-semibold' : 'text-amber-300'}>
                {capabilities?.yolo_available ? 'Available' : 'Fallback Mode'}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-400">Active Pipeline</dt>
              <dd className="font-mono text-cyan-200">{capabilities?.preferred_backend || 'simulated_fallback'}</dd>
            </div>
          </dl>
        </div>

        <div className="glass-card p-5">
          <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-white">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            Non-Negotiable Privacy Rules
          </h3>
          <p className="text-xs leading-relaxed text-slate-400">
            Face recognition, biometric matching, persistent identity tracking, and automated emergency decisions are disabled by architecture in CrowdEcho.
          </p>
        </div>
      </div>
    </div>
  )
}
