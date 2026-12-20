<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import Map from 'ol/Map'
import View from 'ol/View'
import TileLayer from 'ol/layer/Tile'
import VectorLayer from 'ol/layer/Vector'
import VectorSource from 'ol/source/Vector'
import XYZ from 'ol/source/XYZ'
import Feature from 'ol/Feature'
import Point from 'ol/geom/Point'
import Circle from 'ol/geom/Circle'
import { fromLonLat } from 'ol/proj'
import { Style, Fill, Stroke, Text, Circle as CircleStyle } from 'ol/style'
import { api } from '../utils/api'
import { pois as heritage } from '../utils/dunhuang'

const emit = defineEmits<{
  (e: 'buffer', geojson: unknown): void
  (e: 'covered', list: Covered[]): void
  (e: 'result', text: string): void
}>()

const selected = ref('mogao')
const radius = ref(3000)
const tab = ref<'buffer' | 'within' | 'overlay' | 'topology'>('buffer')
const loading = ref(false)
const result = ref('')
const rows = ref<{ a: string; b: string; c?: string }[]>([])
type Covered = { name: string; type: string; lng: number; lat: number; distance_m: number }
const covered = ref<Covered[]>([])

/** 四种分析对应的现实业务场景（真实需求，不是术语） */
const biz: Record<string, { title: string; scene: string; fn: string; example: string }> = {
  buffer: {
    title: '划定影响范围',
    scene: '文物保护要划出建设控制地带，商业选址要看门店覆盖的人群——本质是"画一个圈，然后看清圈里到底有什么"。',
    fn: 'ST_Buffer：以点位为圆心生成指定半径的影响范围',
    example: '例：以莫高窟为圆心画 3 km 控制带，查看圈内有哪些保护边界、游客设施和生态敏感区。',
  },
  within: {
    title: '查找周边配套',
    scene: '找"附近 3 公里的医院、学校、充电站"，地图 App 的"附近"功能就是邻域查询。',
    fn: 'ST_DWithin：按真实球面距离筛选半径内的要素',
    example: '例：查询游客中心周边 3 km 内的服务设施、文化遗产与交通配套。',
  },
  overlay: {
    title: '选址合规审查',
    scene: '拟建工程是否压占生态保护红线？规划地块与保护区叠加，一算便知冲突面积。',
    fn: 'ST_Intersection / ST_Area：求两个面的交集并统计覆盖比例',
    example: '例：判断一处拟开发地块与莫高窟核心保护区的重叠面积。',
  },
  topology: {
    title: '空间关系核查',
    scene: '这条古道是否穿过保护区？这个遗产点属于哪个片区？地图判读背后的空间关系判定。',
    fn: 'ST_Contains / ST_Intersects / ST_Disjoint：判定要素间的拓扑关系',
    example: '例：核查丝路古道是否穿越生态保护区、遗产点是否落在核心区内。',
  },
}

const typeColor: Record<string, string> = {
  '保护边界': '#C8623A', '生态敏感': '#2E8B84', '服务设施': '#B08442',
  '文化设施': '#7A5C9E', '交通设施': '#5A8FB0', '科研机构': '#C9A24B', '商业配套': '#A8452F',
  '遗产点': '#C8623A',
}

/* ---------- 右侧真实地图底图（高德瓦片）+ 缓冲圆 + 覆盖要素标注 ---------- */
const mapEl = ref<HTMLElement | null>(null)
let map: Map | null = null
let analysisLayer: VectorLayer<VectorSource> | null = null
const gaode = new XYZ({
  url: 'https://webrd0{1-4}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=7&x={x}&y={y}&z={z}',
  crossOrigin: 'anonymous', maxZoom: 18,
})

function renderAnalysis() {
  if (!map || !analysisLayer) return
  const src = analysisLayer.getSource()!
  src.clear()
  const site = heritage.find((s) => s.id === selected.value)
  if (!site) return
  const center = fromLonLat([site.lng, site.lat])
  // 缓冲圆：OpenLayers 投影单位是米
  const circle = new Feature({
    geometry: new Circle(center, radius.value),
    kind: 'buffer',
  })
  circle.setStyle(new Style({
    fill: new Fill({ color: 'rgba(200,98,58,0.16)' }),
    stroke: new Stroke({ color: '#C8623A', width: 2, lineDash: [8, 6] }),
  }))
  src.addFeature(circle)
  // 中心点位
  const centerMark = new Feature({ geometry: new Point(center), kind: 'center' })
  centerMark.setStyle(new Style({
    image: new CircleStyle({ radius: 7, fill: new Fill({ color: '#2B1F18' }), stroke: new Stroke({ color: '#fff', width: 2 }) }),
    text: new Text({ text: site.name, offsetY: 18, font: 'bold 13px serif', fill: new Fill({ color: '#2B1F18' }), stroke: new Stroke({ color: '#fff', width: 3 }) }),
  }))
  src.addFeature(centerMark)
  // 覆盖要素：按真实经纬度标注 + 名称
  covered.value.forEach((c) => {
    const color = typeColor[c.type] || '#B08442'
    const f = new Feature({ geometry: new Point(fromLonLat([c.lng, c.lat])), kind: 'covered' })
    f.setStyle(new Style({
      image: new CircleStyle({ radius: 6, fill: new Fill({ color }), stroke: new Stroke({ color: '#fff', width: 2 }) }),
      text: new Text({ text: c.name, offsetY: 15, font: '11px sans-serif', fill: new Fill({ color: '#3a2a1e' }), stroke: new Stroke({ color: '#fff', width: 3 }) }),
    }))
    src.addFeature(f)
  })

  // 视野精确框住整个缓冲圆 + 中心点 + 覆盖要素，保证圆圈完整可见、一个不落
  map.updateSize()
  const view = map!.getView()
  const fitExtent = new Circle(center, radius.value * 1.35).getExtent()
  // 把所有覆盖要素的坐标并入视野，确保圈内要素都显示出来
  covered.value.forEach((c) => {
    const [x, y] = fromLonLat([c.lng, c.lat])
    fitExtent[0] = Math.min(fitExtent[0], x); fitExtent[1] = Math.min(fitExtent[1], y)
    fitExtent[2] = Math.max(fitExtent[2], x); fitExtent[3] = Math.max(fitExtent[3], y)
  })
  view.fit(fitExtent, { size: map.getSize(), padding: [20, 20, 20, 20], duration: 400 })
}

onMounted(() => {
  // declutter 自动避让文字标注，避免多个地名挤在一起重叠
  analysisLayer = new VectorLayer({ source: new VectorSource(), declutter: true })
  map = new Map({
    target: mapEl.value!,
    layers: [new TileLayer({ source: gaode }), analysisLayer],
    view: new View({ center: fromLonLat([94.8042, 40.0379]), zoom: 12 }),
    controls: [],
  })
  api.track('view_chapter', 'spatial-lab')
})
// 暴露初始化方法：切到本视图、容器尺寸就绪后再自动跑一次分析
function ensureReady() {
  map?.updateSize()
  if (map && !result.value && !loading.value) run()
}
defineExpose({ ensureReady })
onUnmounted(() => { map?.setTarget(undefined); map = null })
watch([selected, radius, covered], () => { renderAnalysis(); map?.updateSize() }, { deep: true })

async function run() {
  loading.value = true
  result.value = ''
  rows.value = []
  covered.value = []
  api.track('analyze', selected.value, { type: tab.value, radius: radius.value })
  try {
    if (tab.value === 'buffer') {
      const r = await api.buffer(selected.value, radius.value)
      emit('buffer', r.geojson)
      emit('covered', r.covered)
      covered.value = r.covered
      const parts = Object.entries(r.byType).map(([k, v]) => `${k} ${v} 处`).join('、')
      result.value = `以「${r.site}」为圆心、半径 ${(r.radius / 1000).toFixed(1)} km 的影响范围内，共覆盖 ${r.coveredCount} 处现实要素${parts ? '：' + parts : ''}。这就是"画圈看覆盖"的实际结果。`
      rows.value = r.covered.map((c) => ({ a: c.name, b: c.type, c: `${(c.distance_m / 1000).toFixed(2)} km` }))
    } else if (tab.value === 'within') {
      const site = heritage.find((s) => s.id === selected.value)!
      const r = await api.within(site.lng, site.lat, radius.value)
      covered.value = r.data
      emit('covered', r.data)
      result.value = `半径 ${(radius.value / 1000).toFixed(1)} km 内查得 ${r.count} 处关联要素——相当于地图"附近"检索，可直接用于配套设施盘点。`
      rows.value = r.data.map((d: any) => ({ a: d.name, b: d.type, c: `${(d.distance_m / 1000).toFixed(2)} km` }))
    } else if (tab.value === 'overlay') {
      const r = await api.overlay(selected.value, radius.value)
      rows.value = r.results.map((d: any) => ({ a: d.zone, b: d.level, c: `${d.coveragePct}% · ${d.overlapKm2} km²` }))
      result.value = r.results.length
        ? '影响范围与保护区相交，已算出各自被覆盖的比例——可直接用于选址合规审查。'
        : '该半径下未与保护区相交，说明选址落在保护区之外。'
    } else {
      const r = await api.topology(selected.value)
      rows.value = r.relations.map((d: any) => ({ a: d.feature, b: d.type, c: d.relation }))
      result.value = `「${r.site}」与各空间要素的拓扑关系——用于核查从属、穿越与相邻关系。`
    }
    emit('result', result.value)
  } catch (e: any) { result.value = `分析失败：${e.message}（后端未启动？）` }
  finally { loading.value = false }
}

function clearBuffer() { emit('buffer', null); emit('covered', []); result.value = ''; rows.value = []; covered.value = [] }

onMounted(() => api.track('view_chapter', 'spatial-lab'))
</script>

<template>
  <div class="lab">
    <div class="lab-head">
      <div class="biz-question">
        <span class="bq-tag">一个真实的决策问题</span>
        <p>敦煌要在莫高窟周边规划一条<em>建设控制带</em>：圈定范围后，里面有哪些保护遗迹、游客设施与生态敏感区必须避让？——这就是文物保护部门每天要回答的问题。</p>
      </div>
      <p class="lab-intro">选点位、定半径、执行分析。请求发往后端，由 PostGIS 空间函数处理，直接告诉你<em>圈里究竟覆盖了哪些现实要素</em>：</p>
    </div>
    <div class="lab-body reveal">
      <div class="lab-controls">
        <label>分析点位</label>
        <select v-model="selected">
          <option v-for="s in heritage" :key="s.id" :value="s.id">{{ s.name }}</option>
        </select>
        <label>分析半径 <b>{{ (radius / 1000).toFixed(1) }} km</b></label>
        <input type="range" min="500" max="20000" step="500" v-model.number="radius" />
        <label class="tabs-label">分析类型</label>
        <div class="tabs">
          <button v-for="t in (['buffer','within','overlay','topology'] as const)" :key="t" :class="{ on: tab === t }" @click="tab = t; clearBuffer()">
            {{ { buffer: '划定范围', within: '附近检索', overlay: '合规审查', topology: '关系核查' }[t] }}
          </button>
        </div>
        <div class="biz-card">
          <div class="biz-title">{{ biz[tab].title }}</div>
          <p>{{ biz[tab].scene }}</p>
          <p class="biz-example">{{ biz[tab].example }}</p>
          <code>{{ biz[tab].fn }}</code>
        </div>
        <button class="run" :disabled="loading" @click="run">{{ loading ? '分析中…' : '▶ 执行空间分析' }}</button>
        <button class="clear" @click="clearBuffer">清除图层</button>
      </div>

      <div class="lab-output">
        <div class="out-status">
          <span class="dot" :class="{ busy: loading }" />
          {{ loading ? '后端处理中…' : covered.length ? `分析完成 · 命中 ${covered.length} 处要素` : '等待指令' }}
        </div>

        <!-- 右侧真实地图底图：高德瓦片 + 缓冲范围 + 覆盖要素名称标注 -->
        <div class="viz-box">
          <div ref="mapEl" class="viz-map" />
          <div class="viz-badge">高德瓦片底图 · 缓冲半径 {{ (radius/1000).toFixed(1) }} km · 覆盖 {{ covered.length }} 处</div>
        </div>

        <p v-if="result" class="result-text">{{ result }}</p>
        <div v-if="rows.length" class="rows">
          <div v-for="(r, i) in rows" :key="i" class="row">
            <b class="row-a">{{ r.a }}</b><span class="row-b">{{ r.b }}</span><b class="row-c">{{ r.c }}</b>
          </div>
        </div>
        <div v-if="!result && !rows.length" class="empty">设置参数后点击「执行空间分析」<br />地图高亮 · 右侧出图 · 列出圈内真实要素</div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.lab { height: 100%; display: flex; flex-direction: column; padding: 18px 20px; background: #fff; }
.lab-head { flex: none; }
.lab-intro { font-size: 12.5px; max-width: 820px; line-height: 1.7; margin: 10px 0 0; color: var(--ink-soft); }
.lab-intro em { color: var(--sand); font-style: normal; font-weight: 600; }
.biz-question { background: linear-gradient(135deg, rgba(200,98,58,0.10), rgba(46,139,132,0.08)); border: 1px solid rgba(200,98,58,0.22); border-radius: 10px; padding: 12px 16px; }
.bq-tag { display: inline-block; font-size: 10px; font-weight: 700; letter-spacing: 1px; color: #fff; background: var(--sand); padding: 3px 10px; border-radius: 20px; margin-bottom: 7px; }
.biz-question p { font-size: 12.5px; line-height: 1.65; margin: 0; color: var(--ink); }
.biz-question em { color: var(--sand-deep); font-style: normal; font-weight: 700; }
.lab-body { display: grid; grid-template-columns: 300px 1fr; gap: 18px; margin-top: 14px; flex: 1 1 auto; min-height: 0; }
.lab-controls { background: var(--paper-2); border-radius: 14px; padding: 16px; border: 1px solid var(--border); overflow-y: auto; }
.lab-controls label { display: block; font-size: 12px; color: var(--ink-soft); margin: 0 0 7px; }
.lab-controls label b { color: var(--sand); }
.lab-controls select { width: 100%; padding: 9px 11px; border-radius: 8px; border: 1px solid var(--border); background: #fff; font-size: 13px; margin-bottom: 16px; color: var(--ink); }
.lab-controls input[type=range] { width: 100%; accent-color: var(--sand); margin-bottom: 16px; }
.tabs-label { margin-top: 2px !important; }
.tabs { display: grid; grid-template-columns: repeat(4,1fr); gap: 4px; margin-bottom: 14px; }
.tabs button { border: 1px solid var(--border); background: #fff; color: var(--ink-soft); padding: 8px 2px; border-radius: 7px; font-size: 10px; cursor: pointer; }
.tabs button.on { background: var(--sand); color: #fff; border-color: var(--sand); }
.biz-card { background: #fff; border: 1px solid var(--border); border-radius: 10px; padding: 12px 14px; margin-bottom: 14px; }
.biz-title { font-family: var(--serif); font-size: 14px; font-weight: 700; color: var(--sand); margin-bottom: 6px; }
.biz-card p { font-size: 11px; line-height: 1.7; color: var(--ink-soft); margin: 0 0 8px; }
.biz-card .biz-example { color: var(--teal); background: rgba(46,139,132,0.07); padding: 7px 9px; border-radius: 6px; }
.biz-card code { display: block; font-size: 10px; color: var(--sand-deep); background: rgba(200,98,58,0.07); padding: 5px 8px; border-radius: 5px; }
.run, .clear { width: 100%; padding: 11px; border: 0; border-radius: 8px; font-size: 13px; cursor: pointer; }
.run { background: var(--sand); color: #fff; margin-bottom: 8px; }
.run:disabled { opacity: 0.6; }
.clear { background: transparent; color: var(--ink-soft); border: 1px solid var(--border); }
.lab-output { background: #fff; border: 1px solid var(--border); border-radius: 14px; padding: 14px; min-height: 0; display: flex; flex-direction: column; overflow-y: auto; }
.out-status { display: flex; align-items: center; gap: 8px; font-size: 11px; color: var(--ink-soft); letter-spacing: 1px; flex: none; }
.out-status .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--teal); }
.out-status .dot.busy { background: var(--sand); animation: blink 0.8s infinite; }
@keyframes blink { 50% { opacity: 0.3; } }
.viz-box { position: relative; margin-top: 12px; border: 1px solid var(--border); border-radius: 12px; overflow: hidden; background: #e9e2d6; flex: 1 1 auto; min-height: 220px; }
.viz-map { width: 100%; height: 100%; min-height: 220px; }
.viz-badge { position: absolute; top: 10px; left: 10px; z-index: 2; background: rgba(43,31,24,0.82); color: #FFF4E2; font-size: 10px; letter-spacing: 0.5px; padding: 6px 11px; border-radius: 16px; backdrop-filter: blur(4px); }
.result-text { font-size: 12px; line-height: 1.7; margin: 10px 0 0; color: var(--ink); flex: none; }
.rows { margin-top: 8px; display: grid; grid-template-columns: 1fr 1fr; gap: 6px; max-height: 132px; overflow-y: auto; flex: none; }
.row { display: grid; grid-template-columns: 1fr auto auto; align-items: center; gap: 8px; padding: 7px 10px; background: var(--paper-2); border-radius: 7px; font-size: 11px; }
.row-a { color: var(--ink); font-weight: 600; }
.row-b { color: var(--ink-soft); font-size: 10px; }
.row-c { color: var(--sand); font-size: 10px; }
.empty { margin-top: 20px; text-align: center; font-size: 12px; color: var(--ink-soft); line-height: 1.9; opacity: 0.6; }
@media (max-width: 900px) { .lab-body { grid-template-columns: 1fr; } .rows { grid-template-columns: 1fr; } }
</style>
