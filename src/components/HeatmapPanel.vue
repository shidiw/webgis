<script setup lang="ts">
import { ref, onMounted, watch } from 'vue'
import Map from 'ol/Map'
import View from 'ol/View'
import TileLayer from 'ol/layer/Tile'
import VectorLayer from 'ol/layer/Vector'
import VectorSource from 'ol/source/Vector'
import XYZ from 'ol/source/XYZ'
import Feature from 'ol/Feature'
import Point from 'ol/geom/Point'
import { fromLonLat } from 'ol/proj'
import Overlay from 'ol/Overlay'
import { Style, Icon as IconStyle, Circle as CircleStyle, Fill, Stroke, Text } from 'ol/style'
import { api } from '../utils/api'

const mapEl = ref<HTMLElement | null>(null)
const popupEl = ref<HTMLElement | null>(null)
const month = ref('all')
const hour = ref('all')
const total = ref(0)
const datasetTotal = ref(1560)
const dataYear = ref(2026)
const bySpot = ref<{ name: string; cnt: number }[]>([])
const byHour = ref<{ hour: number; cnt: number }[]>([])
const byMonth = ref<{ month: number; cnt: number }[]>([])
const crossData = ref<Record<string, Record<string, number>>>({})
const spotRankAll = ref<string[]>([])
const loaded = ref(false)

type Spot = { name: string; cnt: number; lng: number; lat: number }

let map: Map | null = null
let popup: Overlay | null = null
let dotSource = new VectorSource()
let barSource = new VectorSource()
let dotLayer: VectorLayer<VectorSource> | null = null
let barLayer: VectorLayer<VectorSource> | null = null

const gaode = new XYZ({
  url: 'https://webrd0{1-4}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=7&x={x}&y={y}&z={z}',
  crossOrigin: 'anonymous', maxZoom: 18,
})

const months = [
  { v: 'all', l: '全年' },
  { v: '1', l: '1月' }, { v: '2', l: '2月' }, { v: '3', l: '3月' }, { v: '4', l: '4月' },
  { v: '5', l: '5月' }, { v: '6', l: '6月' }, { v: '7', l: '7月' }, { v: '8', l: '8月' },
  { v: '9', l: '9月' }, { v: '10', l: '10月' }, { v: '11', l: '11月' }, { v: '12', l: '12月' },
]

/* 三维柱状配色：按相对热度从青绿→黄→橙→深红 */
function heatColor(t: number): string {
  if (t > 0.78) return '#A3221E'
  if (t > 0.55) return '#D85A2A'
  if (t > 0.32) return '#E39B3C'
  if (t > 0.14) return '#C9A24B'
  return '#2E8B84'
}

/* 生成一根圆柱 SVG：椭圆顶 + 柱身 + 高光 + 落地阴影（时空柱改用圆柱） */
function barIcon(height: number, color: string) {
  const rx = 6, ry = 2.6                 // 圆柱半径 / 顶面椭圆半高
  const H = Math.round(height)
  const W = rx * 2 + 8
  const cx = W / 2
  const topY = ry + 1                    // 顶面中心
  const botY = topY + H                  // 柱身底
  const totalH = botY + ry + 2
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${totalH}" viewBox="0 0 ${W} ${totalH}">
    <ellipse cx="${cx}" cy="${botY + ry - 1}" rx="${rx + 2}" ry="2.6" fill="rgba(0,0,0,0.3)"/>
    <path d="M${cx - rx},${topY} L${cx - rx},${botY} A${rx},${ry} 0 0 0 ${cx + rx},${botY} L${cx + rx},${topY} Z" fill="${color}" stroke="#fff" stroke-width="1"/>
    <ellipse cx="${cx}" cy="${topY}" rx="${rx}" ry="${ry}" fill="#fff" opacity="0.6" stroke="#fff" stroke-width="0.9"/>
    <path d="M${cx - rx + 2},${topY + 6} L${cx - rx + 2},${botY - 3}" stroke="rgba(255,255,255,0.32)" stroke-width="1.4" stroke-linecap="round"/>
  </svg>`
  return new IconStyle({
    src: 'data:image/svg+xml;utf8,' + encodeURIComponent(svg),
    anchor: [0.5, 1],
    anchorXUnits: 'fraction', anchorYUnits: 'fraction',
  })
}

onMounted(async () => {
  if (!mapEl.value) return
  popup = new Overlay({ element: popupEl.value!, positioning: 'bottom-center', offset: [0, -8], stopEvent: false })
  dotLayer = new VectorLayer({ source: dotSource, zIndex: 1 })
  barLayer = new VectorLayer({ source: barSource, zIndex: 2 })
  map = new Map({
    target: mapEl.value,
    layers: [new TileLayer({ source: gaode }), dotLayer, barLayer],
    view: new View({ center: fromLonLat([94.55, 40.10]), zoom: 9, minZoom: 4, maxZoom: 16 }),
    overlays: [popup],
    controls: [],
  })
  map.on('pointermove', (e) => {
    if (e.dragging) return
    const f = map!.forEachFeatureAtPixel(e.pixel, (feat) => feat.get('bar') ? feat : null)
    if (f && popupEl.value) {
      popupEl.value.innerHTML = `<b>${f.get('name')}</b><br/>${dataYear.value} 年该时段到访 ${f.get('cnt')} 人 · 柱高=人次`
      popup!.setPosition(e.coordinate)
      popupEl.value.style.display = 'block'
    } else if (popupEl.value) popupEl.value.style.display = 'none'
  })
  api.track('view_chapter', 'heatmap_bars')
  await load()
})

async function load() {
  loaded.value = false
  try {
    const r = await api.travelVisits(month.value, hour.value)
    total.value = r.total
    datasetTotal.value = r.datasetTotal || 1560
    dataYear.value = r.year || 2026
    crossData.value = r.cross || {}
    spotRankAll.value = r.spotRankAll || []
    bySpot.value = r.bySpot
    byHour.value = r.byHour
    byMonth.value = r.byMonth || []

    // 1) 时空聚合：不管什么比例尺，每个景点位置只聚合成一根柱（不铺散点）。
    //    对应 PostGIS 的 ST_ClusterDBSCAN / 按景点 GROUP BY：同一景点所有访问记录归并为一个点，
    //    避免 1,560 个散点铺满地图造成"很多很乱"的观感。
    dotSource.clear()

    // 2) 时空柱：一根柱 = 一个景点在当前时段的游客到访人次；柱高随人次归一化。
    //    切换月份即切换时间切片，柱高随之变化，形成"时间—空间—频次"三维表达。
    barSource.clear()
    const spots = r.spots || []
    const maxCnt = Math.max(1, ...spots.map((s) => s.cnt))
    spots.forEach((s) => {
      const t = s.cnt / maxCnt
      const height = 30 + Math.pow(t, 0.85) * 72
      const f = new Feature({ geometry: new Point(fromLonLat([s.lng, s.lat])), name: s.name, cnt: s.cnt, bar: true })
      // 两段标注分开放：柱顶上方标人次（不写月份），点位旁只标地名。
      // 柱体从点位向上生长，故柱顶人次 offsetY 为负；地名在点位下方 offsetY 为正。各自 declutter 避让。
      f.setStyle([
        new Style({
          image: barIcon(height, heatColor(t)),
          text: new Text({
            text: `${s.cnt}人`, offsetY: -(height + 6), textAlign: 'center', textBaseline: 'bottom',
            font: '700 11px "Microsoft YaHei",sans-serif',
            fill: new Fill({ color: '#8A2E1B' }), stroke: new Stroke({ color: '#fff', width: 3.5 }),
            padding: [1, 3, 1, 3], declutterMode: 'declutter',
          }),
        }),
        new Style({
          text: new Text({
            text: s.name, offsetY: 9, textAlign: 'center', textBaseline: 'top',
            font: '700 11px "Microsoft YaHei",sans-serif',
            fill: new Fill({ color: '#2B1F18' }), stroke: new Stroke({ color: '#fff', width: 3.5 }),
            padding: [1, 3, 1, 3], declutterMode: 'declutter',
          }),
        }),
      ])
      barSource.addFeature(f)
    })

    // 3) 比例尺：聚焦敦煌核心景点群（去掉雅丹/榆林窟等极远点），把密集点位放大散开。
    //    否则全部散点 extent 过宽，核心区十几根柱会挤成一团看不清。
    const core = [
      fromLonLat([94.0, 39.90]),
      fromLonLat([94.95, 40.20]),
    ]
    const coreExtent: [number, number, number, number] = [core[0][0], core[0][1], core[1][0], core[1][1]]
    map?.getView().fit(coreExtent, {
      size: map?.getSize(),
      padding: [70, 55, 46, 55], // 上留柱高，四周收紧让核心区铺开
      duration: 600,
      maxZoom: 12,
    })

    loaded.value = true
  } catch { loaded.value = true }
}

watch([month], () => { load(); api.track('heatmap_filter', month.value) })

const maxSpot = () => Math.max(...bySpot.value.map((s) => s.cnt), 1)
const minMonth = () => Math.min(...byMonth.value.map((m) => m.cnt), 9999)
const maxMonth = () => Math.max(...byMonth.value.map((m) => m.cnt), 1)
function monthLevel(cnt: number) {
  const lo = minMonth(), hi = maxMonth()
  if (hi - lo < 1) return 0.5
  return (cnt - lo) / (hi - lo)
}
function monthHeight(cnt: number) { return 22 + monthLevel(cnt) * 78 }
function monthColor(cnt: number) {
  const t = monthLevel(cnt)
  if (t > 0.7) return '#C8623A'
  if (t > 0.45) return '#E39B3C'
  if (t > 0.22) return '#C9A24B'
  return '#2E8B84'
}
function spotColor(cnt: number) {
  const t = cnt / maxSpot()
  if (t > 0.75) return '#C8623A'
  if (t > 0.45) return '#E39B3C'
  return '#2E8B84'
}

/* 右侧卡片：开关按钮切换「第1页=热门景点排行」「第2页=月份×景点交叉人次表」 */
const chartOn = ref(false)
const crossMonths = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
function cellCnt(spot: string, m: number) { return crossData.value[spot]?.[String(m)] || 0 }
const crossMax = () => {
  let mx = 1
  for (const s of spotRankAll.value) for (const m of crossMonths) mx = Math.max(mx, cellCnt(s, m))
  return mx
}
function cellStyle(spot: string, m: number) {
  const c = cellCnt(spot, m)
  const t = c / crossMax()
  if (c === 0) return { background: 'var(--paper-2)', color: '#b9aa96' }
  const bg = t > 0.72 ? '#A3221E' : t > 0.5 ? '#D85A2A' : t > 0.3 ? '#E39B3C' : t > 0.15 ? '#C9A24B' : '#2E8B84'
  return { background: bg, color: '#fff' }
}
/** 每月最热景点（交叉表行尾小标注用） */
function topSpotOfMonth(m: number) {
  let best = '', c = 0
  for (const s of spotRankAll.value) { const v = cellCnt(s, m); if (v > c) { c = v; best = s } }
  return best
}
</script>

<template>
  <div class="heatmap-panel">
    <div class="hp-head">
      <div>
        <div class="hp-kicker">STEP 01 · 何时去</div>
        <h3>时空柱：读懂人流，选对时间</h3>
      </div>
    </div>

    <div class="hp-body">
      <div class="hp-map-wrap">
        <div ref="mapEl" class="hp-map" />
        <div ref="popupEl" class="hp-popup" style="display:none" />
        <div class="hp-filters">
          <div class="filter-row month-row">
            <span>月份</span>
            <button v-for="m in months" :key="m.v" :class="{ on: month === m.v }" @click="month = m.v">{{ m.l }}</button>
          </div>
        </div>
      </div>

      <div class="hp-side">
        <div class="hp-total">
          <div class="ht-num"><b>{{ datasetTotal.toLocaleString() }}</b><span>条 · {{ dataYear }} 年全年到访记录</span></div>
          <div class="ht-cur">当前时段 <b>{{ total }}</b> 人</div>
        </div>
        <div class="hp-chart">
          <div class="chart-title">
            <span>{{ chartOn ? '月份 × 景点 交叉人次表' : '热门景点 TOP' }}</span>
            <button class="chart-switch" :class="{ on: chartOn }" @click="chartOn = !chartOn" title="切换到交叉人次表">
              <i /><em>{{ chartOn ? '第二页' : '第一页' }}</em>
            </button>
          </div>
          <div v-if="!chartOn" class="chart-pane">
            <div v-for="s in bySpot.slice(0, 6)" :key="s.name" class="hbar">
              <span>{{ s.name }}</span>
              <div class="bt"><i :style="{ width: (s.cnt / maxSpot() * 100) + '%', background: spotColor(s.cnt) }" /></div>
              <b>{{ s.cnt }}</b>
            </div>
            <div class="chart-note">{{ dataYear }} 年全年，按景点聚合的到访人次排行</div>
          </div>
          <div v-else class="chart-pane">
            <div class="cross-wrap">
              <table class="cross-table">
                <thead>
                  <tr><th class="ct-name">景点＼月</th><th v-for="m in crossMonths" :key="m">{{ m }}</th></tr>
                </thead>
                <tbody>
                  <tr v-for="s in spotRankAll.slice(0, 6)" :key="s">
                    <th class="ct-name">{{ s }}</th>
                    <td v-for="m in crossMonths" :key="m" :style="cellStyle(s, m)" :title="`${s} · ${m}月 · ${cellCnt(s, m)}人`">{{ cellCnt(s, m) }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div class="chart-note">每格＝该景点该月到访人次，颜色越深越热；一眼看出「哪月谁最火」</div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.heatmap-panel { width: 100%; }
.hp-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 20px; }
.hp-kicker { font-size: 11px; letter-spacing: 3px; color: var(--sand); margin-bottom: 8px; font-weight: 600; }
.hp-head h3 { font-family: var(--serif); font-size: 24px; margin: 0 0 8px; }
.hp-head p { font-size: 13px; line-height: 1.7; color: var(--ink-soft); margin: 0; max-width: 620px; }
.hp-head em { color: var(--sand); font-style: normal; font-weight: 600; }
.hp-body { display: grid; grid-template-columns: 1.25fr 1fr; gap: 20px; margin-top: 20px; }
.hp-map-wrap { position: relative; }
.hp-map { height: 420px; border-radius: 12px; overflow: hidden; box-shadow: 0 12px 34px rgba(60,40,25,0.15); border: 3px solid #fff; }
.hp-map-badge { position: absolute; top: 12px; left: 12px; z-index: 3; background: rgba(30,22,17,0.78); color: #f0d9a8; font-size: 10px; padding: 6px 11px; border-radius: 14px; letter-spacing: 0.5px; }
.hp-map-badge i { display: inline-block; width: 7px; height: 7px; border-radius: 50%; background: var(--sand); margin-right: 5px; }
.hp-popup { position: absolute; z-index: 10; background: rgba(30,22,17,0.92); color: #f0d9a8; padding: 7px 11px; border-radius: 8px; font-size: 11px; line-height: 1.6; transform: translate(-50%, -100%); pointer-events: none; white-space: nowrap; }
.hp-popup b { color: #ffd98a; }
.hp-filters { margin-top: 4px; display: flex; flex-direction: column; gap: 8px; }
.filter-row { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.filter-row > span { font-size: 11px; color: var(--ink-soft); width: 32px; flex: none; }
.filter-row button { border: 1px solid var(--border); background: #fff; color: var(--ink-soft); border-radius: 14px; padding: 5px 11px; font-size: 11px; transition: all 0.2s; }
.filter-row button.on { background: var(--sand); color: #fff; border-color: var(--sand); }
.month-row { flex-wrap: nowrap; overflow-x: auto; gap: 4px; padding-bottom: 2px; }
.month-row::-webkit-scrollbar { height: 3px; }
.month-row::-webkit-scrollbar-thumb { background: var(--sand); border-radius: 2px; }
.month-row > span { width: auto; flex: none; margin-right: 2px; }
.month-row button { flex: none; padding: 5px 9px; font-size: 10px; }
.hp-side { display: flex; flex-direction: column; gap: 14px; }
.hp-total { background: linear-gradient(135deg, var(--sand), var(--sand-deep)); border-radius: 12px; padding: 14px 18px; color: #fff; display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.ht-num { display: flex; align-items: baseline; gap: 8px; }
.ht-num b { font-family: var(--serif); font-size: 32px; line-height: 1; }
.ht-num span { font-size: 11px; opacity: 0.92; }
.ht-cur { font-size: 11px; opacity: 0.92; white-space: nowrap; background: rgba(255,255,255,0.16); padding: 5px 10px; border-radius: 12px; }
.ht-cur b { font-size: 14px; }
.hp-chart { background: #fff; border: 1px solid var(--border); border-radius: 12px; padding: 14px 16px; }
.chart-title { font-size: 11px; font-weight: 600; color: var(--ink); margin-bottom: 12px; display: flex; justify-content: space-between; align-items: center; }
/* 开关按钮：关=第一页，开=第二页 */
.chart-switch { display: inline-flex; align-items: center; gap: 5px; border: 0; background: transparent; cursor: pointer; padding: 0; }
.chart-switch i { width: 30px; height: 16px; border-radius: 9px; background: var(--border); position: relative; transition: background 0.25s; flex: none; }
.chart-switch i::after { content: ''; position: absolute; top: 2px; left: 2px; width: 12px; height: 12px; border-radius: 50%; background: #fff; transition: transform 0.25s; box-shadow: 0 1px 3px rgba(0,0,0,0.25); }
.chart-switch.on i { background: var(--sand); }
.chart-switch.on i::after { transform: translateX(14px); }
.chart-switch em { font-style: normal; font-size: 10px; color: var(--ink-soft); }
.chart-pane { min-height: 150px; }
.chart-note { font-size: 10px; color: var(--ink-soft); line-height: 1.6; margin-top: 10px; padding-top: 8px; border-top: 1px dashed var(--border); }
/* 月份 × 景点 交叉人次表 */
.cross-wrap { overflow-x: auto; }
.cross-table { width: 100%; border-collapse: separate; border-spacing: 2px; font-size: 10px; text-align: center; }
.cross-table th { font-weight: 600; color: var(--ink-soft); font-size: 10px; padding: 2px 1px; }
.cross-table th.ct-name { text-align: left; white-space: nowrap; font-size: 10px; max-width: 62px; overflow: hidden; text-overflow: ellipsis; }
.cross-table td { padding: 4px 0; border-radius: 3px; font-weight: 700; cursor: default; transition: transform 0.15s; }
.cross-table td:hover { transform: scale(1.18); }
.hbar { display: flex; align-items: center; gap: 8px; font-size: 11px; margin-bottom: 7px; }
.hbar span { width: 74px; color: var(--ink-soft); flex: none; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.hbar .bt { flex: 1; height: 6px; background: var(--paper-2); border-radius: 3px; overflow: hidden; }
.hbar .bt i { display: block; height: 100%; background: var(--sand); border-radius: 3px; transition: width 0.5s; }
.hbar b { width: 24px; text-align: right; color: var(--sand); }
.hour-chart { display: flex; align-items: flex-end; gap: 6px; height: 128px; padding-top: 4px; }
.hcol { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; height: 100%; gap: 3px; }
.hval { font-size: 10px; color: var(--ink-soft); font-weight: 700; line-height: 1; }
.htrack { width: 100%; flex: 1; display: flex; align-items: flex-end; background: var(--paper-2); border-radius: 4px; overflow: hidden; }
.htrack i { width: 100%; border-radius: 4px 4px 0 0; min-height: 4px; transition: height 0.6s cubic-bezier(.2,.8,.2,1); }
.hcol span { font-size: 9px; color: var(--ink-soft); }
@media (max-width: 900px) { .hp-body { grid-template-columns: 1fr; } .hp-head { flex-direction: column; } }
</style>
