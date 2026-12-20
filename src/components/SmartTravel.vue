<script setup lang="ts">
import { ref, onMounted } from 'vue'
import HeatmapPanel from './HeatmapPanel.vue'
import FlightMap from './FlightMap.vue'
import VRExperience from './VRExperience.vue'
import RoutePlanner from './RoutePlanner.vue'
import { api } from '../utils/api'

const steps = [
  { id: 0, no: '01', label: '何时去', sub: '游客热力图', icon: '◉' },
  { id: 1, no: '02', label: '怎么去', sub: '客流航线图', icon: '✈' },
  { id: 2, no: '03', label: '看什么', sub: 'VR 虚拟游览', icon: '◈' },
  { id: 3, no: '04', label: '住哪吃', sub: '路网与选址', icon: '◇' },
] as const
const active = ref(0)
const meta = ref({ visits: 0, flights: 0, originCities: 0, roadNodes: 0 })

// 每步之间的递进话术：把四个场景串成一条完整的旅行决策链
const bridges = [
  { to: 1, text: '知道了什么时候人少，接下来就要解决怎么去。我们把全国客源到敦煌的航线做成飞线图，帮你规划行程。' },
  { to: 2, text: '路线定好了，到了之后看什么？用 VR 三维场景提前游览，让你足不出户身临其境。' },
  { to: 3, text: '游览结束，还要找住宿和餐饮。最后一步用路网分析和空间选址，帮你把住哪、吃哪也一次算清。' },
]

function go(i: number) {
  active.value = i
  api.track('smart_travel_step', steps[i].label)
}
function next() {
  if (active.value < 3) go(active.value + 1)
}

onMounted(() => {
  api.travelMeta().then((m) => { meta.value = m }).catch(() => {})
})
</script>

<template>
  <div class="smart-travel">
    <div class="st-intro reveal">
      <div class="section-tag">SMART TRAVEL · 智慧旅游</div>
      <h2 class="reveal">把空间分析，变成一次完整的旅行决策</h2>
    </div>

    <!-- 步骤导航 -->
    <div class="st-steps reveal">
      <button
        v-for="s in steps"
        :key="s.id"
        class="st-step"
        :class="{ on: active === s.id, done: active > s.id }"
        @click="go(s.id)"
      >
        <span class="st-icon">{{ s.icon }}</span>
        <span class="st-text"><b>{{ s.no }} · {{ s.label }}</b><small>{{ s.sub }}</small></span>
      </button>
    </div>

    <!-- 递进衔接条 -->
    <div v-if="active > 0" class="st-bridge reveal">
      <span class="sb-line" />
      <p>{{ bridges[active - 1].text }}</p>
    </div>

    <!-- 场景内容 -->
    <div class="st-stage reveal">
      <Transition name="slide" mode="out-in">
        <HeatmapPanel v-if="active === 0" key="h" />
        <FlightMap v-else-if="active === 1" key="f" />
        <VRExperience v-else-if="active === 2" key="v" />
        <RoutePlanner v-else key="r" />
      </Transition>
    </div>

  </div>
</template>

<style scoped>
.smart-travel { width: 100%; }
.st-intro h2 { font-size: clamp(28px, 3.6vw, 44px); }
.st-intro em { color: var(--sand); font-style: normal; font-weight: 600; }
.st-steps { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin: 28px 0 22px; }
.st-step { display: flex; align-items: center; gap: 12px; border: 1px solid var(--border); background: #fff; border-radius: 12px; padding: 14px 16px; text-align: left; transition: all 0.3s; cursor: none; }
.st-step:hover { border-color: var(--sand); transform: translateY(-3px); }
.st-step.on { background: var(--sand); color: #fff; border-color: var(--sand); box-shadow: 0 10px 26px rgba(200,98,58,0.28); }
.st-step.done { background: rgba(46,139,132,0.08); border-color: var(--teal); }
.st-icon { font-size: 22px; flex: none; }
.st-text { display: flex; flex-direction: column; gap: 2px; }
.st-text b { font-size: 13px; }
.st-text small { font-size: 10px; opacity: 0.75; }
.st-bridge { display: flex; align-items: center; gap: 14px; background: rgba(232,184,122,0.12); border-radius: 10px; padding: 12px 16px; margin-bottom: 20px; }
.sb-line { width: 3px; align-self: stretch; background: var(--gold); border-radius: 2px; flex: none; }
.st-bridge p { margin: 0; font-size: 12px; line-height: 1.7; color: var(--ink-soft); flex: 1; white-space: nowrap; }
.st-bridge button { flex: none; border: 1px solid var(--gold); color: var(--sand-deep); background: #fff; border-radius: 16px; padding: 5px 12px; font-size: 11px; cursor: none; }
.st-stage { min-height: 460px; }
.st-next { display: flex; justify-content: center; margin-top: 26px; }
.st-next button { display: inline-flex; align-items: center; gap: 12px; border: 1px solid var(--teal); color: var(--teal); background: rgba(46,139,132,0.06); border-radius: 30px; padding: 12px 26px; font-size: 14px; letter-spacing: 1px; cursor: none; transition: all 0.3s; }
.st-next button:hover { background: var(--teal); color: #fff; transform: translateY(-2px); }
.st-next button span { transition: transform 0.3s; }
.st-next button:hover span { transform: translateX(4px); }
.st-end { font-size: 13px; color: var(--teal); letter-spacing: 1px; }
.slide-enter-active, .slide-leave-active { transition: opacity 0.3s, transform 0.3s; }
.slide-enter-from { opacity: 0; transform: translateX(24px); }
.slide-leave-to { opacity: 0; transform: translateX(-24px); }
@media (max-width: 900px) { .st-steps { grid-template-columns: 1fr 1fr; } }
</style>
