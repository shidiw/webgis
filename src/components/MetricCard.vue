<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { api } from '../utils/api'

const props = defineProps<{
  metricKey: string
  value: string
  unit: string
  label: string
  dark?: boolean
}>()

const open = ref(false)
const loading = ref(false)
const data = ref<{ label: string; note: string; breakdown: { name: string; value: number }[] } | null>(null)

async function toggle() {
  if (open.value) { open.value = false; return }
  open.value = true
  if (data.value) return
  loading.value = true
  try { data.value = await api.metric(props.metricKey) }
  catch { data.value = { label: props.label, note: '后端未启动，暂无法加载明细。', breakdown: [] } }
  finally { loading.value = false }
  api.track('click_metric', props.metricKey)
}
const max = () => Math.max(...(data.value?.breakdown.map((b) => b.value) || [1]))

/* 数字滚动动画：进入视口后从 0 递增到目标值，吸引浏览者注意 */
const progress = ref(0)
const shown = computed(() => {
  // 带单位后缀（如 4.5万/1987）不做逐帧，直接淡入；纯数字滚动
  if (!/^\d+$/.test(props.value)) return props.value
  return String(Math.round(Number(props.value) * progress.value))
})
onMounted(() => {
  if (!/^\d+$/.test(props.value)) { progress.value = 1; return }
  const t0 = performance.now(), dur = 1100
  const tick = (now: number) => {
    const p = Math.min(1, (now - t0) / dur)
    progress.value = 1 - Math.pow(1 - p, 3)   // easeOutCubic
    if (p < 1) requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
})
</script>

<template>
  <div class="metric-wrap">
    <button class="metric" :class="{ dark, active: open }" @click="toggle">
      <b>{{ shown }}<small>{{ unit }}</small></b>
      <span>{{ label }}</span>
      <i class="pulse" :class="{ idle: !open }">↗</i>
      <em v-if="!open" class="click-hint">点击查看明细</em>
    </button>
    <Transition name="pop">
      <div v-if="open" class="pop" :class="{ dark }">
        <div class="pop-head">
          <span>{{ data?.label || label }}</span>
          <button @click="open = false">×</button>
        </div>
        <div v-if="loading" class="loading">从数据库读取明细…</div>
        <template v-else-if="data">
          <div class="bars">
            <div v-for="b in data.breakdown" :key="b.name" class="bar">
              <span class="bn">{{ b.name }}</span>
              <div class="bt"><div class="bf" :style="{ width: (b.value / max() * 100) + '%' }" /></div>
              <span class="bv">{{ b.value }}</span>
            </div>
          </div>
          <p class="note">{{ data.note }}</p>
        </template>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.metric-wrap { position: relative; }
.metric { position: relative; border: 0; background: none; padding: 0; text-align: left; cursor: pointer; color: var(--ink); }
.metric b { display: block; font-family: var(--serif); font-size: 40px; color: var(--sand); line-height: 1; transition: transform 0.3s; }
.metric b small { font-size: 14px; margin-left: 2px; }
.metric span { font-size: 12px; color: var(--ink-soft); letter-spacing: 1px; }
.metric .pulse { position: absolute; top: -4px; right: -14px; font-size: 12px; font-style: normal; color: var(--sand); opacity: 0; transition: all 0.3s; }
.metric:hover b, .metric.active b { transform: translateY(-3px); }
.metric:hover .pulse, .metric.active .pulse { opacity: 1; }
/* 未点击时常驻的呼吸提示，让浏览者一眼知道这些数字可点 */
.metric .pulse.idle { opacity: 1; top: -2px; right: -10px; animation: pulseFloat 1.8s ease-in-out infinite; }
.click-hint { position: absolute; left: 0; bottom: -16px; font-size: 9px; font-style: normal; white-space: nowrap; color: var(--sand); opacity: 0.85; letter-spacing: 0.5px; animation: hintBreath 2s ease-in-out infinite; }
.metric.dark .click-hint { color: var(--gold-light); }
@keyframes pulseFloat { 0%,100% { transform: translate(0,0); } 50% { transform: translate(2px,-3px); } }
@keyframes hintBreath { 0%,100% { opacity: 0.45; } 50% { opacity: 1; } }
.metric.dark b { color: var(--gold); }
.metric.dark span { color: #c9b596; }
.pop { position: absolute; bottom: calc(100% + 14px); left: 0; width: 260px; z-index: 30; background: #fff; border: 1px solid var(--border); border-radius: 12px; padding: 16px; box-shadow: 0 18px 50px rgba(60,40,25,0.22); }
.pop.dark { background: #2a1e17; border-color: rgba(232,184,122,0.3); }
.pop::after { content: ''; position: absolute; bottom: -7px; left: 24px; width: 12px; height: 12px; background: #fff; border-right: 1px solid var(--border); border-bottom: 1px solid var(--border); transform: rotate(45deg); }
.pop.dark::after { background: #2a1e17; border-color: rgba(232,184,122,0.3); }
.pop-head { display: flex; justify-content: space-between; align-items: center; font-size: 13px; font-weight: 700; margin-bottom: 12px; }
.pop-head button { border: 0; background: none; font-size: 18px; cursor: pointer; color: var(--ink-soft); line-height: 1; }
.pop.dark .pop-head, .pop.dark .bn, .pop.dark .bv { color: var(--gold-light); }
.loading { font-size: 12px; color: var(--ink-soft); }
.bars { display: flex; flex-direction: column; gap: 7px; }
.bar { display: flex; align-items: center; gap: 7px; font-size: 10px; }
.bn { width: 62px; flex: none; color: var(--ink-soft); }
.bt { flex: 1; height: 6px; background: rgba(90,71,56,0.1); border-radius: 3px; overflow: hidden; }
.bf { height: 100%; background: var(--sand); border-radius: 3px; transition: width 0.5s; }
.bv { width: 26px; text-align: right; font-weight: 600; }
.note { font-size: 10px; color: var(--ink-soft); margin: 12px 0 0; line-height: 1.6; opacity: 0.8; }
.pop-enter-active, .pop-leave-active { transition: opacity 0.2s, transform 0.2s; }
.pop-enter-from, .pop-leave-to { opacity: 0; transform: translateY(8px); }
</style>
