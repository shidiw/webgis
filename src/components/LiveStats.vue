<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue'
import { api } from '../utils/api'

const stats = ref<{
  db: string; totalActions: number; visitors: number
  actions: { name: string; cnt: number }[]
  topTargets: { name: string; cnt: number }[]
  recent: { action: string; target: string; time: number }[]
} | null>(null)
const error = ref('')
let timer = 0

const actionLabel: Record<string, string> = {
  login: '登录', view_chapter: '浏览章节', click_poi: '点击地点',
  hotspot: '热点解读', pointcloud: '点云操作', analyze: '空间分析', click_metric: '点击指标',
}

async function load() {
  try { stats.value = await api.stats(); error.value = '' }
  catch { error.value = '后端未启动，统计面板暂不可用' }
}
function timeAgo(t: number) {
  const s = Math.floor((Date.now() - t) / 1000)
  if (s < 60) return `${s} 秒前`
  if (s < 3600) return `${Math.floor(s/60)} 分钟前`
  return `${Math.floor(s/3600)} 小时前`
}
const maxCnt = () => Math.max(...(stats.value?.actions.map((a) => a.cnt) || [1]))

onMounted(() => { load(); timer = window.setInterval(load, 8000) })
onUnmounted(() => window.clearInterval(timer))
</script>

<template>
  <div class="live">
    <div class="live-head">
      <div class="section-tag reveal">LIVE DATA · 联动数据</div>
      <h3 class="reveal">你的每一次互动，都在回流</h3>
      <p class="reveal">这个面板的数据来自后端 API。前端点击、登录、分析等行为上报入库后，聚合统计在这里实时呈现。</p>
    </div>
    <div class="live-grid reveal">
      <div class="kpi">
        <div class="kpi-item"><b>{{ stats?.totalActions ?? '—' }}</b><span>累计互动</span></div>
        <div class="kpi-item"><b>{{ stats?.visitors ?? '—' }}</b><span>注册游客</span></div>
        <div class="kpi-item"><b>{{ stats?.db === 'postgis' ? 'PG' : 'MEM' }}</b><span>数据库模式</span></div>
      </div>
      <div class="actions">
        <div class="col-title">行为分布</div>
        <div v-for="a in stats?.actions || []" :key="a.name" class="ac-bar">
          <span>{{ actionLabel[a.name] || a.name }}</span>
          <div class="track"><div class="fill" :style="{ width: (a.cnt / maxCnt() * 100) + '%' }" /></div>
          <b>{{ a.cnt }}</b>
        </div>
        <div v-if="!stats?.actions?.length" class="muted">暂无数据，去页面上点一点吧</div>
      </div>
      <div class="targets">
        <div class="col-title">热门地点</div>
        <div v-for="(t, i) in stats?.topTargets || []" :key="t.name" class="tg">
          <span class="rank">{{ i + 1 }}</span><span class="tg-name">{{ t.name }}</span><b>{{ t.cnt }}</b>
        </div>
        <div v-if="!stats?.topTargets?.length" class="muted">点击地图 POI 后会在这里排名</div>
      </div>
    </div>
    <p v-if="error" class="err">{{ error }}</p>
  </div>
</template>

<style scoped>
.live { margin-top: 70px; padding-top: 46px; border-top: 1px solid var(--border); }
.live-head h3 { font-family: var(--serif); font-size: 26px; margin: 0 0 10px; }
.live-head p { font-size: 13px; line-height: 1.8; max-width: 680px; }
.live-grid { display: grid; grid-template-columns: 1fr 1.2fr 1fr; gap: 20px; margin-top: 26px; }
.kpi, .actions, .targets { background: #fff; border: 1px solid var(--border); border-radius: 14px; padding: 22px; }
.kpi { display: flex; flex-direction: column; justify-content: space-around; }
.kpi-item b { display: block; font-family: var(--serif); font-size: 38px; color: var(--sand); line-height: 1; }
.kpi-item span { font-size: 12px; color: var(--ink-soft); }
.col-title { font-size: 12px; font-weight: 600; color: var(--ink); margin-bottom: 16px; }
.ac-bar { display: flex; align-items: center; gap: 8px; font-size: 11px; margin-bottom: 9px; }
.ac-bar span { width: 62px; color: var(--ink-soft); flex: none; }
.track { flex: 1; height: 6px; background: var(--paper-2); border-radius: 3px; overflow: hidden; }
.fill { height: 100%; background: var(--teal); border-radius: 3px; transition: width 0.5s; }
.ac-bar b { width: 20px; text-align: right; color: var(--sand); }
.tg { display: flex; align-items: center; gap: 10px; padding: 8px 0; border-bottom: 1px solid var(--border); font-size: 12px; }
.tg:last-child { border-bottom: 0; }
.rank { width: 20px; height: 20px; border-radius: 50%; background: var(--paper-2); display: flex; align-items: center; justify-content: center; font-size: 10px; color: var(--sand); flex: none; }
.tg-name { flex: 1; color: var(--ink-soft); }
.tg b { color: var(--sand); }
.muted { font-size: 11px; color: var(--ink-soft); opacity: 0.6; line-height: 1.8; }
.err { font-size: 11px; color: #c0392b; margin-top: 12px; }
@media (max-width: 900px) { .live-grid { grid-template-columns: 1fr; } }
</style>
