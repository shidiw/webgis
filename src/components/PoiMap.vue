<script setup lang="ts">
import { ref, onMounted, onUnmounted, watch, nextTick } from 'vue'
import Map from 'ol/Map'
import View from 'ol/View'
import TileLayer from 'ol/layer/Tile'
import VectorLayer from 'ol/layer/Vector'
import VectorSource from 'ol/source/Vector'
import XYZ from 'ol/source/XYZ'
import Feature from 'ol/Feature'
import Point from 'ol/geom/Point'
import LineString from 'ol/geom/LineString'
import Polygon from 'ol/geom/Polygon'
import { fromLonLat, toLonLat } from 'ol/proj'
import { Style, Icon, Fill, Stroke, Text } from 'ol/style'
import CircleStyle from 'ol/style/Circle'
import GeoJSON from 'ol/format/GeoJSON'
import ScaleLine from 'ol/control/ScaleLine'
import Zoom from 'ol/control/Zoom'
import Rotate from 'ol/control/Rotate'
import FullScreen from 'ol/control/FullScreen'
import { defaults } from 'ol/control/defaults'
import { pois, typeMeta, silkRoutes, MAP_CENTER, MAP_ZOOM, type Poi } from '../utils/dunhuang'
import { api } from '../utils/api'

type Covered = { name: string; type: string; lng: number; lat: number; distance_m: number }
const props = defineProps<{ bufferGeojson?: unknown | null; covered?: Covered[] }>()
const emit = defineEmits<{ (e: 'select', poi: Poi): void }>()

const mapEl = ref<HTMLElement | null>(null)
const popupEl = ref<HTMLElement | null>(null)
const activePo = ref<Poi | null>(null)
const popupPos = ref({ left: 0, top: 0 })   // 弹窗像素位置（定点位右侧）
const cursorCoord = ref('')
const currentLayer = ref<'vec' | 'sat'>('vec')
const filterType = ref<string>('all')
const showRoutes = ref(true)

// 高德瓦片（GCJ-02，国内直连，无需科学上网）
const gaodeVec = new XYZ({
  url: 'https://webrd0{1-4}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=7&x={x}&y={y}&z={z}',
  crossOrigin: 'anonymous', maxZoom: 18,
})
const gaodeSat = new XYZ({
  url: 'https://webst0{1-4}.is.autonavi.com/appmaptile?style=6&x={x}&y={y}&z={z}',
  crossOrigin: 'anonymous', maxZoom: 18,
})
const gaodeLabel = new XYZ({
  url: 'https://wprd0{1-4}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x={x}&y={y}&z={z}',
  crossOrigin: 'anonymous', maxZoom: 18,
})

let map: Map | null = null
let resizeObs: ResizeObserver | null = null
let didInitialFit = false
let baseLayer: TileLayer<XYZ> | null = null
let vectorLayer: VectorLayer<VectorSource> | null = null
let routeLayer: VectorLayer<VectorSource> | null = null
let bufferLayer: VectorLayer<VectorSource> | null = null
let coverLayer: VectorLayer<VectorSource> | null = null

function makeMarkerStyle(poi: Poi, active = false) {
  const color = typeMeta[poi.type].color
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${active ? 52 : 40}" height="${active ? 52 : 40}" viewBox="0 0 40 40">
    <circle cx="20" cy="20" r="${active ? 17 : 13}" fill="${color}" opacity="0.2"/>
    <circle cx="20" cy="20" r="${active ? 11 : 9}" fill="${color}" stroke="#fff" stroke-width="2.5"/>
    <circle cx="20" cy="20" r="3.5" fill="#fff"/>
  </svg>`
  return new Style({
    image: new Icon({ src: 'data:image/svg+xml;utf8,' + encodeURIComponent(svg), anchor: [0.5, 0.5], scale: 1 }),
    text: new Text({
      text: poi.name,
      offsetY: 19,
      font: '600 11px "Microsoft YaHei", sans-serif',
      fill: new Fill({ color: '#2B1F18' }),
      stroke: new Stroke({ color: '#fff', width: 3 }),
    }),
    zIndex: active ? 20 : 1,
  })
}

function makeRouteStyle(color: string) {
  // 实线 + 柔光双层描边：外圈半透明宽线做光晕，内圈实线做主体，取代原来的虚线
  return [
    new Style({ stroke: new Stroke({ color: color + '44', width: 8 }) }),
    new Style({ stroke: new Stroke({ color, width: 2.6 }) }),
  ]
}

onMounted(() => {
  if (!mapEl.value) return

  const vectorSource = new VectorSource()
  pois.forEach((poi) => {
    const f = new Feature({ geometry: new Point(fromLonLat([poi.lng, poi.lat])), poi })
    f.setStyle(makeMarkerStyle(poi))
    vectorSource.addFeature(f)
  })
  vectorLayer = new VectorLayer({ source: vectorSource, declutter: true })

  const routeSource = new VectorSource()
  silkRoutes.forEach((r) => {
    const f = new Feature({ geometry: new LineString(r.points.map((p) => fromLonLat(p))), name: r.name })
    f.setStyle(makeRouteStyle(r.color))
    routeSource.addFeature(f)
  })
  routeLayer = new VectorLayer({ source: routeSource })

  bufferLayer = new VectorLayer({
    source: new VectorSource(),
    style: new Style({
      fill: new Fill({ color: 'rgba(200,98,58,0.25)' }),
      stroke: new Stroke({ color: '#C8623A', width: 2.5, lineDash: [8, 6] }),
    }),
  })
  coverLayer = new VectorLayer({ source: new VectorSource() })

  baseLayer = new TileLayer({ source: gaodeVec })

  map = new Map({
    target: mapEl.value,
    layers: [baseLayer, new TileLayer({ source: gaodeLabel }), bufferLayer, coverLayer, routeLayer, vectorLayer],
    view: new View({ center: fromLonLat(MAP_CENTER), zoom: MAP_ZOOM, minZoom: 4, maxZoom: 18 }),
    // OpenLayers 原生控件：缩放 / 旋转指北针 / 全屏 / 比例尺（体现地图控件能力）
    controls: defaults({ attribution: false, rotate: false, zoom: false }).extend([
      new Zoom(),
      new Rotate(),
      new FullScreen(),
      new ScaleLine({ units: 'metric', bar: true, steps: 2, text: true, minWidth: 90 }),
    ]),
  })

  map.on('pointermove', (e) => {
    const [lng, lat] = toLonLat(e.coordinate)
    cursorCoord.value = `${lat.toFixed(3)}°N  ${lng.toFixed(3)}°E`
  })
  // 弹窗跟随点位：每次渲染重算屏幕位置，放到点位右侧（地图移动/缩放时也跟着走）
  map.on('postrender', updatePopupPos)
  map.on('singleclick', (e) => {
    let hit: Poi | null = null
    map?.forEachFeatureAtPixel(e.pixel, (f) => {
      const p = (f as Feature).get('poi') as Poi
      if (p) hit = p
    })
    if (hit) focusPoi(hit)
    else closePopup()
  })
  // 初始视野自动框住全部 POI：容器尺寸稳定后 fit 一次全图（章节隐藏时尺寸为 0，需等可见）
  resizeObs = new ResizeObserver(() => {
    if (didInitialFit || !map || !mapEl.value) return
    const size = map.getSize()
    if (!size || size[0] < 50 || size[1] < 50) return
    map.updateSize()
    didInitialFit = true
    fitAllPois()
  })
  resizeObs.observe(mapEl.value)
  nextTick(() => setTimeout(fitAllPois, 120))
  window.addEventListener('keydown', onKeydown)
})

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape') resetView()
}

// 让地图视野框住全部要素点（左右留出侧栏空间，避免点被面板压住）
function fitAllPois() {
  if (!map || !vectorLayer) return
  const src = vectorLayer.getSource()
  if (!src) return
  const extent = src.getExtent()
  if (!extent || !extent.every(Number.isFinite)) return
  closePopup()
  map.getView().fit(extent, {
    size: map.getSize(),
    // padding 顺序 [上, 右, 下, 左]：左侧分析面板约占 226px，把留白放到左边，
    // 让点位落在「面板右侧可视区」的中心，右侧不再空一大片。
    padding: [70, 60, 70, 240],
    duration: 700,
    maxZoom: 11,
  })
}

// 回到全图：复位到初始视角、关闭弹窗、恢复所有点位样式
function resetView() {
  filterType.value = 'all'
  applyFilter()
  showRoutes.value = true
  toggleRoutes()
  fitAllPois()
  api.track('map_reset')
}

/** 把弹窗定位到被选点位的右侧（空间不足时翻到左侧），随地图渲染实时更新 */
function updatePopupPos() {
  if (!map || !activePo.value) return
  const px = map.getPixelFromCoordinate(fromLonLat([activePo.value.lng, activePo.value.lat]))
  if (!px) return
  const size = map.getSize()
  if (!size) return
  const PW = 260, GAP = 22, PH = 230
  let left = px[0] + GAP
  if (left + PW > size[0] - 12) left = px[0] - GAP - PW   // 右侧放不下 → 翻到左侧
  if (left < 12) left = 12
  let top = px[1] - 40
  top = Math.max(70, Math.min(top, size[1] - PH))
  popupPos.value = { left, top }
}

function focusPoi(poi: Poi) {
  activePo.value = poi
  updatePopupPos()
  emit('select', poi)
  api.track('click_poi', poi.name, { type: poi.type })
  if (!map) return
  const coord = fromLonLat([poi.lng, poi.lat])
  map.getView().animate({ center: coord, zoom: Math.max(map.getView().getZoom() ?? 10, 12), duration: 800 })
  vectorLayer?.getSource()?.getFeatures().forEach((f) => {
    const p = f.get('poi') as Poi
    f.setStyle(makeMarkerStyle(p, p.id === poi.id))
  })
}

function closePopup() {
  activePo.value = null
  vectorLayer?.getSource()?.getFeatures().forEach((f) => f.setStyle(makeMarkerStyle(f.get('poi') as Poi)))
}

function setLayer(kind: 'vec' | 'sat') {
  currentLayer.value = kind
  if (!map || !baseLayer) return
  baseLayer.setSource(kind === 'vec' ? gaodeVec : gaodeSat)
}

function applyFilter() {
  vectorLayer?.getSource()?.getFeatures().forEach((f) => {
    const p = f.get('poi') as Poi
    const show = filterType.value === 'all' || p.type === filterType.value
    f.setStyle(show ? makeMarkerStyle(p, activePo.value?.id === p.id) : new Style({}))
  })
  if (activePo.value && filterType.value !== 'all' && activePo.value.type !== filterType.value) closePopup()
}

function toggleRoutes() {
  if (routeLayer) routeLayer.setVisible(showRoutes.value)
}

// 前端要素分类配色（与 SpatialLab 一致）
const coverColor: Record<string, string> = {
  '保护边界': '#C8623A', '生态敏感': '#2E8B84', '服务设施': '#B08442',
  '文化设施': '#7A5C9E', '交通设施': '#5A8FB0', '科研机构': '#C9A24B',
  '商业配套': '#A8452F', '遗产点': '#C8623A',
}
function renderCovered(list: Covered[] | undefined) {
  if (!coverLayer) return
  const src = coverLayer.getSource()!
  src.clear()
  coverLayer.setStyle((f) => new Style({
    image: new CircleStyle({
      radius: 6,
      fill: new Fill({ color: f.get('color') as string }),
      stroke: new Stroke({ color: '#fff', width: 1.6 }),
    }),
    text: new Text({ text: f.get('name'), offsetY: 15, font: '10px sans-serif', fill: new Fill({ color: '#5A4738' }) }),
  }))
  ;(list || []).forEach((c) => {
    src.addFeature(new Feature({
      geometry: new Point(fromLonLat([c.lng, c.lat])),
      name: c.name,
      color: coverColor[c.type] || '#B08442',
    }))
  })
}

// 后端返回的缓冲区几何 → 渲染到地图
watch(() => props.bufferGeojson, (gj) => {
  if (!bufferLayer) return
  const source = bufferLayer.getSource()!
  source.clear()
  if (gj) {
    const feats = new GeoJSON().readFeatures(gj as Parameters<GeoJSON['readFeatures']>[0], {
      dataProjection: 'EPSG:4326',
      featureProjection: 'EPSG:3857',
    })
    source.addFeatures(feats)
    if (feats[0]) map?.getView().fit(source.getExtent()!, { padding: [60, 60, 60, 60], duration: 700 })
  } else {
    renderCovered([])
  }
})
// 被覆盖要素 → 地图同步标注
watch(() => props.covered, (list) => renderCovered(list))

defineExpose({ focusPoi, setLayer, resetView, fitAllPois })

onUnmounted(() => {
  window.removeEventListener('keydown', onKeydown)
  resizeObs?.disconnect()
  resizeObs = null
  map?.setTarget(undefined)
  map = null
})
</script>

<template>
  <div class="map-wrap">
    <div ref="mapEl" class="map-canvas" />

    <!-- 图层切换 + 回到全图 -->
    <div class="layer-switch">
      <button :class="{ on: currentLayer === 'vec' }" @click="setLayer('vec')">矢量</button>
      <button :class="{ on: currentLayer === 'sat' }" @click="setLayer('sat')">影像</button>
      <span class="ls-divider" />
      <button class="ls-reset" title="回到全图（Esc）" @click="resetView">⤢ 全图</button>
    </div>

    <!-- 类型筛选 + 统计 -->
    <div class="map-side">
      <div class="side-title">遗产分布 <span>SPATIAL ANALYSIS</span></div>
      <div class="filter-row">
        <button :class="{ on: filterType === 'all' }" @click="filterType = 'all'; applyFilter()">全部 {{ pois.length }}</button>
        <button v-for="(meta, key) in typeMeta" :key="key" :class="{ on: filterType === key }" @click="filterType = key; applyFilter()">
          {{ meta.label }} {{ pois.filter(p => p.type === key).length }}
        </button>
      </div>
      <div class="bar-chart">
        <div v-for="(meta, key) in typeMeta" :key="key" class="bar-row">
          <span class="bar-label">{{ meta.label }}</span>
          <div class="bar-track"><div class="bar-fill" :style="{ width: (pois.filter(p => p.type === key).length / pois.length * 100) + '%', background: meta.color }" /></div>
          <span class="bar-num">{{ pois.filter(p => p.type === key).length }}</span>
        </div>
      </div>
      <label class="route-toggle"><input type="checkbox" v-model="showRoutes" @change="toggleRoutes" /> 显示丝路古道连线</label>
      <div class="poi-scroll">
        <button v-for="p in pois.filter(x => filterType === 'all' || x.type === filterType)" :key="p.id"
          class="poi-item" :class="{ active: activePo?.id === p.id }" @mouseenter="focusPoi(p)" @click="focusPoi(p)">
          <span class="poi-dot" :style="{ background: typeMeta[p.type].color }" />
          <span class="poi-name">{{ p.name }}</span>
          <span class="poi-rating">★ {{ p.rating }}</span>
        </button>
      </div>
    </div>

    <!-- 实时坐标（GCJ-02） -->
    <div class="coord-tool">
      <div class="ct-title">实时坐标 <span>鼠标位置 · GCJ-02</span></div>
      <div class="ct-live">{{ cursorCoord || '40.0379°N  94.8042°E' }}</div>
    </div>

    <div ref="popupEl" class="map-popup" :class="{ show: activePo }" :style="{ left: popupPos.left + 'px', top: popupPos.top + 'px' }">
      <template v-if="activePo">
        <div class="popup-tag">{{ activePo.tag }}</div>
        <div class="popup-title">{{ activePo.name }}</div>
        <div class="popup-en">{{ activePo.en }}</div>
        <div class="popup-desc">{{ activePo.desc }}</div>
        <div class="popup-rating">★ {{ activePo.rating }} · {{ typeMeta[activePo.type].label }}</div>
      </template>
    </div>
  </div>
</template>

<style>
/* OpenLayers 原生控件主题化（全局，控件由 ol 动态生成，scoped 无法命中） */
.map-canvas .ol-control { position: absolute; }
.map-canvas .ol-control button {
  background: rgba(28,24,20,0.82); color: #f0d9a8; border: 1px solid rgba(232,184,122,0.25);
  border-radius: 6px; width: 28px; height: 28px; font-size: 17px; cursor: pointer;
}
.map-canvas .ol-control button:hover { background: rgba(200,98,58,0.9); color: #fff; }
.map-canvas .ol-zoom { top: 16px; right: 16px; display: flex; flex-direction: column; gap: 3px; }
.map-canvas .ol-rotate { top: 92px; right: 16px; }
.map-canvas .ol-full-screen { top: 130px; right: 16px; }
.map-canvas .ol-scale-bar { bottom: 12px; left: 50%; transform: translateX(-50%); }
.map-canvas .ol-scale-bar .ol-scale-step-marker { background: #f0d9a8; }
.map-canvas .ol-scale-bar .ol-scale-text { color: #f0d9a8; font-size: 10px; text-shadow: 0 1px 3px rgba(0,0,0,0.8); }
.map-canvas .ol-scale-bar .ol-scale-singlebar { border-color: #f0d9a8; }
</style>
<style scoped>
.map-wrap { position: relative; width: 100%; height: 100%; overflow: hidden; }
.map-canvas { width: 100%; height: 100%; }
.layer-switch {
  position: absolute; top: 16px; right: 16px; z-index: 5;
  display: flex; gap: 4px; padding: 4px; background: rgba(28,24,20,0.72); border-radius: 10px; backdrop-filter: blur(8px);
}
.layer-switch button { border: 0; background: transparent; color: #e8dcc8; cursor: pointer; padding: 7px 14px; border-radius: 7px; font-size: 12px; transition: all 0.25s; }
.layer-switch button.on { background: #C8623A; color: #fff; }
.layer-switch .ls-divider { width: 1px; align-self: stretch; background: rgba(255,255,255,0.18); margin: 2px 2px; }
.layer-switch button.ls-reset { color: #f0d9a8; font-weight: 600; }
.layer-switch button.ls-reset:hover { background: #C8623A; color: #fff; }
.map-side {
  position: absolute; top: 16px; left: 16px; z-index: 5; width: 210px;
  background: rgba(28,24,20,0.8); backdrop-filter: blur(10px); border: 1px solid rgba(255,255,255,0.08);
  border-radius: 12px; padding: 14px; color: #efe4d2;
}
.side-title { font-size: 13px; font-weight: 700; margin-bottom: 10px; }
.side-title span { font-size: 8px; opacity: 0.45; letter-spacing: 1px; margin-left: 5px; }
.filter-row { display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 12px; }
.filter-row button { border: 1px solid rgba(255,255,255,0.12); background: transparent; color: #d8c4a0; font-size: 10px; padding: 4px 8px; border-radius: 12px; cursor: pointer; }
.filter-row button.on { background: #C8623A; color: #fff; border-color: #C8623A; }
.bar-chart { display: flex; flex-direction: column; gap: 7px; padding-bottom: 10px; border-bottom: 1px solid rgba(255,255,255,0.1); }
.bar-row { display: flex; align-items: center; gap: 7px; font-size: 10px; }
.bar-label { width: 26px; opacity: 0.8; }
.bar-track { flex: 1; height: 6px; background: rgba(255,255,255,0.1); border-radius: 3px; overflow: hidden; }
.bar-fill { height: 100%; border-radius: 3px; transition: width 0.5s; }
.bar-num { width: 14px; text-align: right; opacity: 0.7; }
.route-toggle { display: flex; align-items: center; gap: 6px; font-size: 10px; margin: 10px 0; color: #c9b596; cursor: pointer; }
.poi-scroll { max-height: 190px; overflow-y: auto; display: flex; flex-direction: column; gap: 5px; padding-right: 2px; }
.poi-scroll::-webkit-scrollbar { width: 4px; }
.poi-scroll::-webkit-scrollbar-thumb { background: rgba(200,98,58,0.6); border-radius: 2px; }
.poi-item { display: flex; align-items: center; gap: 8px; width: 100%; padding: 7px 9px; border: 1px solid rgba(255,255,255,0.08); background: rgba(255,255,255,0.03); border-radius: 7px; color: #efe4d2; cursor: pointer; text-align: left; transition: all 0.2s; }
.poi-item:hover, .poi-item.active { background: rgba(200,98,58,0.85); border-color: #fff; transform: translateX(4px); }
.poi-dot { width: 8px; height: 8px; border-radius: 50%; flex: none; }
.poi-name { font-size: 11px; flex: 1; }
.poi-rating { font-size: 9px; color: #e8b04b; }
.coord-tool {
  position: absolute; bottom: 14px; right: 16px; z-index: 5; width: 230px;
  background: rgba(28,24,20,0.82); backdrop-filter: blur(10px); border: 1px solid rgba(232,184,122,0.25);
  border-radius: 12px; padding: 12px 14px; color: #efe4d2;
}
.ct-title { font-size: 12px; font-weight: 700; color: #f0d9a8; margin-bottom: 8px; }
.ct-title span { font-size: 8px; opacity: 0.5; letter-spacing: 1px; margin-left: 5px; }
.ct-live { font-size: 14px; color: #E8B87A; font-family: Consolas, monospace; letter-spacing: 0.5px; white-space: nowrap; }
/* POI 介绍固定在地图右侧，不遮挡点位与地图主体 */
.map-popup { position: absolute; left: 0; top: 96px; z-index: 6; width: 260px; box-sizing: border-box; background: rgba(30,25,20,0.96); backdrop-filter: blur(12px); border: 1px solid rgba(200,98,58,0.6); border-radius: 12px; padding: 16px; color: #efe4d2; box-shadow: 0 12px 40px rgba(0,0,0,0.45); opacity: 0; transform: translateX(8px); transition: opacity 0.28s, transform 0.28s; pointer-events: none; }
.map-popup.show { opacity: 1; transform: translateX(0); pointer-events: auto; }
.popup-tag { display: inline-block; font-size: 10px; color: #fff; background: #C8623A; padding: 2px 8px; border-radius: 20px; margin-bottom: 8px; }
.popup-title { font-size: 18px; font-weight: 700; }
.popup-en { font-size: 10px; opacity: 0.55; margin-top: 2px; letter-spacing: 0.5px; }
.popup-desc { font-size: 11px; line-height: 1.7; margin-top: 10px; opacity: 0.85; }
.popup-rating { font-size: 11px; color: #e8b04b; margin-top: 10px; }
@media (max-width: 768px) { .map-side { width: 170px; } .coord-tool { display: none; } }
</style>
