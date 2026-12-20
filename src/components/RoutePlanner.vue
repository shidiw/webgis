<script setup lang="ts">
import { ref, onMounted, onUnmounted, watch } from 'vue'
import Map from 'ol/Map'
import View from 'ol/View'
import TileLayer from 'ol/layer/Tile'
import VectorLayer from 'ol/layer/Vector'
import VectorSource from 'ol/source/Vector'
import XYZ from 'ol/source/XYZ'
import Feature from 'ol/Feature'
import Point from 'ol/geom/Point'
import LineString from 'ol/geom/LineString'
import Style from 'ol/style/Style'
import CircleStyle from 'ol/style/Circle'
import Fill from 'ol/style/Fill'
import Stroke from 'ol/style/Stroke'
import Text from 'ol/style/Text'
import Icon from 'ol/style/Icon'
import Overlay from 'ol/Overlay'
import { fromLonLat } from 'ol/proj'
import { api } from '../utils/api'

type Node = { id: string; name: string; lng: number; lat: number }
type Edge = [string, string, number]
type ServicePoi = { name: string; type: string; rating: number; price: number; lng: number; lat: number; distKm: number; score: number }
type DriveData = {
  available: boolean; ok: boolean; reason?: string; distanceKm?: number; durationSec?: number
  coords?: [number, number][]; roadNames?: string[]
  steps?: { strguide: string; streetNames: string; lastStreetName: string; signage: string; tollStatus: string; streetDistance: string }[]
  detail?: { strguide: string; streetName: string; nextStreetName: string; signage: string; tollStatus: string }[]
}

const mapEl = ref<HTMLElement | null>(null)
const nodes = ref<Node[]>([])
const edges = ref<Edge[]>([])
const from = ref('n0')
const to = ref('n13')
const path = ref<{ name: string; lng: number; lat: number }[]>([])
const distance = ref(0)
const svcType = ref<'住宿' | '餐饮'>('住宿')
const svcSpot = ref('mogao')
const services = ref<ServicePoi[]>([])
const svcLoaded = ref(false)

// ===== 真实导航（天地图）=====
const navMode = ref<'real' | 'demo'>('real')       // 只用真实导航；demo 仅作内部降级兜底
const navAvailable = ref(false)                    // 后端是否已配置天地图 Key
const navLoading = ref(false)
const navCoords = ref<[number, number][]>([])      // 真实路线坐标（GCJ-02，直接画）
const driveData = ref<DriveData | null>(null)

let map: Map | null = null
let roadLayer: VectorLayer<VectorSource> | null = null
let pathLayer: VectorLayer<VectorSource> | null = null
let svcLayer: VectorLayer<VectorSource> | null = null
let svcOverlays: Overlay[] = []
let resizeObs: ResizeObserver | null = null
let fitTimer: ReturnType<typeof setTimeout> | null = null

const gaode = new XYZ({
  url: 'https://webrd0{1-4}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=7&x={x}&y={y}&z={z}',
  crossOrigin: 'anonymous', maxZoom: 18,
})

// 服务点缩略图：按类型与名称匹配真实图片——住宿用酒店/民宿实拍，餐饮用美食实拍，
// 驴肉黄面这类面食专门配面食图，不再用风景图充数。
function thumbFor(p: ServicePoi) {
  if (p.type === '住宿') {
    // 山庄/民宿/客栈/宾馆：用真实民宿外观图，个别用日落/封面做视觉区分
    if (/山庄|客栈|民宿/.test(p.name)) return '/images/hotel-guesthouse.jpg'
    return '/images/hotel-guesthouse.jpg'
  }
  // 餐饮：驴肉黄面→面食实拍；其余→敦煌美食实拍
  if (/黄面|面/.test(p.name)) return '/images/food-noodles.jpg'
  return '/images/food-dunhuang.jpg'
}

onMounted(async () => {
  if (!mapEl.value) return
  roadLayer = new VectorLayer({ source: new VectorSource() })
  pathLayer = new VectorLayer({ source: new VectorSource() })
  svcLayer = new VectorLayer({ source: new VectorSource(), declutter: true })
  map = new Map({
    target: mapEl.value,
    layers: [new TileLayer({ source: gaode }), roadLayer, pathLayer, svcLayer],
    view: new View({ center: fromLonLat([94.55, 40.10]), zoom: 10 }),
  })
  await loadRoads()
  // 探测后端是否配置天地图 Key；有则默认走真实导航，无则降级到 Dijkstra 示意
  try {
    const st = await api.navStatus()
    navAvailable.value = !!st.available
  } catch { navAvailable.value = false }
  await calcPath()
  await loadService()
  api.track('view_chapter', 'routeplanner')
  // Transition 动画期间容器尺寸会变化，用 ResizeObserver 在尺寸稳定后重新 fit
  if (mapEl.value && typeof ResizeObserver !== 'undefined') {
    resizeObs = new ResizeObserver(() => {
      map?.updateSize()
      if (fitTimer) clearTimeout(fitTimer)
      fitTimer = setTimeout(fitRouteAndServices, 260)
    })
    resizeObs.observe(mapEl.value)
  }
})

function fitRouteAndServices() {
  if (!map || !path.value.length) return
  map.updateSize()
  const ext = [...new LineString(path.value.map((p) => fromLonLat([p.lng, p.lat]))).getExtent()]
  services.value.forEach((p) => {
    const [x, y] = fromLonLat([p.lng, p.lat])
    ext[0] = Math.min(ext[0], x); ext[1] = Math.min(ext[1], y)
    ext[2] = Math.max(ext[2], x); ext[3] = Math.max(ext[3], y)
  })
  map.getView().fit(ext as [number, number, number, number], { size: map.getSize(), padding: [46, 46, 46, 46], duration: 400 })
}

onUnmounted(() => {
  resizeObs?.disconnect()
  if (fitTimer) clearTimeout(fitTimer)
  svcOverlays.forEach((o) => map?.removeOverlay(o))
  svcOverlays = []
  map?.setTarget(undefined)
  map = null
})

async function loadRoads() {
  try {
    const r = await api.travelRoads()
    nodes.value = r.nodes
    edges.value = r.edges as Edge[]
  } catch { /* 后端未启动 */ }
}

// 画路线：真实导航时用天地图返回的完整道路几何；示意时用 Dijkstra 节点连线
function drawPathEdges() {
  if (!roadLayer || !pathLayer) return
  const rs = roadLayer.getSource()!, ps = pathLayer.getSource()!
  rs.clear(); ps.clear()

  const isReal = navMode.value === 'real' && navCoords.value.length >= 2
  // 真实导航：路线本身就是贴合道路的连续几何，无需再画节点底边
  if (!isReal && path.value.length >= 2) {
    for (let i = 0; i < path.value.length - 1; i++) {
      const na = path.value[i], nb = path.value[i + 1]
      rs.addFeature(new Feature({
        geometry: new LineString([fromLonLat([na.lng, na.lat]), fromLonLat([nb.lng, nb.lat])]),
      }))
    }
  }
  roadLayer.setStyle(new Style({ stroke: new Stroke({ color: 'rgba(120,95,60,0.28)', width: 1.5 }) }))

  // 路线几何：真实导航用完整坐标串，示意用节点连线
  const coords = isReal
    ? navCoords.value.map(([lng, lat]) => fromLonLat([lng, lat]))
    : path.value.map((p) => fromLonLat([p.lng, p.lat]))
  if (coords.length < 2) return
  ps.addFeature(new Feature({ geometry: new LineString(coords), kind: 'line' }))

  // 起点 / 终点：真实导航取坐标串首尾，示意取 path 首尾；途经点只在示意模式标
  const startPt = isReal ? { lng: navCoords.value[0][0], lat: navCoords.value[0][1], name: path.value[0]?.name || '起点' }
    : path.value[0]
  const endPt = isReal ? { lng: navCoords.value[navCoords.value.length - 1][0], lat: navCoords.value[navCoords.value.length - 1][1], name: path.value[path.value.length - 1]?.name || '终点' }
    : path.value[path.value.length - 1]
  const markers = isReal ? [startPt, endPt] : path.value
  markers.forEach((p, i) => {
    const isStart = i === 0, isEnd = i === markers.length - 1
    ps.addFeature(new Feature({
      geometry: new Point(fromLonLat([p.lng, p.lat])),
      kind: 'point',
      role: isStart ? 'start' : isEnd ? 'end' : 'via',
      idx: i,
      name: p.name,
    }))
  })
  pathLayer.setStyle((f) => {
    if (f.get('kind') === 'line') {
      return [
        new Style({ stroke: new Stroke({ color: '#fff', width: 8 }) }),
        new Style({ stroke: new Stroke({ color: '#C8623A', width: 5 }) }),
      ]
    }
    const role = f.get('role')
    const color = role === 'start' ? '#2E8B84' : role === 'end' ? '#C8623A' : '#B08442'
    return new Style({
      image: new CircleStyle({ radius: role === 'via' ? 5 : 9, fill: new Fill({ color }), stroke: new Stroke({ color: '#fff', width: 2 }) }),
      text: new Text({ text: role === 'start' ? '起 ' + f.get('name') : role === 'end' ? '终 ' + f.get('name') : String(f.get('idx')), offsetY: 15, font: 'bold 11px sans-serif', fill: new Fill({ color: '#3a2a1e' }), stroke: new Stroke({ color: '#fff', width: 3 }) }),
    })
  })
}

async function calcPath() {
  if (navMode.value === 'real' && navAvailable.value) {
    await calcRealNav()
    return
  }
  await calcPathDemoFallback()
}

/** 形制示意：Dijkstra 节点连线 */
async function calcPathDemoFallback() {
  try {
    navCoords.value = []
    const r = await api.travelShortest(from.value, to.value)
    path.value = r.path
    distance.value = r.distanceKm
    drawPathEdges()
    setTimeout(fitRouteAndServices, 120)
    api.track('route_shortest', from.value + '-' + to.value)
  } catch { /* 后端未启动 */ }
}

/** 真实导航：调用天地图驾车，成功用真实道路几何，失败降级到示意 */
async function calcRealNav() {
  const a = nodes.value.find((n) => n.id === from.value)
  const b = nodes.value.find((n) => n.id === to.value)
  if (!a || !b) return
  const fromCoord = `${a.lng},${a.lat}`
  const toCoord = `${b.lng},${b.lat}`
  navLoading.value = true
  try {
    const d = await api.navDrive(fromCoord, toCoord)
    driveData.value = d.ok ? d : null
    if (d.ok && d.coords && d.coords.length >= 2) {
      navCoords.value = d.coords
      path.value = [a, b] as typeof path.value
      distance.value = d.distanceKm || 0
      drawPathEdges()
      setTimeout(fitRouteAndServices, 120)
      api.track('route_real_nav', from.value + '-' + to.value)
    } else {
      // 真实导航失败（太近/天地图无数据）→ 降级到示意并标注
      await calcPathDemoFallback()
    }
  } catch {
    await calcPathDemoFallback()
  } finally {
    navLoading.value = false
  }
}

// 服务点：地图标图片气泡，按垂直方向错落排布避免压盖
async function loadService() {
  svcLoaded.value = false
  try {
    const r = await api.travelService(svcType.value, svcSpot.value)
    services.value = r.data
    svcOverlays.forEach((o) => map?.removeOverlay(o))
    svcOverlays = []
    const ss = svcLayer!.getSource()!
    ss.clear()
    r.data.slice(0, 4).forEach((p, i) => {
      // 只保留最佳点一个圆点锚点，其余不画，避免一堆无说明的绿点造成困惑
      const best = i === 0
      if (best) ss.addFeature(new Feature({ geometry: new Point(fromLonLat([p.lng, p.lat])), best: true, pname: p.name }))
      // 图片气泡：只显示名称，不显示无意义的编号（地图上没有 1/2/3/4 歧义）
      const el = document.createElement('div')
      el.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:2px;pointer-events:none;'
      el.innerHTML = `<img src="${thumbFor(p)}" alt="" style="display:block;width:46px;height:34px;object-fit:cover;border-radius:7px;border:2px solid ${best ? '#C8623A' : '#fff'};background:#eee;box-shadow:0 3px 10px rgba(0,0,0,0.25);"/>`
        + `<span style="font-size:9px;color:${best ? '#fff' : '#3a2a1e'};background:${best ? '#C8623A' : 'rgba(255,255,255,0.94)'};padding:2px 6px;border-radius:9px;white-space:nowrap;font-weight:600;">${p.name}</span>`
      // 四方位错落且拉大距离：上 / 右 / 下 / 左，避免放大后气泡互相压盖
      const quadrant = i % 4
      const offsets: [number, number][] = [[0, -46], [46, 0], [0, 42], [-46, 0]]
      const positions: ('bottom-center' | 'bottom-left' | 'top-center' | 'top-right')[] =
        ['bottom-center', 'bottom-left', 'top-center', 'top-right']
      const ov = new Overlay({
        element: el,
        positioning: positions[quadrant],
        offset: offsets[quadrant],
        stopEvent: true,
      })
      map?.addOverlay(ov)
      ov.setPosition(fromLonLat([p.lng, p.lat]))
      svcOverlays.push(ov)
    })
    svcLayer!.setStyle((f) => new Style({
      image: new CircleStyle({ radius: f.get('best') ? 9 : 6, fill: new Fill({ color: f.get('best') ? '#C8623A' : '#2E8B84' }), stroke: new Stroke({ color: '#fff', width: 2 }) }),
    }))
    setTimeout(fitRouteAndServices, 150)
    svcLoaded.value = true
    api.track('service_select', svcType.value + '_' + svcSpot.value)
  } catch { svcLoaded.value = true }
}

function changeFrom(e: Event) { from.value = (e.target as HTMLSelectElement).value; calcPath() }
function changeTo(e: Event) { to.value = (e.target as HTMLSelectElement).value; calcPath() }
</script>

<template>
  <div class="route-panel">
    <div class="rp-head">
      <div>
        <div class="rp-kicker">STEP 04 · 住哪吃</div>
        <h3>路网规划与最佳选址：一站式收尾</h3>
        <p>游完之后要找住宿和餐饮。用 Dijkstra 算法算最短路，再综合评分、价格、距离做空间选址——把"怎么走、住哪、吃哪"一次算清。</p>
      </div>
    </div>
    <div class="rp-body">
      <div class="rp-map-wrap">
        <div ref="mapEl" class="rp-map allow-scroll" />
        <div class="rp-legend"><span class="rp" />天地图真实路线 <span class="rs" />推荐点</div>
      </div>
      <div class="rp-side">
        <div class="rp-card">
          <div class="rc-head-row">
            <div class="rc-title" style="margin-bottom:0">① 路线规划与导航</div>
            <div class="nav-mode-badge">🚗 天地图真实导航</div>
          </div>
          <div class="rc-fields">
            <label>起点<select :value="from" @change="changeFrom"><option v-for="n in nodes" :key="n.id" :value="n.id">{{ n.name }}</option></select></label>
            <label>终点<select :value="to" @change="changeTo"><option v-for="n in nodes" :key="n.id" :value="n.id">{{ n.name }}</option></select></label>
          </div>

          <!-- 真实导航结果（仅驾车） -->
          <div v-if="navLoading" class="nav-loading">正在调用天地图规划真实路线…</div>
          <div v-else-if="driveData" class="nav-block">
            <div class="rc-result"><b>{{ driveData.distanceKm }}</b> km · 约 {{ Math.round((driveData.durationSec || 0) / 60) }} 分钟</div>
            <div v-if="driveData.roadNames?.length" class="nav-roads">途经：{{ driveData.roadNames.join(' → ') }}</div>
            <div class="nav-steps">
              <div v-for="(s, i) in (driveData.steps || []).slice(0, 4)" :key="i" class="nav-step">
                <span class="ns-idx">{{ i + 1 }}</span>
                <span class="ns-text">{{ s.strguide || s.streetNames || s.lastStreetName }}</span>
              </div>
              <div v-if="!driveData.steps?.length" class="nav-step" v-for="(d, i) in (driveData.detail || []).slice(0, 4)" :key="'d' + i">
                <span class="ns-idx">{{ i + 1 }}</span><span class="ns-text">{{ d.strguide || d.streetName }}</span>
              </div>
            </div>
          </div>
          <div v-else class="nav-fallback-note">该起终点天地图暂无导航数据，请更换起终点。</div>
        </div>
        <div class="rp-card">
          <div class="rc-title">② 最佳服务点选址</div>
          <div class="rc-fields">
            <label>类型<select v-model="svcType" @change="loadService"><option>住宿</option><option>餐饮</option></select></label>
            <label>靠近<select v-model="svcSpot" @change="loadService"><option value="mogao">莫高窟</option><option value="crescent">鸣沙山月牙泉</option><option value="digital">数字中心</option></select></label>
          </div>
          <div v-if="svcLoaded" class="svc-list">
            <div v-for="(s, i) in services.slice(0, 4)" :key="s.name" class="svc-row" :class="{ best: i === 0 }">
              <span class="svc-rank">{{ i + 1 }}</span>
              <span class="svc-name">{{ s.name }}</span>
              <span class="svc-meta">{{ s.rating }}分 · ¥{{ s.price }} · {{ s.distKm }}km</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.route-panel { width: 100%; }
.rp-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 20px; }
.rp-kicker { font-size: 11px; letter-spacing: 3px; color: var(--teal); margin-bottom: 8px; font-weight: 600; }
.rp-head h3 { font-family: var(--serif); font-size: 24px; margin: 0 0 8px; }
.rp-head p { font-size: 13px; line-height: 1.7; color: var(--ink-soft); margin: 0; max-width: 640px; }
.rp-speak { flex: none; border: 1px solid var(--teal); color: var(--teal); background: rgba(46,139,132,0.06); border-radius: 18px; padding: 8px 14px; font-size: 11px; cursor: none; }
.rp-body { display: grid; grid-template-columns: 1.3fr 1fr; gap: 20px; margin-top: 22px; }
.rp-map { height: 400px; border-radius: 12px; overflow: hidden; border: 3px solid #fff; box-shadow: 0 12px 30px rgba(60,40,25,0.14); }
.rp-map-wrap { position: relative; }
.rp-legend { position: absolute; top: 12px; left: 12px; z-index: 5; background: rgba(30,22,17,0.82); color: #f0d9a8; font-size: 10px; padding: 6px 11px; border-radius: 14px; display: flex; gap: 8px; align-items: center; pointer-events: none; box-shadow: 0 4px 14px rgba(0,0,0,0.25); }
.rp-legend span { width: 8px; height: 8px; border-radius: 50%; display: inline-block; }
.rp { background: #C8623A; } .rs { background: #2E8B84; }
/* 服务点图片气泡标注 */
.svc-pin { display: flex; flex-direction: column; align-items: center; gap: 2px; pointer-events: none; filter: drop-shadow(0 3px 8px rgba(0,0,0,0.35)); }
.svc-pin img { width: 52px; height: 40px; object-fit: cover; border-radius: 8px; border: 2px solid #fff; background: #eee; }
.svc-pin span { font-size: 9px; color: #3a2a1e; background: rgba(255,255,255,0.94); padding: 2px 6px; border-radius: 9px; white-space: nowrap; font-weight: 600; }
.svc-pin.best img { border-color: #C8623A; border-width: 3px; }
.svc-pin.best span { background: #C8623A; color: #fff; }
.rp-side { display: flex; flex-direction: column; gap: 12px; }
.rp-card { background: #fff; border: 1px solid var(--border); border-radius: 12px; padding: 14px 16px; }
.rc-title { font-size: 12px; font-weight: 700; color: var(--ink); margin-bottom: 12px; }
.rc-fields { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.rc-fields label { font-size: 10px; color: var(--ink-soft); display: flex; flex-direction: column; gap: 4px; }
.rc-fields select { padding: 7px 9px; border: 1px solid var(--border); border-radius: 7px; font-size: 12px; color: var(--ink); background: #fff; }
.rc-result { margin-top: 12px; font-size: 12px; color: var(--ink-soft); }
.rc-result b { font-family: var(--serif); font-size: 22px; color: var(--sand); }
.rc-path { margin-top: 6px; font-size: 11px; color: var(--teal); line-height: 1.6; }
.svc-list { margin-top: 12px; display: flex; flex-direction: column; gap: 5px; }
.svc-row { display: flex; align-items: center; gap: 8px; padding: 7px 9px; background: var(--paper-2); border-radius: 7px; font-size: 11px; }
.svc-row.best { background: rgba(200,98,58,0.12); }
.svc-rank { width: 17px; height: 17px; border-radius: 50%; background: #fff; display: flex; align-items: center; justify-content: center; font-size: 9px; color: var(--sand); flex: none; }
.svc-name { flex: 1; font-weight: 600; }
.svc-meta { color: var(--ink-soft); font-size: 10px; }
.rp-note { background: rgba(46,139,132,0.08); border-left: 3px solid var(--teal); border-radius: 0 8px 8px 0; padding: 11px 14px; }
.rp-note b { font-size: 12px; color: var(--teal); }
.rp-note p { font-size: 11px; line-height: 1.7; color: var(--ink-soft); margin: 5px 0 0; }
/* ===== 真实导航 ===== */
.rc-head-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 10px; }
.nav-mode-badge { font-size: 10px; font-weight: 600; color: var(--teal); background: rgba(46,139,132,0.08); border: 1px solid rgba(46,139,132,0.3); border-radius: 12px; padding: 3px 9px; white-space: nowrap; }
.nav-loading { margin-top: 12px; font-size: 11px; color: var(--teal); }
.nav-block { margin-top: 12px; padding-top: 10px; border-top: 1px dashed var(--border); }
.nav-mode-tag { font-size: 11px; font-weight: 700; color: var(--teal); margin-bottom: 4px; }
.nav-roads { margin-top: 5px; font-size: 10.5px; color: var(--ink-soft); line-height: 1.6; }
.nav-steps { margin-top: 8px; display: flex; flex-direction: column; gap: 4px; max-height: 110px; overflow-y: auto; }
.nav-step { display: flex; align-items: flex-start; gap: 6px; font-size: 10px; color: var(--ink-soft); line-height: 1.5; }
.ns-idx { flex: none; width: 15px; height: 15px; border-radius: 50%; background: var(--teal); color: #fff; display: flex; align-items: center; justify-content: center; font-size: 9px; }
.ns-text { flex: 1; }
.transit-tabs { display: flex; gap: 4px; margin: 8px 0 6px; flex-wrap: wrap; }
.transit-tabs button { border: 1px solid var(--border); background: #fff; color: var(--ink-soft); font-size: 10px; padding: 3px 8px; border-radius: 10px; cursor: none; }
.transit-tabs button.on { background: var(--teal); color: #fff; border-color: var(--teal); }
.transit-line { margin-bottom: 7px; }
.tl-name { font-size: 11px; font-weight: 600; color: var(--ink); margin-bottom: 3px; }
.tl-segs { display: flex; flex-wrap: wrap; gap: 3px; }
.tl-seg { font-size: 9.5px; color: var(--ink-soft); background: var(--paper-2); border-radius: 6px; padding: 2px 6px; }
.tl-station { color: var(--teal); }
.nav-fallback-note, .nav-demo-note { margin-top: 8px; font-size: 10px; color: var(--ink-soft); background: rgba(232,184,122,0.12); border-radius: 6px; padding: 6px 8px; line-height: 1.5; }
@media (max-width: 900px) { .rp-body { grid-template-columns: 1fr; } .rp-head { flex-direction: column; } }
</style>
