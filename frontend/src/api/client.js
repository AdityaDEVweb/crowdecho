const API_BASE = '/api'

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: options.body instanceof FormData ? undefined : { 'Content-Type': 'application/json' },
    ...options,
  })
  const contentType = res.headers.get('content-type') || ''
  if (!res.ok) {
    let errMsg = `HTTP ${res.status}`
    if (contentType.includes('application/json')) {
      const data = await res.json().catch(() => null)
      if (data?.error) errMsg = data.error
    }
    throw new Error(errMsg)
  }
  if (contentType.includes('application/json')) {
    return res.json()
  }
  return res.text()
}

export const api = {
  health: () => request('/health'),
  dashboard: () => request('/dashboard'),
  zones: () => request('/zones'),
  analytics: (zone = '', windowSize = '') => {
    const params = new URLSearchParams()
    if (zone) params.set('zone', zone)
    if (windowSize) params.set('window', String(windowSize))
    const q = params.toString()
    return request(`/analytics${q ? `?${q}` : ''}`)
  },
  session: () => request('/session'),
  simTick: (steps = 1) =>
    request('/simulation/tick', {
      method: 'POST',
      body: JSON.stringify({ steps }),
    }),
  simReset: (targetTick = 0) =>
    request('/simulation/reset', {
      method: 'POST',
      body: JSON.stringify({ target_tick: targetTick }),
    }),
  simScenario: (stage) =>
    request('/simulation/scenario', {
      method: 'POST',
      body: JSON.stringify({ stage }),
    }),
  uploadVideo: (file) => {
    const fd = new FormData()
    fd.append('video', file)
    return request('/upload', {
      method: 'POST',
      body: fd,
    })
  },
  processVideo: (payload) =>
    request('/process', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  listUploads: () => request('/uploads'),
  getReplay: (uploadId) => request(`/video/${uploadId}/replay`),
  deleteUpload: (uploadId) =>
    request(`/uploads/${uploadId}`, {
      method: 'DELETE',
    }),
  getSettings: () => request('/settings'),
  updateSettings: (updates) =>
    request('/settings', {
      method: 'PUT',
      body: JSON.stringify(updates),
    }),
  getReports: () => request('/reports'),
  csvReportUrl: () => `${API_BASE}/reports?format=csv`,
}
