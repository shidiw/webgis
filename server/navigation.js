/**
 * 天地图真实导航代理（零依赖，Node 内置 fetch）
 *
 * 为什么走后端代理：
 *   1. Key 不暴露在前端，避免盗刷；
 *   2. 天地图返回 WGS-84，需转成 GCJ-02 才能正确叠加到高德底图；
 *   3. 天地图 drive 返回 XML，在后端解析成结构化 JSON 给前端。
 *
 * Key 读取优先级：环境变量 TIANDITU_TK > server/.tianditu.tk 文件
 * 无 Key 时所有方法返回 { available:false }，前端自动降级到 Dijkstra 示意。
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const KEY_FILE = path.join(__dirname, '.tianditu.tk')

/** 读取天地图 Key（带文件缓存，改文件需重启服务） */
let cachedTk = null
export function getKey() {
  if (cachedTk !== null) return cachedTk
  const env = (process.env.TIANDITU_TK || '').trim()
  if (env) { cachedTk = env; return cachedTk }
  try {
    const file = fs.readFileSync(KEY_FILE, 'utf8').trim()
    cachedTk = file || ''
  } catch { cachedTk = '' }
  return cachedTk
}
export function hasKey() { return getKey().length > 0 }

/* ---------- 坐标转换：WGS-84 → GCJ-02（国内地图必须，否则整体偏移 300~600m） ---------- */
const PI = Math.PI, A = 6378245.0, EE = 0.00669342162296594323
function outOfChina(lng, lat) { return lng < 73.66 || lng > 135.05 || lat < 3.86 || lat > 53.55 }
function transformLat(x, y) {
  let ret = -100 + 2 * x + 3 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * Math.sqrt(Math.abs(x))
  ret += (20 * Math.sin(6 * x * PI) + 20 * Math.sin(2 * x * PI)) * 2 / 3
  ret += (20 * Math.sin(y * PI) + 40 * Math.sin(y / 3 * PI)) * 2 / 3
  ret += (160 * Math.sin(y / 12 * PI) + 320 * Math.sin(y * PI / 30)) * 2 / 3
  return ret
}
function transformLng(x, y) {
  let ret = 300 + x + 2 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * Math.sqrt(Math.abs(x))
  ret += (20 * Math.sin(6 * x * PI) + 20 * Math.sin(2 * x * PI)) * 2 / 3
  ret += (20 * Math.sin(x * PI) + 40 * Math.sin(x / 3 * PI)) * 2 / 3
  ret += (150 * Math.sin(x / 12 * PI) + 300 * Math.sin(x / 30 * PI)) * 2 / 3
  return ret
}
export function wgs84ToGcj02(lng, lat) {
  if (outOfChina(lng, lat)) return [lng, lat]
  let dLat = transformLat(lng - 105, lat - 35)
  let dLng = transformLng(lng - 105, lat - 35)
  const radLat = lat / 180 * PI
  let magic = Math.sin(radLat)
  magic = 1 - EE * magic * magic
  const sqrtMagic = Math.sqrt(magic)
  dLat = (dLat * 180) / ((A * (1 - EE)) / (magic * sqrtMagic) * PI)
  dLng = (dLng * 180) / (A / sqrtMagic * Math.cos(radLat) * PI)
  return [+(lng + dLng).toFixed(6), +(lat + dLat).toFixed(6)]
}

/** GCJ-02 → WGS-84（迭代反解）：项目节点是高德坐标，传给天地图前必须转回 WGS-84 */
export function gcj02ToWgs84(lng, lat) {
  if (outOfChina(lng, lat)) return [lng, lat]
  let wgsLng = lng, wgsLat = lat
  for (let i = 0; i < 5; i++) {
    const [gLng, gLat] = wgs84ToGcj02(wgsLng, wgsLat)
    wgsLng += lng - gLng
    wgsLat += lat - gLat
  }
  return [+wgsLng.toFixed(6), +wgsLat.toFixed(6)]
}

/** "lng,lat"(GCJ-02) → "lng,lat"(WGS-84)，供天地图 API 输入 */
function coordToWgs(coordStr) {
  const [lng, lat] = coordStr.split(',').map(Number)
  if (isNaN(lng) || isNaN(lat)) return coordStr
  return gcj02ToWgs84(lng, lat).join(',')
}

/* ---------- 极简 XML 解析（天地图 drive 返回结构简单，正则足够，零依赖） ---------- */
function tag(xml, name) {
  const m = xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)<\\/${name}>`))
  return m ? m[1].trim() : ''
}
function blocks(xml, outer, inner) {
  const ob = xml.match(new RegExp(`<${outer}[^>]*>([\\s\\S]*?)<\\/${outer}>`))
  if (!ob) return []
  return [...ob[1].matchAll(new RegExp(`<${inner}[^>]*>([\\s\\S]*?)<\\/${inner}>`, 'g'))].map((m) => m[1])
}
function parseItems(block) {
  const out = {}
  for (const name of ['strguide', 'streetNames', 'lastStreetName', 'linkStreetName', 'signage', 'tollStatus', 'streetDistance', 'segmentNumber', 'turnlatlon']) {
    out[name] = tag(block, name)
  }
  return out
}

/** 解析天地图 routelatlon："lng,lat,lng,lat;..." → [[lng,lat],...]（WGS-84） */
function parseRouteCoords(s) {
  if (!s) return []
  const pts = []
  for (const pair of s.split(';')) {
    const nums = pair.split(',').map(Number)
    for (let i = 0; i + 1 < nums.length; i += 2) {
      if (!isNaN(nums[i]) && !isNaN(nums[i + 1])) pts.push([nums[i], nums[i + 1]])
    }
  }
  return pts
}

/* ---------- 驾车规划 ---------- */
export async function drive(from, to, style = '0') {
  if (!hasKey()) return { available: false, reason: '未配置天地图 Key' }
  const postStr = JSON.stringify({ orig: coordToWgs(from), dest: coordToWgs(to), style: String(style) })
  const url = `https://api.tianditu.gov.cn/drive?postStr=${encodeURIComponent(postStr)}&type=search&tk=${getKey()}`
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(12000) })
    const xml = await r.text()
    if (!xml.includes('<result')) return { available: true, ok: false, reason: '天地图返回异常', raw: xml.slice(0, 200) }
    const coordsWgs = parseRouteCoords(tag(xml, 'routelatlon'))
    // 关键：WGS-84 → GCJ-02，才能叠到高德底图
    const coords = coordsWgs.map(([lng, lat]) => wgs84ToGcj02(lng, lat))
    const steps = blocks(xml, 'simple', 'item').map(parseItems)
    const detail = blocks(xml, 'routes', 'item').map((b) => ({
      strguide: tag(b, 'strguide'),
      streetName: tag(b, 'streetName'),
      nextStreetName: tag(b, 'nextStreetName'),
      signage: tag(b, 'signage'),
      tollStatus: tag(b, 'tollStatus'),
    }))
    return {
      available: true, ok: true, mode: 'drive',
      distanceKm: Number(tag(xml, 'distance')) || 0,
      durationSec: Number(tag(xml, 'duration')) || 0,
      coords, steps, detail,
      roadNames: [...new Set(steps.flatMap((s) => [s.streetNames, s.lastStreetName].filter(Boolean)))],
    }
  } catch (e) {
    return { available: true, ok: false, reason: '调用天地图失败：' + e.message }
  }
}

/* ---------- 公交规划（天地图 /transit?type=busline，参数小写） ---------- */
export async function transit(from, to, lineType = '1') {
  if (!hasKey()) return { available: false, reason: '未配置天地图 Key' }
  // 注意：天地图公交接口用小写参数名，路径是 /transit，type=busline
  const postStr = JSON.stringify({ startposition: coordToWgs(from), endposition: coordToWgs(to), linetype: String(lineType) })
  const url = `http://api.tianditu.gov.cn/transit?type=busline&postStr=${encodeURIComponent(postStr)}&tk=${getKey()}`
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(12000) })
    const data = await r.json()
    if (data.resultCode !== 0 && data.resultCode !== undefined) {
      return { available: true, ok: false, reason: codeReason(data.resultCode), mode: 'transit' }
    }
    const plans = (data.results || []).map((res) => ({
      lineType: res.lineType,
      label: lineTypeLabel(res.lineType),
      lines: (res.lines || []).map((line) => ({
        lineName: line.lineName,
        segments: (line.segments || []).map((seg) => {
          const sl = seg.segmentLine || []
          const route = Array.isArray(sl) ? sl[0] : sl
          return {
            type: seg.segmentType,
            typeLabel: segTypeLabel(seg.segmentType),
            lineName: route?.segmentName || route?.direction || '',
            start: seg.stationStart?.name || '',
            end: seg.stationEnd?.name || '',
            stationCount: route?.segmentStationCount || 0,
            timeMin: route?.segmentTime || 0,
          }
        }),
      })),
    }))
    return { available: true, ok: true, mode: 'transit', hasSubway: data.hasSubway, plans }
  } catch (e) {
    return { available: true, ok: false, reason: '调用天地图失败：' + e.message, mode: 'transit' }
  }
}

function codeReason(code) {
  return ({ 1: '该区域暂无公交数据覆盖（天地图未收录敦煌公交线路）', 2: '找不到终点', 3: '规划线路失败', 4: '起终点距离过近，建议步行', 5: '起终点距离500米内', 6: '输入参数错误' })[code] || '公交规划失败'
}
function lineTypeLabel(t) {
  const map = { 1: '较快捷', 2: '少换乘', 4: '少步行', 8: '不坐地铁' }
  const bits = []
  for (const [bit, label] of Object.entries(map)) if (Number(t) & Number(bit)) bits.push(label)
  return bits.join(' · ') || '公交方案'
}
function segTypeLabel(t) {
  return ({ 1: '公交', 2: '地铁', 3: '步行', 4: '火车' })[t] || '其他'
}
