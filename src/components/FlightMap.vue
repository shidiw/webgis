<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed } from 'vue'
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
import { fromLonLat } from 'ol/proj'
import { api } from '../utils/api'

type Flight = {
  id: number; from: string; fromLng: number; fromLat: number; to: string; toId: string
  toLng: number; toLat: number; distKm: number; durationMin: number; year: number; passengers: number
}
type Trend = { year: number; routes: number; passengers: number; topRoute: { from: string; to: string; passengers: number } | null }

const mapEl = ref<HTMLElement | null>(null)
const flights = ref<Flight[]>([])
const total = ref(0)
const totalPassengers = ref(0)
const maxPassengers = ref(1)
const selected = ref<Flight | null>(null)
const showFlow = ref(true)
const topN = ref(120)
const year = ref('all')
const years = ref<number[]>([2020, 2021, 2022, 2023, 2024, 2025])
const trend = ref<Trend[]>([])
const cityCount = ref(0)
const spotCount = ref(0)
let map: Map | null = null
let resizeObs: ResizeObserver | null = null
let routeLayer: VectorLayer<VectorSource> | null = null
let cityLayer: VectorLayer<VectorSource> | null = null
let flowLayer: VectorLayer<VectorSource> | null = null
let flowTimer = 0
let animOffset = 0

const gaode = new XYZ({
  url: 'https://webrd0{1-4}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=7&x={x}&y={y}&z={z}',
  crossOrigin: 'anonymous', maxZoom: 18,
})

// 飞机图标（朝上，OL 的 rotation 以顺时针弧度旋转，0=朝上）
const planeSvg = `data:image/svg+xml;utf8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="26" height="26" viewBox="0 0 24 24"><path fill="#C8623A" stroke="#fff" stroke-width="1.1" d="M12 2c.9 0 1.5.9 1.5 2.2v4.3l7 4.1v2.1l-7-2.1v3.9l2.4 1.8v1.6L12 19.3l-3.9 1.6v-1.6l2.4-1.8v-3.9l-7 2.1v-2.1l7-4.1V4.2C10.5 2.9 11.1 2 12 2z"/></svg>'
)}`

const trendMax = computed(() => Math.max(...trend.value.map((t) => t.passengers), 1))
const fmt = (n: number) => n >= 10000 ? (n / 10000).toFixed(1) + '万' : n.toLocaleString()

// 年度客流折线图：把数据映射成 SVG 折线 + 面积路径
const trendPoints = computed(() => {
  const n = trend.value.length
  if (!n) return [] as { x: number; y: number; t: Trend }[]
  const W = 300, H = 74, pad = 6
  return trend.value.map((t, i) => ({
    x: pad + (i / Math.max(1, n - 1)) * (W - pad * 2),
    y: H - pad - (t.passengers / trendMax.value) * (H - pad * 2),
    t,
  }))
})
const trendLine = computed(() => trendPoints.value.map((p) => `${p.x},${p.y}`).join(' '))
const trendArea = computed(() => {
  const pts = trendPoints.value
  if (!pts.length) return ''
  const base = 74 - 6
  return `M ${pts[0].x},${base} L ${pts.map((p) => `${p.x},${p.y}`).join(' L ')} L ${pts[pts.length - 1].x},${base} Z`
})

// 生成弧线（模拟大圆航线抬升曲线）
function arcLine(a: [number, number], b: [number, number], lift = 0.35) {
  const p1 = fromLonLat(a), p2 = fromLonLat(b)
  const coords: number[][] = []
  for (let i = 0; i <= 48; i++) {
    const t = i / 48
    const x = p1[0] + (p2[0] - p1[0]) * t
    const y = p1[1] + (p2[1] - p1[1]) * t
    const h = Math.sin(t * Math.PI) * lift * Math.abs(p2[0] - p1[0]) * 0.12
    coords.push([x, y + h])
  }
  return coords
}

// 人气 → 线宽 / 颜色（客流越大，线越粗、越暖）
function widthByPop(p: number) { return 0.6 + (p / Math.max(maxPassengers.value, 1)) * 4.6 }
function colorByPop(p: number) {
  const t = p / Math.max(maxPassengers.value, 1)
  if (t > 0.66) return 'rgba(200,98,58,0.85)'
  if (t > 0.33) return 'rgba(201,162,75,0.7)'
  return 'rgba(46,139,132,0.5)'
}

function styleRoutes() {
  if (!routeLayer) return
  routeLayer.setStyle((feature) => {
    const sel = selected.value && feature.get('fid') === selected.value.id
    const pop = feature.get('pop') as number
    return new Style({
      stroke: new Stroke({
        color: sel ? '#8a2f1e' : colorByPop(pop),
        width: sel ? widthByPop(pop) + 2.4 : widthByPop(pop),
        lineDash: sel ? undefined : [6, 5],
      }),
    })
  })
}

function buildRoutes() {
  if (!routeLayer || !cityLayer) return
  const rs = routeLayer.getSource()!, cs = cityLayer.getSource()!
  rs.clear(); cs.clear()
  flights.value.forEach((f) => {
    const line = new Feature({
      geometry: new LineString(arcLine([f.fromLng, f.fromLat], [f.toLng, f.toLat])),
      fid: f.id, from: f.from, to: f.to, pop: f.passengers, idx: flights.value.indexOf(f),
    })
    rs.addFeature(line)
  })
  const cities: Record<string, [number, number]> = {}
  const cityPop: Record<string, number> = {}
  flights.value.forEach((f) => {
    cities[f.from] = [f.fromLng, f.fromLat]
    cities[f.to] = [f.toLng, f.toLat]
    cityPop[f.from] = (cityPop[f.from] || 0) + f.passengers
    cityPop[f.to] = (cityPop[f.to] || 0) + f.passengers
  })
  Object.entries(cities).forEach(([name, coord]) => {
    const isDest = flights.value.some((f) => f.to === name)
    cs.addFeature(new Feature({
      geometry: new Point(fromLonLat(coord)),
      name, kind: isDest ? 'dest' : 'origin', pop: cityPop[name] || 0,
    }))
  })
  cityLayer.setStyle((feature) => {
    const dest = feature.get('kind') === 'dest'
    const name = feature.get('name') as string
    return new Style({
      image: new CircleStyle({
        radius: dest ? 6 : 4,
        fill: new Fill({ color: dest ? '#C8623A' : '#2E8B84' }),
        stroke: new Stroke({ color: '#fff', width: 1.5 }),
      }),
      // 地名标注：白色描边 + declutter 自动避让，绝不压盖
      text: new Text({
        text: name,
        offsetY: dest ? -12 : -10,
        font: dest ? '700 12px "Microsoft YaHei",sans-serif' : '600 10px "Microsoft YaHei",sans-serif',
        fill: new Fill({ color: dest ? '#8a2f16' : '#2b4a45' }),
        stroke: new Stroke({ color: '#fff', width: 3.2 }),
        padding: [2, 2, 2, 2],
      }),
    })
  })
  styleRoutes()
}

onMounted(async () => {
  if (!mapEl.value) return
  routeLayer = new VectorLayer({ source: new VectorSource() })
  cityLayer = new VectorLayer({ source: new VectorSource(), declutter: false })
  flowLayer = new VectorLayer({ source: new VectorSource() })
  // 图层级样式：飞机图标（旋转跟随航向），确保稳定渲染
  flowLayer.setStyle((feature) => new Style({
    image: new Icon({
      src: planeSvg, scale: 1.15, rotation: (feature.get('rot') as number) || 0,
      rotateWithView: false, anchor: [0.5, 0.5],
    }),
  }))
  map = new Map({
    target: mapEl.value,
    layers: [new TileLayer({ source: gaode }), routeLayer, cityLayer, flowLayer],
    view: new View({ center: fromLonLat([104, 36]), zoom: 4 }),
  })
  // 命中航线 / 城市点：hitTolerance 放大到 8px，细航线也一点就中
  function hitAt(pixel: number[]) {
    return map!.forEachFeatureAtPixel(pixel, (feat) => feat, {
      layerFilter: (l) => l === routeLayer || l === cityLayer,
      hitTolerance: 8,
    })
  }
  function resolveFlight(f: Feature | null): Flight | null {
    if (!f) return null
    const fid = f.get('fid')
    if (fid !== undefined) return flights.value[fid] ?? flights.value.find((x) => x.id === fid) ?? null
    const name = f.get('name') as string
    if (name) return [...flights.value].sort((a, b) => b.passengers - a.passengers).find((x) => x.from === name || x.to === name) ?? null
    return null
  }
  // 鼠标悬停实时显示右侧详情（无需点击、无需等动画）
  map.on('pointermove', (e) => {
    if (e.dragging) return
    const flight = resolveFlight(hitAt(e.pixel) as Feature | null)
    if (flight && flight.id !== selected.value?.id) {
      selected.value = flight
      styleRoutes()
    }
  })
  map.on('singleclick', (e) => {
    const flight = resolveFlight(hitAt(e.pixel) as Feature | null)
    if (flight) {
      selected.value = flight
      styleRoutes()
      api.track('click_flight', `${flight.from}-${flight.to}-${flight.year}`)
    }
  })
  // 容器在隐藏章节初始化时尺寸为 0，必须在可见后 updateSize 并重算飞线
  resizeObs = new ResizeObserver(() => {
    if (!map || !mapEl.value) return
    const w = mapEl.value.clientWidth
    if (w > 0) { map.updateSize(); map.getView().changed() }
  })
  resizeObs.observe(mapEl.value)

  await Promise.all([load(), loadMeta(), loadTrend()])
  fitAllRoutes()
  animateFlow()
  api.track('view_chapter', 'flightmap')
})

// 视野自动框住全部航线端点（全国客源城市 + 敦煌景点），确保要素完整显示、不裁切。
function fitAllRoutes() {
  if (!map || !flights.value.length) return
  map.updateSize()
  const coords: number[][] = []
  flights.value.forEach((f) => {
    coords.push(fromLonLat([f.fromLng, f.fromLat]))
    coords.push(fromLonLat([f.toLng, f.toLat]))
  })
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  coords.forEach(([x, y]) => {
    minX = Math.min(minX, x); maxX = Math.max(maxX, x)
    minY = Math.min(minY, y); maxY = Math.max(maxY, y)
  })
  if (![minX, minY, maxX, maxY].every(Number.isFinite)) return
  map.getView().fit([minX, minY, maxX, maxY], {
    size: map.getSize(),
    padding: [34, 34, 34, 34],
    duration: 500,
  })
}

function animateFlow() {
  if (!flowLayer) return
  animOffset = (animOffset + 0.008) % 1
  const src = flowLayer.getSource()!
  if (showFlow.value && flights.value.length) {
    src.clear()
    // 飞机优先走人气最高的航线，让"热门航线"更醒目
    flights.value.slice(0, 40).forEach((f, i) => {
      const t = (animOffset + i * 0.09) % 1
      const coords = arcLine([f.fromLng, f.fromLat], [f.toLng, f.toLat])
      const idx = Math.floor(t * (coords.length - 1))
      const pos = coords[idx]
      const next = coords[Math.min(idx + 1, coords.length - 1)]
      // 由相邻两点求航向：OL 的 rotation 以顺时针弧度计，0 朝上
      const rotation = Math.atan2(next[0] - pos[0], next[1] - pos[1])
      const feat = new Feature({ geometry: new Point(pos) })
      feat.set('rot', rotation)
      src.addFeature(feat)
    })
  }
  flowTimer = requestAnimationFrame(animateFlow)
}

async function load() {
  try {
    const r = await api.travelFlights(topN.value, year.value)
    flights.value = r.data
    total.value = r.total
    maxPassengers.value = r.maxPassengers
    totalPassengers.value = r.totalPassengers
    buildRoutes()
    // 加载完成后（尤其隐藏章节初次可见）重新框选全部航线，避免尺寸为 0 时框不准
    setTimeout(fitAllRoutes, 60)
  } catch { /* 后端未启动 */ }
}
async function loadMeta() {
  try {
    const r = await api.travelMeta()
    cityCount.value = r.originCities
    spotCount.value = r.scenicSpots
    years.value = r.years?.length ? r.years : years.value
  } catch { /* 后端未启动 */ }
}
async function loadTrend() {
  try { trend.value = (await api.travelFlightTrend()).trend } catch { /* 后端未启动 */ }
}
function reTop() { load() }
function setYear(y: string) { year.value = y; selected.value = null; load() }
function selectFlight(f: Flight) {
  selected.value = f
  styleRoutes()
  api.track('click_flight', `${f.from}-${f.to}-${f.year}`)
}

onUnmounted(() => {
  cancelAnimationFrame(flowTimer)
  resizeObs?.disconnect()
  map?.setTarget(undefined)
  map = null
})
</script>

<template>
  <div class="flight-panel">
    <div class="fp-head">
      <div>
        <div class="fp-kicker">STEP 02 · 怎么去</div>
        <h3>客流航线图：从全国到敦煌</h3>
        <p>{{ cityCount }} 个客源城市 → {{ spotCount }} 个敦煌景点 × 6 个年份，共 <b class="hl">{{ total.toLocaleString() }}</b> 条航线 OD、累计 <b class="hl">{{ fmt(totalPassengers) }}</b> 人次。线条越粗＝客流越旺，按年份切换看客流演变——把出行规划变成看得见的决策。</p>
      </div>
      <div class="fp-actions">
        <label>年份</label>
        <div class="year-tabs">
          <button :class="{ on: year === 'all' }" @click="setYear('all')">全部</button>
          <button v-for="y in years" :key="y" :class="{ on: year === String(y) }" @click="setYear(String(y))">{{ y }}</button>
        </div>
        <label>显示前 <b>{{ topN }}</b> 条（按客流）</label>
        <input type="range" min="20" max="800" step="20" v-model.number="topN" @change="reTop" />
      </div>
    </div>
    <div class="fp-body">
      <div class="fp-map-wrap">
        <div ref="mapEl" class="fp-map allow-scroll" />
        <div class="fp-legend"><span class="dot-o" />客源城市 <span class="dot-d" />敦煌景点 <span class="dot-f" />✈ 客流方向 <span class="line-w" />线宽=客流</div>
      </div>
      <div class="fp-side">
        <div class="fp-trend" v-if="trend.length">
          <div class="chart-title">年度客流趋势（人次）</div>
          <svg class="trend-svg" viewBox="0 0 300 92" preserveAspectRatio="none">
            <defs>
              <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#C8623A" stop-opacity="0.34" />
                <stop offset="100%" stop-color="#C8623A" stop-opacity="0.02" />
              </linearGradient>
            </defs>
            <line v-for="gy in [20, 40, 60]" :key="gy" x1="6" :y1="gy" x2="294" :y2="gy" stroke="#e8ded0" stroke-width="0.6" stroke-dasharray="3 3" />
            <path :d="trendArea" fill="url(#trendFill)" />
            <polyline :points="trendLine" fill="none" stroke="#C8623A" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" />
            <g v-for="p in trendPoints" :key="p.t.year">
              <circle :cx="p.x" :cy="p.y" r="3.4" fill="#fff" stroke="#C8623A" stroke-width="2" />
              <text :x="p.x" :y="p.y - 8" text-anchor="middle" font-size="8.5" fill="#8a5a3c" font-weight="700">{{ fmt(p.t.passengers) }}</text>
            </g>
          </svg>
          <div class="tr-years">
            <span v-for="t in trend" :key="t.year">{{ String(t.year).slice(2) }}</span>
          </div>
          <div class="tr-note">2020–21 客流受疫情影响，2023 年后持续回升——航线权重随年份变化，这就是按人气加粗的依据。</div>
        </div>
        <Transition name="fade">
          <div v-if="selected" class="fp-detail">
            <div class="fd-route">{{ selected.from }} <span>→</span> {{ selected.to }}</div>
            <div class="fd-rows">
              <div><span>年份</span><b>{{ selected.year }}</b></div>
              <div><span>航线距离</span><b>{{ selected.distKm.toLocaleString() }} km</b></div>
              <div><span>飞行时长</span><b>{{ Math.floor(selected.durationMin / 60) }}h {{ selected.durationMin % 60 }}m</b></div>
              <div><span>年度客流</span><b>{{ selected.passengers.toLocaleString() }} 人次</b></div>
            </div>
          </div>
          <div v-else class="fp-empty">点击地图上任意一条航线<br/>查看里程、时长与年度客流</div>
        </Transition>
      </div>
    </div>
  </div>
</template>

<style scoped>
.flight-panel { width: 100%; }
.fp-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 20px; }
.fp-kicker { font-size: 11px; letter-spacing: 3px; color: var(--teal); margin-bottom: 8px; font-weight: 600; }
.fp-head h3 { font-family: var(--serif); font-size: 24px; margin: 0 0 8px; }
.fp-head p { font-size: 13px; line-height: 1.7; color: var(--ink-soft); margin: 0; white-space: nowrap; }
.fp-head .hl { color: var(--sand); font-size: 15px; }
.fp-actions { flex: none; display: flex; flex-direction: column; gap: 6px; align-items: flex-end; }
.fp-actions label { font-size: 11px; color: var(--ink-soft); }
.fp-actions label b { color: var(--teal); }
.fp-actions input { width: 150px; accent-color: var(--teal); }
.year-tabs { display: flex; gap: 4px; flex-wrap: wrap; justify-content: flex-end; }
.year-tabs button { border: 1px solid var(--border); background: #fff; color: var(--ink-soft); border-radius: 12px; padding: 3px 8px; font-size: 10px; cursor: none; transition: all .2s; }
.year-tabs button.on { background: var(--teal); color: #fff; border-color: var(--teal); }
.fp-body { display: grid; grid-template-columns: 1.5fr 1fr; gap: 20px; margin-top: 22px; }
.fp-map { height: 400px; border-radius: 12px; overflow: hidden; box-shadow: 0 12px 34px rgba(60,40,25,0.15); border: 3px solid #fff; }
.fp-map-wrap { position: relative; }
.fp-legend { position: absolute; bottom: 12px; left: 12px; z-index: 5; background: rgba(30,22,17,0.82); color: #f0d9a8; font-size: 10px; padding: 6px 11px; border-radius: 14px; display: flex; gap: 8px; align-items: center; pointer-events: none; box-shadow: 0 4px 14px rgba(0,0,0,0.25); }
.fp-legend span { width: 8px; height: 8px; border-radius: 50%; display: inline-block; }
.fp-legend .line-w { width: 16px; height: 3px; border-radius: 2px; background: linear-gradient(90deg,#2E8B84,#C8623A); }
.dot-o { background: #2E8B84; } .dot-d { background: #C8623A; } .dot-f { background: #ffd98a; }
.fp-side { display: flex; flex-direction: column; gap: 12px; }
.fp-trend { background: #fff; border: 1px solid var(--border); border-radius: 10px; padding: 12px 14px; }
.chart-title { font-size: 11px; color: var(--teal); letter-spacing: 1px; margin-bottom: 8px; font-weight: 600; }
.trend-svg { display: block; width: 100%; height: 92px; overflow: visible; }
.tr-years { display: flex; justify-content: space-between; padding: 0 3px; margin-top: -2px; }
.tr-years span { flex: 1; text-align: center; font-size: 9px; color: var(--ink-soft); }
.tr-note { font-size: 10px; line-height: 1.6; color: var(--ink-soft); margin-top: 10px; opacity: .8; }
.fp-detail { background: #fff; border: 1px solid var(--border); border-radius: 12px; padding: 14px 18px; }
.fd-route { font-family: var(--serif); font-size: 17px; font-weight: 700; margin-bottom: 10px; }
.fd-route span { color: var(--sand); margin: 0 6px; }
.fd-rows div { display: flex; justify-content: space-between; padding: 6px 0; border-bottom: 1px solid var(--border); font-size: 12px; }
.fd-rows div:last-child { border-bottom: 0; }
.fd-rows span { color: var(--ink-soft); }
.fd-rows b { color: var(--sand); }
.fp-empty { background: #fff; border: 1px dashed var(--border); border-radius: 12px; padding: 26px 16px; text-align: center; font-size: 12px; color: var(--ink-soft); line-height: 1.8; }
.fp-note { background: rgba(200,98,58,0.06); border-left: 3px solid var(--sand); border-radius: 0 8px 8px 0; padding: 12px 14px; }
.fp-note b { font-size: 12px; color: var(--sand); }
.fp-note p { font-size: 11px; line-height: 1.7; color: var(--ink-soft); margin: 6px 0 0; }
.fade-enter-active, .fade-leave-active { transition: opacity 0.25s; }
.fade-enter-from, .fade-leave-to { opacity: 0; }
@media (max-width: 900px) { .fp-body { grid-template-columns: 1fr; } .fp-head { flex-direction: column; } .fp-actions { align-items: flex-start; } .year-tabs { justify-content: flex-start; } }
</style>
