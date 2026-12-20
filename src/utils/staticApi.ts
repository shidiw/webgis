// @ts-nocheck
/**
 * 静态数据适配器 —— GitHub Pages 无后端时，在浏览器本地复刻全部 /api 逻辑。
 * 数据来源与 server/travel-data.js、server/index.js 完全一致，
 * 保证静态站上的月份切换 / 年份筛选 / 最短路 / 空间分析 / 登录演示等行为与本地运行一致。
 */
import {
  visits, flights, flightYears, scenicSpots, originCities, servicePoi,
  roadNodes, roadEdges, aggregate, shortestPath, bestService,
} from './travel-data'

/* ---------- 与 server/index.js 完全一致的静态常量 ---------- */
const heritage = [
  { id: 'mogao', name: '莫高窟', category: '石窟', rating: 4.9, lng: 94.8042, lat: 40.0379 },
  { id: 'crescent', name: '鸣沙山月牙泉', category: '自然', rating: 4.8, lng: 94.6682, lat: 40.0836 },
  { id: 'yangguan', name: '阳关遗址', category: '古迹', rating: 4.5, lng: 94.1029, lat: 39.9958 },
  { id: 'yumen', name: '玉门关遗址', category: '古迹', rating: 4.6, lng: 93.8635, lat: 40.3587 },
  { id: 'museum', name: '敦煌博物馆', category: '人文', rating: 4.6, lng: 94.6602, lat: 40.1415 },
  { id: 'xiqianfo', name: '西千佛洞', category: '石窟', rating: 4.4, lng: 94.3712, lat: 40.0238 },
  { id: 'sanwei', name: '三危山', category: '自然', rating: 4.3, lng: 94.7234, lat: 40.0489 },
]

const metrics = {
  caves: {
    label: '现存洞窟 735', unit: '个', total: 735,
    breakdown: [
      { name: '北凉/北魏', value: 32 }, { name: '西魏/北周', value: 15 },
      { name: '隋代', value: 101 }, { name: '唐代', value: 228 },
      { name: '五代/宋', value: 130 }, { name: '西夏/元', value: 96 }, { name: '其他/待考', value: 133 },
    ],
    note: '按营建朝代划分，唐代 228 窟为历代之最。',
  },
  murals: {
    label: '壁画 4.5 万 m²', unit: 'm²', total: 45000,
    breakdown: [
      { name: '佛经故事画', value: 42 }, { name: '本生故事', value: 25 },
      { name: '供养人像', value: 18 }, { name: '装饰图案', value: 15 },
    ],
    note: '按题材构成占比（%），数据为教学示例。',
  },
  sculptures: {
    label: '彩塑 2415 身', unit: '身', total: 2415,
    breakdown: [
      { name: '佛', value: 38 }, { name: '菩萨', value: 27 },
      { name: '弟子/天王', value: 21 }, { name: '其他', value: 14 },
    ],
    note: '按造像类型占比（%）。',
  },
  heritage: {
    label: '1987 列入世遗', unit: '年', total: 1987,
    breakdown: [
      { name: '1987 列入名录', value: 1 }, { name: '保护条例颁布', value: 1 },
      { name: '数字敦煌上线', value: 1 }, { name: '预约参观制', value: 1 },
    ],
    note: '关键保护节点里程碑。',
  },
}

const zones = [
  { name: '莫高窟核心保护区', level: '世界文化遗产核心区', bbox: [94.78, 40.02, 94.83, 40.06] },
  { name: '鸣沙山月牙泉景区', level: '国家级风景名胜区', bbox: [94.63, 40.06, 94.71, 40.11] },
]
const routes = [
  { name: '丝路北道·玉门关', points: [[94.80,40.04],[94.66,40.14],[93.91,40.35],[93.86,40.36]] },
  { name: '丝路南道·阳关', points: [[94.80,40.04],[94.37,40.02],[94.10,40.00]] },
]
const surroundings = [
  { name: '莫高窟游客中心', type: '服务设施', lng: 94.7988, lat: 40.0401 },
  { name: '莫高窟数字展示中心', type: '文化设施', lng: 94.7920, lat: 40.0430 },
  { name: '敦煌研究院保护所', type: '科研机构', lng: 94.8080, lat: 40.0350 },
  { name: '三危山保护区界桩', type: '保护边界', lng: 94.8200, lat: 40.0480 },
  { name: '宕泉河水源涵养带', type: '生态敏感', lng: 94.7860, lat: 40.0300 },
  { name: '莫高窟停车场', type: '交通设施', lng: 94.7950, lat: 40.0280 },
  { name: '鸣沙山景区售票处', type: '服务设施', lng: 94.6710, lat: 40.0880 },
  { name: '月牙泉生态监测站', type: '科研机构', lng: 94.6650, lat: 40.0790 },
  { name: '鸣沙山游客服务区', type: '服务设施', lng: 94.6740, lat: 40.0780 },
  { name: '沙洲夜市', type: '商业配套', lng: 94.6647, lat: 40.1389 },
  { name: '敦煌博物馆', type: '文化设施', lng: 94.6602, lat: 40.1415 },
  { name: '党河风情线', type: '生态敏感', lng: 94.6535, lat: 40.1306 },
  { name: '阳关景区管理站', type: '服务设施', lng: 94.1040, lat: 39.9970 },
  { name: '玉门关烽燧遗址', type: '保护边界', lng: 93.8650, lat: 40.3590 },
  { name: '汉长城保护段', type: '保护边界', lng: 93.9120, lat: 40.3450 },
  { name: '西千佛洞保管所', type: '保护边界', lng: 94.3720, lat: 40.0240 },
]

/* ---------- 纯计算工具（与后端一致） ---------- */
function haversine(lng1, lat1, lng2, lat2) {
  const R = 6371000, rad = Math.PI / 180
  const dLat = (lat2 - lat1) * rad, dLng = (lng2 - lng1) * rad
  const a = Math.sin(dLat/2)**2 + Math.cos(lat1*rad)*Math.cos(lat2*rad)*Math.sin(dLng/2)**2
  return 2 * R * Math.asin(Math.sqrt(a))
}
function inBbox(lng, lat, b) { return lng >= b[0] && lng <= b[2] && lat >= b[1] && lat <= b[3] }
function pointSegDist(p, a, b) {
  const dx = b[0]-a[0], dy = b[1]-a[1]
  const t = Math.max(0, Math.min(1, ((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy||1)))
  const x = a[0]+t*dx, y = a[1]+t*dy
  return haversine(p[0], p[1], x, y)
}
function uid() {
  return (globalThis.crypto?.randomUUID?.() as string) || `${Date.now()}-${Math.random()}`
}

/* ---------- 本地会话 / 行为（浏览器存储，替代后端内存库） ---------- */
const LS_USER = 'dh_static_user'
const LS_ACTIONS = 'dh_static_actions'
function readLS(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key) || '') ?? fallback } catch { return fallback }
}
function writeLS(key, val) { try { localStorage.setItem(key, JSON.stringify(val)) } catch {} }
function publicUser(u) {
  if (!u) return null
  const { password_hash, ...rest } = u
  return rest
}
function tokenFor(user) {
  const payload = btoa(unescape(encodeURIComponent(JSON.stringify({ id: user.id, phone: user.phone, exp: Date.now() + 86400000 }))))
  return `${payload}.static`
}
function currentUser() { return readLS(LS_USER, null) }

/* ---------- 所有接口的本地实现 ---------- */
const codeStore = new Map()

function route(path, method, body, url): any {
  // api.ts 传入的是带 '/api' 前缀的完整路径，这里统一剥掉前缀再匹配
  const p = path.split('?')[0].replace(/^\/api/, '') || '/'

  if (p === '/health' && method === 'GET') return { ok: true, db: 'static' }
  if (p === '/auth/me' && method === 'GET') return { user: publicUser(currentUser()) }
  if (p === '/auth/logout' && method === 'POST') { localStorage.removeItem(LS_USER); return { ok: true } }
  if (p === '/auth/send-code' && method === 'POST') {
    if (!/^1\d{10}$/.test(body.phone || '')) return { error: '请输入 11 位手机号' }
    const code = String(Math.floor(100000 + Math.random() * 900000))
    codeStore.set(body.phone, code)
    return { ok: true, code, demo: true, message: '演示环境验证码已回显' }
  }
  if (p === '/auth/login' && method === 'POST') {
    if (!/^1\d{10}$/.test(body.phone || '')) return { error: '手机号格式不正确' }
    let user = currentUser()
    if (body.method === 'password') {
      if (!user || user.phone !== body.phone) return { error: '该手机号尚未注册，请先短信登录' }
      if (user.password_hash !== hashPwd(body.password || '')) return { error: '密码错误' }
    } else {
      if (!user || user.phone !== body.phone) {
        user = {
          id: uid(), phone: body.phone, nickname: body.nickname || `访客${body.phone.slice(-4)}`,
          password_hash: body.password ? hashPwd(body.password) : null,
          loginMethod: 'sms', avatarSeed: Math.floor(Math.random()*360),
          loginCount: 0, createdAt: Date.now(), lastLoginAt: Date.now(),
        }
      }
    }
    user.lastLoginAt = Date.now()
    user.loginCount = (user.loginCount || 0) + 1
    writeLS(LS_USER, user)
    return { ok: true, token: tokenFor(user), user: publicUser(user) }
  }
  if (p === '/track' && method === 'POST') {
    const actions = readLS(LS_ACTIONS, [])
    actions.push({ action: body.action, target: body.target, time: Date.now() })
    writeLS(LS_ACTIONS, actions.slice(-200))
    return { ok: true }
  }
  if (p === '/stats' && method === 'GET') {
    const actions = readLS(LS_ACTIONS, [])
    const byAction = {}, targets = {}
    actions.forEach((a) => {
      byAction[a.action] = (byAction[a.action] || 0) + 1
      if (a.target) targets[a.target] = (targets[a.target] || 0) + 1
    })
    const topTargets = Object.entries(targets).sort((a,b)=>b[1]-a[1]).slice(0,8).map(([name,cnt])=>({name,cnt}))
    return {
      db: 'static', totalActions: actions.length,
      visitors: currentUser() ? 1 : 0,
      actions: Object.entries(byAction).map(([name,cnt])=>({name,cnt})).sort((a,b)=>b.cnt-a.cnt),
      topTargets, recent: actions.slice(-5).reverse().map((a)=>({ action:a.action, target:a.target, time:a.time })),
    }
  }

  if (p.startsWith('/metrics/') && method === 'GET') {
    const m = metrics[p.split('/')[2]]
    return m ? { ...m, db: 'static' } : { error: '未知指标' }
  }
  if (p === '/heritage' && method === 'GET') return { db: 'static', data: heritage }

  if (p === '/analysis/buffer' && method === 'POST') {
    const site = heritage.find((s) => s.id === body.id)
    if (!site) return { error: '点位不存在' }
    const radius = body.radius ?? 3000
    const ring = []
    for (let i = 0; i <= 64; i++) {
      const a = (i / 64) * Math.PI * 2
      const dx = (radius / 111320) * Math.cos(a) / Math.cos(site.lat * Math.PI / 180)
      const dy = (radius / 110540) * Math.sin(a)
      ring.push([+(site.lng + dx).toFixed(6), +(site.lat + dy).toFixed(6)])
    }
    const covered = surroundings
      .map((s) => ({ ...s, distance_m: Math.round(haversine(site.lng, site.lat, s.lng, s.lat)) }))
      .filter((s) => s.distance_m <= Number(radius))
      .sort((a, b) => a.distance_m - b.distance_m)
    const byType = {}
    covered.forEach((s) => { byType[s.type] = (byType[s.type] || 0) + 1 })
    return {
      db: 'static', type: 'buffer', site: site.name, radius, covered,
      coveredCount: covered.length, byType,
      geojson: { type: 'Feature', geometry: { type: 'Polygon', coordinates: [ring] }, properties: { site: site.name, radius } },
    }
  }
  if (p === '/analysis/within' && method === 'POST') {
    const ln = Number(body.lng), lt = Number(body.lat), radius = body.radius ?? 10000
    const sites = heritage.map((s) => ({ name: s.name, type: '遗产点', lng: s.lng, lat: s.lat, distance_m: Math.round(haversine(ln, lt, s.lng, s.lat)) }))
    const nearby = surroundings.map((s) => ({ ...s, distance_m: Math.round(haversine(ln, lt, s.lng, s.lat)) }))
    const hit = [...sites, ...nearby].filter((s) => s.distance_m <= Number(radius)).sort((a,b)=>a.distance_m-b.distance_m)
    return { db: 'static', type: 'within', radius, count: hit.length, data: hit }
  }
  if (p === '/analysis/overlay' && method === 'POST') {
    const site = heritage.find((s) => s.id === body.id)
    if (!site) return { error: '点位不存在' }
    const radius = body.radius ?? 3000
    const results = zones.map((z) => {
      const zArea = (z.bbox[2]-z.bbox[0]) * (z.bbox[3]-z.bbox[1]) * 111320 * 110540 / 1e6
      let inside = 0, total = 0
      for (let i = 0; i <= 40; i++) for (let j = 0; j <= 40; j++) {
        const lng = z.bbox[0] + (z.bbox[2]-z.bbox[0]) * i/40
        const lat = z.bbox[1] + (z.bbox[3]-z.bbox[1]) * j/40
        total++
        if (haversine(site.lng, site.lat, lng, lat) <= Number(radius) && inBbox(lng, lat, z.bbox)) inside++
      }
      const overlapKm2 = +(zArea * inside / total).toFixed(2)
      const coveragePct = +(100 * inside / total).toFixed(1)
      return { zone: z.name, level: z.level, overlapKm2, coveragePct, intersects: inside > 0 }
    }).filter((r) => r.intersects)
    return { db: 'static', type: 'overlay', radius, site: site.name, results }
  }
  if (p === '/analysis/topology' && method === 'POST') {
    const site = heritage.find((s) => s.id === body.id)
    if (!site) return { error: '点位不存在' }
    const rel = zones.map((z) => ({
      feature: z.name, type: '保护区',
      relation: inBbox(site.lng, site.lat, z.bbox) ? '包含于 within' : '相离 disjoint',
    }))
    routes.forEach((r) => {
      let min = Infinity
      for (let i = 0; i < r.points.length - 1; i++) min = Math.min(min, pointSegDist([site.lng, site.lat], r.points[i], r.points[i+1]))
      rel.push({
        feature: r.name, type: '古道',
        relation: min < 800 ? '相交 intersects' : min < 3000 ? `邻近 ${Math.round(min)}m` : '相离 disjoint',
      })
    })
    return { db: 'static', type: 'topology', site: site.name, relations: rel }
  }

  /* 智慧旅游 */
  if (p === '/travel/visits' && method === 'GET') {
    const month = url.searchParams.get('month') || 'all'
    const hour = url.searchParams.get('hour') || 'all'
    return { db: 'static', month, hour, ...aggregate({ month, hour }) }
  }
  if (p === '/travel/meta' && method === 'GET') {
    return {
      db: 'static', visits: visits.length, flights: flights.length,
      scenicSpots: scenicSpots.length, originCities: originCities.length,
      servicePoi: servicePoi.length, roadNodes: roadNodes.length, roadEdges: roadEdges.length,
      years: flightYears, totalPassengers: flights.reduce((a, f) => a + f.passengers, 0),
    }
  }
  if (p === '/travel/flights' && method === 'GET') {
    const top = Number(url.searchParams.get('top') || 60)
    const year = url.searchParams.get('year') || 'all'
    const sort = url.searchParams.get('sort') || 'passengers'
    let rows = year === 'all' ? flights : flights.filter((f) => f.year === Number(year))
    if (sort === 'passengers') rows = [...rows].sort((a, b) => b.passengers - a.passengers)
    return {
      db: 'static', total: rows.length,
      maxPassengers: rows.reduce((m, f) => Math.max(m, f.passengers), 1),
      totalPassengers: rows.reduce((a, f) => a + f.passengers, 0),
      data: rows.slice(0, top),
    }
  }
  if (p === '/travel/flight-trend' && method === 'GET') {
    const trend = flightYears.map((year) => {
      const rows = flights.filter((f) => f.year === year)
      return {
        year, routes: rows.length, passengers: rows.reduce((a, f) => a + f.passengers, 0),
        topRoute: rows.length ? [...rows].sort((a, b) => b.passengers - a.passengers)[0] : null,
      }
    })
    return { db: 'static', trend }
  }
  if (p === '/travel/roads' && method === 'GET') return { db: 'static', nodes: roadNodes, edges: roadEdges }
  if (p === '/travel/shortest' && method === 'GET') {
    const from = url.searchParams.get('from') || 'n0'
    const to = url.searchParams.get('to') || 'n5'
    const r = shortestPath(from, to)
    return r ? { db: 'static', from, to, ...r } : { error: '节点不存在' }
  }
  if (p === '/travel/service' && method === 'GET') {
    const type = url.searchParams.get('type') || '住宿'
    const spot = url.searchParams.get('spot') || 'mogao'
    return { db: 'static', type, spot, data: bestService(type, spot) }
  }
  if (p === '/travel/pois' && method === 'GET') return { db: 'static', scenicSpots, servicePoi }

  /* 导航：静态站无天地图代理，明确不可用，前端自动降级到 Dijkstra 示意路线 */
  if (p === '/nav/status' && method === 'GET') return { available: false, provider: '天地图', db: 'static' }
  if (p === '/nav/drive' && method === 'GET') return { available: false, ok: false, reason: '静态站点无后端代理，已降级为路网示意路线' }
  if (p === '/nav/transit' && method === 'GET') return { available: false, ok: false, reason: '静态站点无后端代理' }

  return { error: 'Not Found', path: p }
}

/** 与 api.ts request() 同签名，供 fetch 失败时回退 */
export async function localRequest(path: string, options: RequestInit = {}): Promise<any> {
  const method = options.method || 'GET'
  let body: any = {}
  if (options.body) { try { body = JSON.parse(String(options.body)) } catch {} }
  const url = new URL(path, location.origin)
  await Promise.resolve() // 保持异步语义，与真实 fetch 行为一致
  return route(path, method, body, url)
}

function hashPwd(pwd) {
  // 静态站用轻量散列演示，仅区分密码是否正确，不用于真实鉴权
  let h = 0
  for (let i = 0; i < pwd.length; i++) h = ((h << 5) - h + pwd.charCodeAt(i)) | 0
  return `static-${h}`
}

export const IS_STATIC = true
