// Client-side helper utilities for formatting trends, colors, and fallback notices

export function trendMeta(trend) {
  if (trend === 'rising') {
    return {
      label: 'Rising',
      textClass: 'text-amber-300',
      badgeClass: 'border-amber-400/35 bg-amber-500/12 text-amber-200',
      dotClass: 'bg-amber-400',
    }
  }
  if (trend === 'falling') {
    return {
      label: 'Falling',
      textClass: 'text-emerald-300',
      badgeClass: 'border-emerald-400/35 bg-emerald-500/12 text-emerald-200',
      dotClass: 'bg-emerald-400',
    }
  }
  return {
    label: 'Stable',
    textClass: 'text-cyan-300',
    badgeClass: 'border-cyan-400/30 bg-cyan-500/10 text-cyan-200',
    dotClass: 'bg-cyan-400',
  }
}

export function statusMeta(status) {
  switch (status) {
    case 'review':
      return {
        label: 'Potential Congestion – Review This Zone',
        short: 'Review Zone',
        border: 'border-amber-400/50',
        badge: 'border-amber-400/50 bg-amber-500/15 text-amber-200',
        stroke: '#f59e0b',
        fill: 'rgba(245, 158, 11, 0.14)',
        dotColor: '#fbbf24',
        glow: 'shadow-glow-amber',
      }
    case 'watch':
      return {
        label: 'Rising Trend – Monitoring',
        short: 'Watch',
        border: 'border-sky-400/45',
        badge: 'border-sky-400/45 bg-sky-500/15 text-sky-200',
        stroke: '#38bdf8',
        fill: 'rgba(56, 189, 248, 0.13)',
        dotColor: '#38bdf8',
        glow: 'shadow-glow',
      }
    case 'easing':
      return {
        label: 'Easing',
        short: 'Easing',
        border: 'border-emerald-400/35',
        badge: 'border-emerald-400/35 bg-emerald-500/12 text-emerald-200',
        stroke: '#34d399',
        fill: 'rgba(52, 211, 153, 0.10)',
        dotColor: '#34d399',
        glow: '',
      }
    default:
      return {
        label: 'Stable',
        short: 'Stable',
        border: 'border-cyan-400/25',
        badge: 'border-cyan-400/30 bg-cyan-500/10 text-cyan-200',
        stroke: '#22d3ee',
        fill: 'rgba(34, 211, 238, 0.09)',
        dotColor: '#22d3ee',
        glow: '',
      }
  }
}

export function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)))
  return `${(bytes / 1024 ** idx).toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`
}
