import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Eye,
  Film,
  Pause,
  Play,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Video,
} from 'lucide-react'
import {
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  CartesianGrid,
  ReferenceLine,
} from 'recharts'
import { api } from '../api/client'
import { formatBytes } from '../utils/formatters'

const ZONE_COLORS = {
  'main-gate': { stroke: '#38bdf8', label: 'MAIN GATE', bg: 'rgba(56,189,248,0.12)' },
  'food-court': { stroke: '#22d3ee', label: 'FOOD COURT', bg: 'rgba(34,211,238,0.12)' },
  stage: { stroke: '#3b82f6', label: 'STAGE', bg: 'rgba(59,130,246,0.12)' },
}

export default function VideoReplayView({ capabilities, onDashboardUpdated }) {
  const [uploads, setUploads] = useState([])
  const [selectedId, setSelectedId] = useState('demo-fest-clip')
  const [replay, setReplay] = useState(null)
  const [loadingReplay, setLoadingReplay] = useState(false)

  // Upload & processing state
  const [selectedFile, setSelectedFile] = useState(null)
  const [localPreviewUrl, setLocalPreviewUrl] = useState('')
  const [uploading, setUploading] = useState(false)
  const [processing, setProcessing] = useState(false)
  const [statusBanner, setStatusBanner] = useState(null)
  const [deleteRawAfter, setDeleteRawAfter] = useState(false)
  const [sampleEverySec, setSampleEverySec] = useState(1.0)
  const [showBoxes, setShowBoxes] = useState(true)
  const [showZones, setShowZones] = useState(true)

  // Replay playback state
  const [currentFrameIdx, setCurrentFrameIdx] = useState(0)
  const [isPlaying, setIsPlaying] = useState(false)
  const videoRef = useRef(null)
  const fileInputRef = useRef(null)

  const loadUploads = async () => {
    try {
      const data = await api.listUploads()
      setUploads(data.uploads || [])
      return data.uploads || []
    } catch {
      return []
    }
  }

  const loadReplay = async (uploadId) => {
    setLoadingReplay(true)
    setIsPlaying(false)
    try {
      const data = await api.getReplay(uploadId)
      setReplay(data)
      setSelectedId(uploadId)
      setCurrentFrameIdx(0)
    } catch (err) {
      setStatusBanner({ type: 'error', text: `Failed to load replay: ${err.message}` })
    } finally {
      setLoadingReplay(false)
    }
  }

  useEffect(() => {
    loadUploads().then(() => {
      loadReplay('demo-fest-clip')
    })
  }, [])

  // Cleanup preview blob URL
  useEffect(() => {
    return () => {
      if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl)
    }
  }, [localPreviewUrl])

  // Drive playback when viewing simulated frame-by-frame or no raw MP4
  const frames = replay?.frames || []
  const currentFrame = frames[currentFrameIdx] || frames[0] || null

  useEffect(() => {
    if (!isPlaying || frames.length === 0) return
    if (replay?.has_playable_video && videoRef.current) {
      videoRef.current.play().catch(() => {})
      return
    }
    const timer = setInterval(() => {
      setCurrentFrameIdx((prev) => (prev + 1 >= frames.length ? 0 : prev + 1))
    }, 650)
    return () => clearInterval(timer)
  }, [isPlaying, frames.length, replay?.has_playable_video])

  const handleVideoTimeUpdate = () => {
    const el = videoRef.current
    if (!el || frames.length === 0) return
    const t = el.currentTime
    let nearest = 0
    let bestDiff = Infinity
    for (let i = 0; i < frames.length; i++) {
      const diff = Math.abs(frames[i].timestamp_sec - t)
      if (diff < bestDiff) {
        bestDiff = diff
        nearest = i
      }
    }
    setCurrentFrameIdx(nearest)
  }

  const handleFileChange = (file) => {
    if (!file) return
    const ext = file.name.split('.').pop()?.toLowerCase()
    if (!['mp4', 'mov', 'avi', 'webm', 'mkv'].includes(ext)) {
      setStatusBanner({ type: 'error', text: 'Please select a valid sample video file (.mp4, .mov, .avi, .webm).' })
      return
    }
    if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl)
    setSelectedFile(file)
    setLocalPreviewUrl(URL.createObjectURL(file))
    setStatusBanner({
      type: 'info',
      text: `Selected ${file.name} (${formatBytes(file.size)}). Click "Upload & Analyze" to run aggregate person detection.`,
    })
  }

  const handleUploadAndProcess = async (forceSimulated = false) => {
    if (!selectedFile) {
      setStatusBanner({ type: 'error', text: 'Choose a sample MP4 video first, or inspect the built-in Demo Clip below.' })
      return
    }
    setUploading(true)
    setStatusBanner(null)
    try {
      const uploaded = await api.uploadVideo(selectedFile)
      setUploading(false)
      setProcessing(true)
      const result = await api.processVideo({
        upload_id: uploaded.upload_id,
        sample_every_sec: sampleEverySec,
        delete_raw_after: deleteRawAfter,
        force_simulated: forceSimulated,
        activate_dashboard: true,
      })
      setStatusBanner({
        type: result.is_simulated ? 'warning' : 'success',
        text: `${result.notice} (${result.frame_count} sampled frames processed)`,
      })
      await loadUploads()
      await loadReplay(uploaded.upload_id)
      onDashboardUpdated?.()
    } catch (err) {
      setStatusBanner({ type: 'error', text: err.message || 'Upload/processing failed.' })
    } finally {
      setUploading(false)
      setProcessing(false)
    }
  }

  const handleActivateDemoReplay = async () => {
    setProcessing(true)
    try {
      const res = await api.processVideo({
        upload_id: 'demo-fest-clip',
        force_simulated: true,
        activate_dashboard: true,
      })
      setStatusBanner({ type: 'warning', text: res.notice })
      await loadReplay('demo-fest-clip')
      onDashboardUpdated?.()
    } catch (err) {
      setStatusBanner({ type: 'error', text: err.message })
    } finally {
      setProcessing(false)
    }
  }

  const handleDeleteUpload = async (id) => {
    try {
      await api.deleteUpload(id)
      const next = await loadUploads()
      setStatusBanner({ type: 'info', text: 'Raw footage deleted immediately (privacy retention control).' })
      if (selectedId === id) {
        await loadReplay(next[0]?.upload_id || 'demo-fest-clip')
      }
      onDashboardUpdated?.()
    } catch (err) {
      setStatusBanner({ type: 'error', text: err.message })
    }
  }

  const scrubToFrame = (idx) => {
    setCurrentFrameIdx(idx)
    if (replay?.has_playable_video && videoRef.current && frames[idx]) {
      videoRef.current.currentTime = frames[idx].timestamp_sec
    }
  }

  const trendSeries = useMemo(
    () =>
      frames.map((f) => ({
        label: f.label,
        total: f.total_people,
        main_gate: f.zone_counts?.['main-gate'] ?? 0,
        food_court: f.zone_counts?.['food-court'] ?? 0,
        stage: f.zone_counts?.stage ?? 0,
      })),
    [frames]
  )

  const cvBackend = capabilities?.preferred_backend || 'simulated_fallback'

  return (
    <div className="space-y-5">
      {/* Top Upload & Detection Pipeline Card */}
      <section className="glass-card p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-white">Sample Video Upload & CV Detection</h2>
            <p className="text-xs text-slate-400">
              OpenCV + pretrained YOLOv8 person detection (class 0 only). Falls back cleanly to simulated data when unavailable.
            </p>
          </div>
          <span
            className={`pill text-[10px] ${
              cvBackend === 'yolov8'
                ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                : cvBackend === 'opencv_hog'
                ? 'border-sky-400/40 bg-sky-500/15 text-sky-200'
                : 'border-amber-400/40 bg-amber-500/15 text-amber-200'
            }`}
          >
            <Cpu className="h-3.5 w-3.5" />
            Backend:{' '}
            {cvBackend === 'yolov8'
              ? 'YOLOv8n + OpenCV'
              : cvBackend === 'opencv_hog'
              ? 'OpenCV HOG Fallback'
              : cvBackend === 'opencv_motion_contour'
              ? 'OpenCV MOG2 Estimator'
              : 'Simulated Fallback'}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Dropzone */}
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault()
              handleFileChange(e.dataTransfer.files?.[0])
            }}
            className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-cyan-400/25 bg-navy-950/60 p-6 text-center transition hover:border-cyan-400/50 lg:col-span-5"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="video/mp4,video/webm,video/quicktime,video/x-msvideo,.mp4,.mov,.avi,.webm"
              className="hidden"
              onChange={(e) => handleFileChange(e.target.files?.[0])}
            />
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-cyan-400/30 bg-cyan-500/15 text-cyan-300">
              <Upload className="h-6 w-6" />
            </div>
            <p className="text-sm font-medium text-white">
              {selectedFile ? selectedFile.name : 'Drop sample MP4 footage here'}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              {selectedFile
                ? `${formatBytes(selectedFile.size)} · ready to analyze`
                : 'Authorized/sample clips only · Max 150 MB'}
            </p>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="btn-secondary mt-3 text-xs"
            >
              Browse Video File
            </button>
          </div>

          {/* Preview + Processing Controls */}
          <div className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-400/15 bg-navy-950/55 p-4 lg:col-span-7">
            {localPreviewUrl ? (
              <div className="overflow-hidden rounded-xl border border-slate-400/15 bg-black">
                <video src={localPreviewUrl} controls className="max-h-40 w-full object-contain" />
              </div>
            ) : (
              <div className="flex h-28 items-center justify-center rounded-xl border border-slate-400/10 bg-navy-900/40 text-xs text-slate-400">
                <Video className="mr-2 h-4 w-4 text-cyan-400" />
                Select a video to preview it here before processing, or replay the built-in simulated clip below.
              </div>
            )}

            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300">
              <label className="flex items-center gap-2">
                <span>Sample every</span>
                <select
                  value={sampleEverySec}
                  onChange={(e) => setSampleEverySec(Number(e.target.value))}
                  className="rounded-lg border border-slate-400/20 bg-navy-900 px-2 py-1 text-xs text-white"
                >
                  <option value={0.5}>0.5s</option>
                  <option value={1}>1.0s</option>
                  <option value={2}>2.0s</option>
                </select>
              </label>

              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={deleteRawAfter}
                  onChange={(e) => setDeleteRawAfter(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-500 bg-navy-900 accent-cyan-400"
                />
                <span className="flex items-center gap-1">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                  Delete raw MP4 after processing (privacy)
                </span>
              </label>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handleUploadAndProcess(false)}
                disabled={!selectedFile || uploading || processing}
                className="btn-primary text-xs"
              >
                {uploading
                  ? 'Uploading…'
                  : processing
                  ? 'Analyzing frames…'
                  : 'Upload & Analyze (CV/YOLO)'}
              </button>
              <button
                type="button"
                onClick={handleActivateDemoReplay}
                disabled={processing}
                className="btn-secondary text-xs"
              >
                <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                Load Built-in Demo Clip
              </button>
            </div>
          </div>
        </div>

        {statusBanner && (
          <div
            className={`mt-3 flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
              statusBanner.type === 'error'
                ? 'border-rose-400/40 bg-rose-500/12 text-rose-200'
                : statusBanner.type === 'warning'
                ? 'border-amber-400/35 bg-amber-500/12 text-amber-100'
                : statusBanner.type === 'success'
                ? 'border-emerald-400/35 bg-emerald-500/12 text-emerald-100'
                : 'border-cyan-400/30 bg-cyan-500/10 text-cyan-100'
            }`}
          >
            {statusBanner.type === 'success' ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            <span>{statusBanner.text}</span>
          </div>
        )}
      </section>

      {/* Replay Stage */}
      <section className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="glass-card p-5 xl:col-span-8">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-white">
                  Replay: {replay?.filename || 'sample_fest_demo.mp4'}
                </h2>
                {replay?.is_simulated ? (
                  <span className="pill border-amber-400/35 bg-amber-500/12 text-[10px] text-amber-200">
                    SIMULATED OVERLAY DATA
                  </span>
                ) : (
                  <span className="pill border-emerald-400/35 bg-emerald-500/15 text-[10px] text-emerald-200">
                    REAL DETECTION ({replay?.detection_backend})
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-[11px] text-slate-400">
                Approximate anonymous person boxes assigned to Main Gate, Food Court, and Stage. No face IDs.
              </p>
            </div>

            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => setShowBoxes((v) => !v)}
                className={`rounded-lg border px-2.5 py-1 transition ${
                  showBoxes
                    ? 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200'
                    : 'border-slate-400/20 bg-navy-950 text-slate-400'
                }`}
              >
                Detections
              </button>
              <button
                type="button"
                onClick={() => setShowZones((v) => !v)}
                className={`rounded-lg border px-2.5 py-1 transition ${
                  showZones
                    ? 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200'
                    : 'border-slate-400/20 bg-navy-950 text-slate-400'
                }`}
              >
                Zones
              </button>
            </div>
          </div>

          {/* Video + SVG Detection Overlay Viewport */}
          <div className="bg-cyber-grid relative aspect-video w-full overflow-hidden rounded-2xl border border-cyan-400/20 bg-[#050914]">
            {loadingReplay ? (
              <div className="flex h-full items-center justify-center text-sm text-slate-400">
                Loading replay timeline…
              </div>
            ) : replay?.has_playable_video ? (
              <video
                ref={videoRef}
                src={replay.video_url}
                onTimeUpdate={handleVideoTimeUpdate}
                onEnded={() => setIsPlaying(false)}
                className="h-full w-full object-contain"
                muted
                playsInline
              />
            ) : (
              /* Clean stylized overhead synthetic background when raw MP4 isn't stored */
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,rgba(14,165,233,0.08),transparent_70%)]">
                <div className="flex h-full items-end justify-center pb-3 text-[11px] font-mono text-slate-500">
                  SYNTHETIC OVERHEAD CANVAS · NO RAW FOOTAGE STORED
                </div>
              </div>
            )}

            {/* SVG Overlay Layer */}
            <svg
              viewBox="0 0 1000 562"
              className="pointer-events-none absolute inset-0 h-full w-full"
              preserveAspectRatio="none"
            >
              {showZones && (
                <>
                  {[
                    { id: 'main-gate', x: 0, w: 333 },
                    { id: 'food-court', x: 333, w: 334 },
                    { id: 'stage', x: 667, w: 333 },
                  ].map((zr) => {
                    const zc = ZONE_COLORS[zr.id]
                    const cnt = currentFrame?.zone_counts?.[zr.id] ?? 0
                    return (
                      <g key={zr.id}>
                        <rect
                          x={zr.x + 6}
                          y={8}
                          width={zr.w - 12}
                          height={546}
                          rx="12"
                          fill={replay?.has_playable_video ? 'transparent' : zc.bg}
                          stroke={zc.stroke}
                          strokeOpacity="0.45"
                          strokeWidth="1.8"
                          strokeDasharray="8 6"
                        />
                        <rect
                          x={zr.x + 18}
                          y={18}
                          width={175}
                          height={28}
                          rx="8"
                          fill="rgba(4,7,17,0.82)"
                          stroke={zc.stroke}
                          strokeOpacity="0.5"
                        />
                        <text
                          x={zr.x + 28}
                          y={36}
                          fill="#f8fafc"
                          fontSize="13"
                          fontFamily="monospace"
                          fontWeight="600"
                        >
                          {zc.label}: ~{cnt}
                        </text>
                      </g>
                    )
                  })}
                </>
              )}

              {showBoxes &&
                (currentFrame?.detections || []).map((d, idx) => {
                  const zc = ZONE_COLORS[d.zone_id] || ZONE_COLORS['food-court']
                  return (
                    <g key={idx}>
                      <rect
                        x={d.x * 1000}
                        y={d.y * 562}
                        width={Math.max(12, d.w * 1000)}
                        height={Math.max(18, d.h * 562)}
                        rx="4"
                        fill={`${zc.stroke}1A`}
                        stroke={zc.stroke}
                        strokeWidth="1.6"
                      />
                      <circle cx={d.cx * 1000} cy={d.cy * 562} r="3" fill="#ffffff" opacity="0.85" />
                    </g>
                  )
                })}
            </svg>

            {/* Frame HUD */}
            <div className="pointer-events-none absolute bottom-3 left-3 flex items-center gap-2 rounded-full border border-slate-400/20 bg-navy-950/85 px-3 py-1 text-[11px] font-mono text-slate-200">
              <Eye className="h-3.5 w-3.5 text-cyan-400" />
              <span>{currentFrame?.label || '00:00'}</span>
              <span className="text-slate-500">|</span>
              <span>Total: ~{currentFrame?.total_people ?? 0}</span>
              <span className="text-slate-500">|</span>
              <span className="text-cyan-300">{currentFrame?.detections?.length ?? 0} boxes</span>
            </div>
          </div>

          {/* Playback & Timeline Scrubber */}
          <div className="mt-4 flex items-center gap-3 rounded-xl border border-slate-400/15 bg-navy-950/70 px-3.5 py-2.5">
            <button
              type="button"
              onClick={() => {
                if (replay?.has_playable_video && videoRef.current) {
                  if (isPlaying) videoRef.current.pause()
                  else videoRef.current.play().catch(() => {})
                }
                setIsPlaying((p) => !p)
              }}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white shadow-glow"
              aria-label={isPlaying ? 'Pause replay' : 'Play replay'}
            >
              {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 ml-0.5" />}
            </button>
            <div className="flex-1">
              <input
                type="range"
                min={0}
                max={Math.max(0, frames.length - 1)}
                value={currentFrameIdx}
                onChange={(e) => scrubToFrame(Number(e.target.value))}
                className="w-full accent-cyan-400"
                aria-label="Replay frame timeline"
              />
              <div className="mt-0.5 flex justify-between font-mono text-[10px] text-slate-400">
                <span>Frame {currentFrameIdx + 1} / {Math.max(1, frames.length)}</span>
                <span>T+{currentFrame?.timestamp_sec?.toFixed(1) ?? '0.0'}s</span>
                <span>{replay?.duration_sec?.toFixed(1) ?? '16.0'}s clip</span>
              </div>
            </div>
          </div>
        </div>

        {/* Right Side: Live Frame Zone Breakdown + Library */}
        <div className="space-y-4 xl:col-span-4">
          <div className="glass-card p-5">
            <h3 className="mb-3 text-sm font-semibold text-white">Current Frame Zone Breakdown</h3>
            <div className="space-y-2.5">
              {['main-gate', 'food-court', 'stage'].map((zid) => {
                const count = currentFrame?.zone_counts?.[zid] ?? 0
                const flow = currentFrame?.zone_flows?.[zid] || { incoming: 0, outgoing: 0 }
                const zc = ZONE_COLORS[zid]
                return (
                  <div
                    key={zid}
                    className="rounded-xl border border-slate-400/15 bg-navy-950/70 p-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-2 text-xs font-semibold text-white">
                        <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: zc.stroke }} />
                        {zc.label}
                      </span>
                      <span className="font-mono text-lg font-bold text-white">~{count}</span>
                    </div>
                    <div className="mt-1 flex justify-between font-mono text-[11px] text-slate-400">
                      <span>Est. In: {flow.incoming}/win</span>
                      <span>Est. Out: {flow.outgoing}/win</span>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          <div className="glass-card p-5">
            <h3 className="mb-2.5 flex items-center gap-2 text-sm font-semibold text-white">
              <Film className="h-4 w-4 text-cyan-400" />
              Available Clips ({uploads.length})
            </h3>
            <div className="max-h-52 space-y-2 overflow-y-auto pr-1">
              {uploads.map((u) => (
                <div
                  key={u.upload_id}
                  className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 text-xs transition ${
                    selectedId === u.upload_id
                      ? 'border-cyan-400/45 bg-cyan-500/12 text-white'
                      : 'border-slate-400/15 bg-navy-950/60 text-slate-300 hover:border-cyan-400/30'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => loadReplay(u.upload_id)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="truncate font-medium">{u.filename}</div>
                    <div className="text-[10px] text-slate-400">
                      {u.source_type === 'builtin_demo' ? 'Built-in Simulated' : u.detection_backend || u.processing_status}{' '}
                      · {u.frame_count || 0} frames
                    </div>
                  </button>
                  {u.source_type !== 'builtin_demo' && (
                    <button
                      type="button"
                      onClick={() => handleDeleteUpload(u.upload_id)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/20 hover:text-rose-300"
                      title="Delete raw footage (privacy)"
                      aria-label={`Delete ${u.filename}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Replay Movement Trends Chart */}
      <section className="glass-card p-5">
        <div className="mb-3">
          <h3 className="text-sm font-semibold text-white">Replay Timeline Movement Trends</h3>
          <p className="text-[11px] text-slate-400">
            Frame-by-frame zone count estimates synchronized with the playback scrubber.
          </p>
        </div>
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={trendSeries} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
              <CartesianGrid stroke="rgba(148,163,184,0.1)" strokeDasharray="3 3" />
              <XAxis dataKey="label" tick={{ fill: '#64748b', fontSize: 10 }} />
              <YAxis tick={{ fill: '#64748b', fontSize: 10 }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#060c1d',
                  borderColor: 'rgba(34,211,238,0.3)',
                  borderRadius: '12px',
                  fontSize: '12px',
                }}
              />
              {currentFrame?.label && (
                <ReferenceLine x={currentFrame.label} stroke="#22d3ee" strokeDasharray="4 4" />
              )}
              <Line type="monotone" dataKey="main_gate" name="Main Gate" stroke="#38bdf8" strokeWidth={2} dot={false} />
              <Line type="monotone" dataKey="food_court" name="Food Court" stroke="#fbbf24" strokeWidth={2.4} dot={false} />
              <Line type="monotone" dataKey="stage" name="Stage" stroke="#3b82f6" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  )
}
