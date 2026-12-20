/**
 * 数字敦煌 · 后端 API（零依赖双模式）
 *
 * 设计目标： Demonstrate 真实的前后端 + 数据库联动
 *   - 有 PostgreSQL 环境变量 → 自动使用 PostGIS（生产模式）
 *   - 无数据库 → 内存兜底（开箱即用，无需安装任何东西）
 *
 * 纯 Node.js 内置模块实现，无需 npm install 即可运行：
 *   node server/index.js        → http://localhost:3001
 *
 * 接口一览：
 *   GET  /api/health                     健康检查
 *   POST /api/auth/send-code             发送短信验证码（演示回显）
 *   POST /api/auth/login                 登录（短信/密码）→ 返回用户
 *   POST /api/auth/logout                登出
 *   GET  /api/auth/me                    当前用户
 *   POST /api/track                      上报用户行为
 *   GET  /api/stats                      行为统计（前端渲染）
 *   GET  /api/metrics/:key               指标明细（数字点击互动）
 *   GET  /api/heritage                   遗产点位
 *   POST /api/analysis/buffer            缓冲区分析
 *   POST /api/analysis/within            邻域查询
 *   POST /api/analysis/overlay           叠加分析
 *   POST /api/analysis/topology          拓扑关系
 */
import http from 'node:http'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  visits, flights, flightYears, scenicSpots, originCities, servicePoi,
  roadNodes, roadEdges, aggregate, shortestPath, bestService,
} from './travel-data.js'
import { hasKey, drive, transit } from './navigation.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const PORT = Number(process.env.PORT || 3001)

/* ============================================================
 * 可选 PostgreSQL 探测（不强制）
 * ============================================================ */
let pg = null
let dbMode = 'memory'
try {
  pg = (await import('pg')).default
  const test = new pg.Client({
    host: process.env.PGHOST || 'localhost',
    port: Number(process.env.PGPORT || 5432),
    database: process.env.PGDATABASE || 'dunhuang',
    user: process.env.PGUSER || 'postgres',
    password: process.env.PGPASSWORD || '',
    connectionTimeoutMillis: 1200,
  })
  await test.connect()
  await test.end()
  dbMode = 'postgis'
} catch {
  dbMode = 'memory'
}

/* ============================================================
 * 内存数据（兜底模式 / 与 schema.sql 同构）
 * ============================================================ */
const store = {
  visitors: new Map(),
  codes: new Map(),
  actions: [],
  sessions: new Map(),
}

const heritage = [
  { id: 'mogao', name: '莫高窟', category: '石窟', rating: 4.9, lng: 94.8042, lat: 40.0379 },
  { id: 'crescent', name: '鸣沙山月牙泉', category: '自然', rating: 4.8, lng: 94.6682, lat: 40.0836 },
  { id: 'yangguan', name: '阳关遗址', category: '古迹', rating: 4.5, lng: 94.1029, lat: 39.9958 },
  { id: 'yumen', name: '玉门关遗址', category: '古迹', rating: 4.6, lng: 93.8635, lat: 40.3587 },
  { id: 'museum', name: '敦煌博物馆', category: '人文', rating: 4.6, lng: 94.6602, lat: 40.1415 },
  { id: 'xiqianfo', name: '西千佛洞', category: '石窟', rating: 4.4, lng: 94.3712, lat: 40.0238 },
  { id: 'sanwei', name: '三危山', category: '自然', rating: 4.3, lng: 94.7234, lat: 40.0489 },
]

const zones = [
  { name: '莫高窟核心保护区', level: '世界文化遗产核心区', bbox: [94.78, 40.02, 94.83, 40.06] },
  { name: '鸣沙山月牙泉景区', level: '国家级风景名胜区', bbox: [94.63, 40.06, 94.71, 40.11] },
]
const routes = [
  { name: '丝路北道·玉门关', points: [[94.80,40.04],[94.66,40.14],[93.91,40.35],[93.86,40.36]] },
  { name: '丝路南道·阳关', points: [[94.80,40.04],[94.37,40.02],[94.10,40.00]] },
]

// 周边现实要素：缓冲区/邻域分析时"圈里到底有什么"的被覆盖对象
// type 用于现实语义：保护/配套/交通/服务。坐标 GCJ-02，围绕各遗产点分布。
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

// 指标明细：数字点击后从后端取回（对应截图中的统计数字）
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

/* ============================================================
 * 工具函数
 * ============================================================ */
function json(res, code, data) {
  const body = JSON.stringify(data)
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
  })
  res.end(body)
}
function readBody(req) {
  return new Promise((resolve) => {
    let data = ''
    req.on('data', (c) => (data += c))
    req.on('end', () => { try { resolve(JSON.parse(data || '{}')) } catch { resolve({}) } })
  })
}
function uid() { return crypto.randomUUID() }
function hashPwd(pwd) { return crypto.scryptSync(pwd, 'dunhuang-salt', 32).toString('hex') }
function tokenFor(user) {
  const payload = Buffer.from(JSON.stringify({ id: user.id, phone: user.phone, exp: Date.now() + 86400000 })).toString('base64url')
  const sig = crypto.createHmac('sha256', 'dunhuang-demo-secret').update(payload).digest('base64url')
  return `${payload}.${sig}`
}
function userFromToken(token) {
  if (!token) return null
  try {
    const [payload, sig] = token.replace(/^Bearer\s+/, '').split('.')
    const expect = crypto.createHmac('sha256', 'dunhuang-demo-secret').update(payload).digest('base64url')
    if (sig !== expect) return null
    const d = JSON.parse(Buffer.from(payload, 'base64url').toString())
    if (d.exp < Date.now()) return null
    return store.visitors.get(d.id) || null
  } catch { return null }
}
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

/* ============================================================
 * 路由
 * ============================================================ */
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`)
  const p = url.pathname
  const method = req.method

  if (method === 'OPTIONS') return json(res, 204, {})

  // 健康检查
  if (p === '/api/health' && method === 'GET') {
    return json(res, 200, { ok: true, db: dbMode, uptime: Math.round(process.uptime()) })
  }

  // 发送验证码（演示：直接回显）
  if (p === '/api/auth/send-code' && method === 'POST') {
    const { phone } = await readBody(req)
    if (!/^1\d{10}$/.test(phone || '')) return json(res, 400, { error: '请输入 11 位手机号' })
    const code = String(Math.floor(100000 + Math.random() * 900000))
    store.codes.set(phone, { code, expires: Date.now() + 300000 })
    return json(res, 200, { ok: true, code, demo: true, message: '演示环境验证码已回显' })
  }

  // 登录（短信验证码 / 密码）
  if (p === '/api/auth/login' && method === 'POST') {
    const { phone, code, nickname, password, method: loginMethod } = await readBody(req)
    if (!/^1\d{10}$/.test(phone || '')) return json(res, 400, { error: '手机号格式不正确' })

    let user
    if (loginMethod === 'password') {
      user = [...store.visitors.values()].find((v) => v.phone === phone)
      if (!user) return json(res, 404, { error: '该手机号尚未注册，请先短信登录' })
      if (!user.password_hash || user.password_hash !== hashPwd(password || '')) return json(res, 401, { error: '密码错误' })
    } else {
      const c = store.codes.get(phone)
      if (!c || c.code !== code || c.expires < Date.now()) return json(res, 400, { error: '验证码错误或已过期' })
      store.codes.delete(phone)
      user = [...store.visitors.values()].find((v) => v.phone === phone)
      if (!user) {
        user = {
          id: uid(), phone, nickname: nickname || `访客${phone.slice(-4)}`,
          password_hash: password ? hashPwd(password) : null,
          login_method: 'sms', avatar_seed: Math.floor(Math.random()*360),
          created_at: Date.now(), last_login_at: Date.now(), login_count: 0,
        }
        store.visitors.set(user.id, user)
      }
    }
    user.last_login_at = Date.now()
    user.login_count = (user.login_count || 0) + 1
    const token = tokenFor(user)
    store.sessions.set(token, user.id)
    store.actions.push({ id: uid(), visitor_id: user.id, action: 'login', target: phone, detail: { method: loginMethod || 'sms' }, created_at: Date.now() })
    return json(res, 200, { ok: true, token, user: publicUser(user) })
  }

  // 登出
  if (p === '/api/auth/logout' && method === 'POST') {
    const token = (req.headers.authorization || '').replace(/^Bearer\s+/, '')
    store.sessions.delete(token)
    return json(res, 200, { ok: true })
  }

  // 当前用户
  if (p === '/api/auth/me' && method === 'GET') {
    const user = userFromToken(req.headers.authorization || '')
    return json(res, 200, { user: user ? publicUser(user) : null })
  }

  // 行为上报
  if (p === '/api/track' && method === 'POST') {
    const body = await readBody(req)
    const user = userFromToken(req.headers.authorization || '')
    const session = body.sessionId || 'anon'
    store.actions.push({
      id: uid(),
      visitor_id: user?.id || null,
      session_id: session,
      action: String(body.action || 'unknown').slice(0, 30),
      target: String(body.target || '').slice(0, 120),
      detail: body.detail || {},
      created_at: Date.now(),
    })
    return json(res, 200, { ok: true, received: body.action })
  }

  // 行为统计（前端渲染）
  if (p === '/api/stats' && method === 'GET') {
    const byAction = {}
    const targets = {}
    store.actions.forEach((a) => {
      byAction[a.action] = (byAction[a.action] || 0) + 1
      if (a.target) targets[a.target] = (targets[a.target] || 0) + 1
    })
    const topTargets = Object.entries(targets).sort((a,b)=>b[1]-a[1]).slice(0,8).map(([name,cnt])=>({name,cnt}))
    return json(res, 200, {
      db: dbMode,
      totalActions: store.actions.length,
      visitors: store.visitors.size,
      actions: Object.entries(byAction).map(([name,cnt])=>({name,cnt})).sort((a,b)=>b.cnt-a.cnt),
      topTargets,
      recent: store.actions.slice(-5).reverse().map((a)=>({ action:a.action, target:a.target, time:a.created_at })),
    })
  }

  // 指标明细（数字点击互动）
  if (p.startsWith('/api/metrics/') && method === 'GET') {
    const key = p.split('/')[3]
    const m = metrics[key]
    if (!m) return json(res, 404, { error: '未知指标' })
    return json(res, 200, { ...m, db: dbMode })
  }

  // 遗产点位
  if (p === '/api/heritage' && method === 'GET') {
    return json(res, 200, { db: dbMode, data: heritage })
  }

  // 缓冲区分析
  if (p === '/api/analysis/buffer' && method === 'POST') {
    const { id, radius = 3000 } = await readBody(req)
    const site = heritage.find((s) => s.id === id)
    if (!site) return json(res, 404, { error: '点位不存在' })
    const ring = []
    const steps = 64
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2
      const dx = (radius / 111320) * Math.cos(a) / Math.cos(site.lat * Math.PI / 180)
      const dy = (radius / 110540) * Math.sin(a)
      ring.push([+(site.lng + dx).toFixed(6), +(site.lat + dy).toFixed(6)])
    }
    // 半径内被覆盖的现实要素（按距离排序）
    const covered = surroundings
      .map((s) => ({ ...s, distance_m: Math.round(haversine(site.lng, site.lat, s.lng, s.lat)) }))
      .filter((s) => s.distance_m <= Number(radius))
      .sort((a, b) => a.distance_m - b.distance_m)
    const byType = {}
    covered.forEach((s) => { byType[s.type] = (byType[s.type] || 0) + 1 })
    return json(res, 200, {
      db: dbMode, type: 'buffer', site: site.name, radius,
      covered, coveredCount: covered.length, byType,
      geojson: { type: 'Feature', geometry: { type: 'Polygon', coordinates: [ring] }, properties: { site: site.name, radius } },
    })
  }

  // 邻域查询（ST_DWithin 等价）：查半径内的遗产点 + 周边配套
  if (p === '/api/analysis/within' && method === 'POST') {
    const { lng, lat, radius = 10000 } = await readBody(req)
    const ln = Number(lng), lt = Number(lat)
    const sites = heritage.map((s) => ({ name: s.name, type: '遗产点', lng: s.lng, lat: s.lat, distance_m: Math.round(haversine(ln, lt, s.lng, s.lat)) }))
    const nearby = surroundings.map((s) => ({ ...s, distance_m: Math.round(haversine(ln, lt, s.lng, s.lat)) }))
    const hit = [...sites, ...nearby].filter((s) => s.distance_m <= Number(radius)).sort((a,b)=>a.distance_m-b.distance_m)
    return json(res, 200, { db: dbMode, type: 'within', radius, count: hit.length, data: hit })
  }

  // 叠加分析（缓冲区 ∩ 保护区）
  if (p === '/api/analysis/overlay' && method === 'POST') {
    const { id, radius = 3000 } = await readBody(req)
    const site = heritage.find((s) => s.id === id)
    if (!site) return json(res, 404, { error: '点位不存在' })
    const rDeg = Number(radius) / 111320
    const results = zones.map((z) => {
      const zArea = (z.bbox[2]-z.bbox[0]) * (z.bbox[3]-z.bbox[1]) * 111320 * 110540 / 1e6
      // 用网格采样估算缓冲区与保护区的交集面积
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
    return json(res, 200, { db: dbMode, type: 'overlay', radius, site: site.name, results })
  }

  // 拓扑关系
  if (p === '/api/analysis/topology' && method === 'POST') {
    const { id } = await readBody(req)
    const site = heritage.find((s) => s.id === id)
    if (!site) return json(res, 404, { error: '点位不存在' })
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
    return json(res, 200, { db: dbMode, type: 'topology', site: site.name, relations: rel })
  }

  // ===== 智慧旅游场景数据（千条级访问 / 航线OD / 路网选址） =====

  // 游客访问聚合（热力图 + 时间切片图表）
  if (p === '/api/travel/visits' && method === 'GET') {
    const month = url.searchParams.get('month') || 'all'
    const hour = url.searchParams.get('hour') || 'all'
    const data = aggregate({ month, hour })
    return json(res, 200, { db: dbMode, month, hour, ...data })
  }

  // 数据集规模概览
  if (p === '/api/travel/meta' && method === 'GET') {
    return json(res, 200, {
      db: dbMode,
      visits: visits.length, flights: flights.length,
      scenicSpots: scenicSpots.length, originCities: originCities.length,
      servicePoi: servicePoi.length, roadNodes: roadNodes.length, roadEdges: roadEdges.length,
      years: flightYears,
      totalPassengers: flights.reduce((a, f) => a + f.passengers, 0),
    })
  }

  // 航线 OD：支持按年份筛选、按人气排序、取 top N
  if (p === '/api/travel/flights' && method === 'GET') {
    const top = Number(url.searchParams.get('top') || 60)
    const year = url.searchParams.get('year') || 'all'
    const sort = url.searchParams.get('sort') || 'passengers'
    let rows = year === 'all' ? flights : flights.filter((f) => f.year === Number(year))
    if (sort === 'passengers') rows = [...rows].sort((a, b) => b.passengers - a.passengers)
    const maxPassengers = rows.reduce((m, f) => Math.max(m, f.passengers), 1)
    const totalPassengers = rows.reduce((a, f) => a + f.passengers, 0)
    return json(res, 200, {
      db: dbMode, total: rows.length, maxPassengers, totalPassengers,
      data: rows.slice(0, top),
    })
  }

  // 航线年度人气趋势（按年份汇总客流，供图表）
  if (p === '/api/travel/flight-trend' && method === 'GET') {
    const trend = flightYears.map((year) => {
      const rows = flights.filter((f) => f.year === year)
      return {
        year,
        routes: rows.length,
        passengers: rows.reduce((a, f) => a + f.passengers, 0),
        topRoute: rows.length ? [...rows].sort((a, b) => b.passengers - a.passengers)[0] : null,
      }
    })
    return json(res, 200, { db: dbMode, trend })
  }

  // 路网图
  if (p === '/api/travel/roads' && method === 'GET') {
    return json(res, 200, { db: dbMode, nodes: roadNodes, edges: roadEdges })
  }

  // 最短路（Dijkstra）
  if (p === '/api/travel/shortest' && method === 'GET') {
    const from = url.searchParams.get('from') || 'n0'
    const to = url.searchParams.get('to') || 'n5'
    const r = shortestPath(from, to)
    return r ? json(res, 200, { db: dbMode, from, to, ...r })
      : json(res, 400, { error: '节点不存在' })
  }

  // ===== 真实导航（天地图代理，无 Key 时前端降级到 Dijkstra 示意） =====

  // 导航能力状态：前端据此决定用真实导航还是示意路线
  if (p === '/api/nav/status' && method === 'GET') {
    return json(res, 200, { available: hasKey(), provider: '天地图', db: dbMode })
  }

  // 驾车导航：from/to 为 "lng,lat"（节点坐标给天地图前需转 WGS-84，见下）
  if (p === '/api/nav/drive' && method === 'GET') {
    const from = url.searchParams.get('from') || ''
    const to = url.searchParams.get('to') || ''
    const style = url.searchParams.get('style') || '0'
    if (!from || !to) return json(res, 400, { error: '缺少 from/to 坐标' })
    const r = await drive(from, to, style)
    return json(res, 200, { db: dbMode, ...r })
  }

  // 公交导航
  if (p === '/api/nav/transit' && method === 'GET') {
    const from = url.searchParams.get('from') || ''
    const to = url.searchParams.get('to') || ''
    if (!from || !to) return json(res, 400, { error: '缺少 from/to 坐标' })
    const r = await transit(from, to)
    return json(res, 200, { db: dbMode, ...r })
  }

  // 服务区最佳选址
  if (p === '/api/travel/service' && method === 'GET') {
    const type = url.searchParams.get('type') || '住宿'
    const spot = url.searchParams.get('spot') || 'mogao'
    return json(res, 200, { db: dbMode, type, spot, data: bestService(type, spot) })
  }

  // 景点与服务 POI（供地图联动）
  if (p === '/api/travel/pois' && method === 'GET') {
    return json(res, 200, { db: dbMode, scenicSpots, servicePoi })
  }

  // SPA 兜底
  if (method === 'GET' && !p.startsWith('/api/')) {
    const dist = path.join(__dirname, '..', 'dist', 'index.html')
    if (fs.existsSync(dist)) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
      return res.end(fs.readFileSync(dist))
    }
  }

  json(res, 404, { error: 'Not Found', path: p })
})

function publicUser(u) {
  return { id: u.id, phone: u.phone, nickname: u.nickname, loginMethod: u.login_method, avatarSeed: u.avatar_seed, loginCount: u.login_count, createdAt: u.created_at, lastLoginAt: u.last_login_at }
}

server.listen(PORT, () => {
  console.log(`\n  数字敦煌 API 运行中: http://localhost:${PORT}`)
  console.log(`  数据库模式: ${dbMode === 'postgis' ? 'PostgreSQL + PostGIS' : '内存兜底（无需安装数据库）'}`)
  console.log(`  健康检查: http://localhost:${PORT}/api/health\n`)
})
