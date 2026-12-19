import axios from 'axios'

// Clerk session token is attached to every request. The token getter is injected by <AuthBridge/>.
let getToken = async () => null
export const setTokenGetter = (fn) => { getToken = fn }

export const http = axios.create({ baseURL: '/api', timeout: 120_000 })

http.interceptors.request.use(async (config) => {
  const token = await getToken()
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

/** Turns an axios error into a readable message from our `{ error: { message } }` envelope. */
export const errorMessage = (err) =>
  err?.response?.data?.error?.details?.[0]?.message ||
  err?.response?.data?.error?.message ||
  (err?.code === 'ECONNABORTED' ? 'The request timed out' : err?.message) ||
  'Something went wrong'

export const api = {
  onboarding: () => http.get('/onboarding').then((r) => r.data),
  savePreferences: (body) => http.put('/preferences', body).then((r) => r.data),
  gmailAuthUrl: () => http.get('/gmail/auth-url').then((r) => r.data.url),
  gmailSync: () => http.post('/gmail/sync').then((r) => r.data),
  gmailRetry: () => http.post('/gmail/retry-failed').then((r) => r.data),
  gmailDisconnect: () => http.post('/gmail/disconnect').then((r) => r.data),
  emails: (params) => http.get('/emails', { params }).then((r) => r.data),
  tasks: () => http.get('/tasks').then((r) => r.data.items),
  updateTask: (id, status) => http.patch(`/tasks/${id}`, { status }).then((r) => r.data),
  summaries: () => http.get('/summaries').then((r) => r.data.items),
  createSummary: (body) => http.post('/summaries', body).then((r) => r.data),
  createAudio: (id) => http.post(`/summaries/${id}/audio`).then((r) => r.data),
  // Audio needs the auth header, so it is fetched as a blob and played from an object URL.
  audioBlob: (id) => http.get(`/summaries/${id}/audio`, { responseType: 'blob' }).then((r) => URL.createObjectURL(r.data)),
  telephony: () => http.get('/telephony/status').then((r) => r.data),
  calls: () => http.get('/calls').then((r) => r.data.items),
  call: (id) => http.get(`/calls/${id}`).then((r) => r.data),
  createCall: (reportId) => http.post('/calls', reportId ? { reportId } : {}).then((r) => r.data),
  endCall: (id) => http.post(`/calls/${id}/end`).then((r) => r.data),
  deleteSummary: (id) => http.delete(`/summaries/${id}`).then((r) => r.data),
}
