/**
 * 前端 → 后端 API 封装
 * 所有请求经 Vite 代理 /api → localhost:3001
 * 后端未启动时自动降级，保证页面不白屏。
 */

const BASE = '/api'
const TOKEN_KEY = 'dunhuang_token'

// GitHub Pages 静态站：无 /api 后端，fetch 会拿到 404 HTML 或网络错误。
// 这种"连不上后端"的情况自动回退到浏览器本地适配器，保证演示完整可用。
let staticFallback: ((path: string, options: RequestInit) => Promise<unknown>) | null = null
async function getFallback() {
  if (!staticFallback) {
    const mod = await import('./staticApi')
    staticFallback = mod.localRequest
  }
  return staticFallback!
}

export interface ApiUser {
  id: string
  phone: string
  nickname: string
  loginMethod: string
  avatarSeed: number
  loginCount: number
  createdAt: number
  lastLoginAt: number
}

export function getToken() { return localStorage.getItem(TOKEN_KEY) || '' }
export function setToken(t: string) { localStorage.setItem(TOKEN_KEY, t) }
export function clearToken() { localStorage.removeItem(TOKEN_KEY) }

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken()
  let res: Response
  try {
    res = await fetch(`${BASE}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(options.headers || {}),
      },
    })
  } catch {
    // 网络层失败（静态站 / 后端未启动）→ 本地适配器
    return (await getFallback())(`${BASE}${path}`, options) as Promise<T>
  }
  // 静态站上 GitHub Pages 对 /api/* 返回 404 的 HTML 页面，不是 JSON
  const ct = res.headers.get('content-type') || ''
  if (!res.ok || !ct.includes('application/json')) {
    if (!ct.includes('application/json')) {
      return (await getFallback())(`${BASE}${path}`, options) as Promise<T>
    }
    const err = await res.json().catch(() => ({ error: '请求失败' }))
    throw new Error(err.error || `HTTP ${res.status}`)
  }
  return res.json()
}

export const api = {
  health: () => request<{ ok: boolean; db: string }>('/health'),

  sendCode: (phone: string) => request<{ ok: boolean; code: string; demo: boolean }>('/auth/send-code', {
    method: 'POST', body: JSON.stringify({ phone }),
  }),

  login: (payload: { phone: string; code?: string; nickname?: string; password?: string; method?: string }) =>
    request<{ ok: boolean; token: string; user: ApiUser }>('/auth/login', {
      method: 'POST', body: JSON.stringify(payload),
    }).then((r) => { setToken(r.token); return r }),

  logout: () => request<{ ok: boolean }>('/auth/logout', { method: 'POST' }).finally(() => clearToken()),

  me: () => request<{ user: ApiUser | null }>('/auth/me'),

  track: (action: string, target = '', detail: Record<string, unknown> = {}) =>
    request<{ ok: boolean }>('/track', {
      method: 'POST', body: JSON.stringify({ action, target, detail, sessionId: sessionId() }),
    }).catch(() => ({ ok: false })),

  stats: () => request<{
    db: string; totalActions: number; visitors: number
    actions: { name: string; cnt: number }[]
    topTargets: { name: string; cnt: number }[]
    recent: { action: string; target: string; time: number }[]
  }>('/stats'),

  metric: (key: string) => request<{
    label: string; unit: string; total: number; note: string
    breakdown: { name: string; value: number }[]
  }>(`/metrics/${key}`),

  heritage: () => request<{ data: unknown[] }>('/heritage'),

  buffer: (id: string, radius: number) => request<{
    geojson: unknown; site: string; radius: number
    covered: { name: string; type: string; lng: number; lat: number; distance_m: number }[]
    coveredCount: number; byType: Record<string, number>
  }>('/analysis/buffer', {
    method: 'POST', body: JSON.stringify({ id, radius }),
  }),

  within: (lng: number, lat: number, radius: number) => request<{
    count: number; data: { name: string; type: string; lng: number; lat: number; distance_m: number }[]
  }>('/analysis/within', {
    method: 'POST', body: JSON.stringify({ lng, lat, radius }),
  }),

  overlay: (id: string, radius: number) => request<{ results: unknown[] }>('/analysis/overlay', {
    method: 'POST', body: JSON.stringify({ id, radius }),
  }),

  topology: (id: string) => request<{ site: string; relations: { feature: string; type: string; relation: string }[] }>('/analysis/topology', {
    method: 'POST', body: JSON.stringify({ id }),
  }),

  // ===== 智慧旅游场景数据 =====
  travelMeta: () => request<{
    db: string; visits: number; flights: number; scenicSpots: number
    originCities: number; servicePoi: number; roadNodes: number; roadEdges: number
    years: number[]; totalPassengers: number
  }>('/travel/meta'),
  travelVisits: (month = 'all', hour = 'all') => request<{
    db: string; total: number; year: number; datasetTotal: number
    cross: Record<string, Record<string, number>>; spotRankAll: string[]
    points: (number | string)[][]
    spots: { name: string; cnt: number; lng: number; lat: number }[]
    bySpot: { name: string; cnt: number }[]
    byHour: { hour: number; cnt: number }[]
    byMonth: { month: number; cnt: number }[]
  }>(`/travel/visits?month=${encodeURIComponent(month)}&hour=${hour}`),
  travelFlights: (top = 60, year = 'all') => request<{
    db: string; total: number; maxPassengers: number; totalPassengers: number
    data: { id: number; from: string; fromLng: number; fromLat: number; to: string; toId: string; toLng: number; toLat: number; distKm: number; durationMin: number; year: number; passengers: number }[]
  }>(`/travel/flights?top=${top}&year=${year}`),
  travelFlightTrend: () => request<{
    db: string; trend: { year: number; routes: number; passengers: number; topRoute: { from: string; to: string; passengers: number } | null }[]
  }>('/travel/flight-trend'),
  travelRoads: () => request<{ db: string; nodes: { id: string; name: string; lng: number; lat: number }[]; edges: (string | number)[][] }>('/travel/roads'),
  travelShortest: (from = 'n0', to = 'n13') => request<{
    db: string; distanceKm: number; path: { name: string; lng: number; lat: number }[]
  }>(`/travel/shortest?from=${from}&to=${to}`),
  travelService: (type = '住宿', spot = 'mogao') => request<{
    db: string; data: { name: string; type: string; rating: number; price: number; lng: number; lat: number; distKm: number; score: number }[]
  }>(`/travel/service?type=${encodeURIComponent(type)}&spot=${spot}`),
  travelPois: () => request<{ db: string; scenicSpots: unknown[]; servicePoi: unknown[] }>('/travel/pois'),

  // ===== 真实导航（天地图代理，无 Key 时 available:false） =====
  navStatus: () => request<{ available: boolean; provider: string; db: string }>('/nav/status'),
  navDrive: (from: string, to: string, style = '0') => request<{
    available: boolean; ok: boolean; reason?: string
    mode?: 'drive'; distanceKm?: number; durationSec?: number
    coords?: [number, number][]; roadNames?: string[]
    steps?: { strguide: string; streetNames: string; lastStreetName: string; signage: string; tollStatus: string; streetDistance: string }[]
    detail?: { strguide: string; streetName: string; nextStreetName: string; signage: string; tollStatus: string }[]
  }>(`/nav/drive?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&style=${style}`),
  navTransit: (from: string, to: string) => request<{
    available: boolean; ok: boolean; reason?: string
    mode?: 'transit'; hasSubway?: number
    plans?: { lineType: number; label: string; lines: { lineName: string; segments: { type: number; typeLabel: string; lineName: string; start: string; end: string; cost: string }[] }[] }[]
  }>(`/nav/transit?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`),
}

function sessionId() {
  let id = sessionStorage.getItem('dh_sid')
  if (!id) { id = crypto.randomUUID(); sessionStorage.setItem('dh_sid', id) }
  return id
}
