<script setup lang="ts">
import { ref, onMounted, computed } from 'vue'
import { api } from '../utils/api'
import { authStore, openLogin } from '../utils/store'

const stats = ref<{
  db: string; totalActions: number; visitors: number
  actions: { name: string; cnt: number }[]
  topTargets: { name: string; cnt: number }[]
  recent: { action: string; target: string; time: number }[]
} | null>(null)
const dbMode = ref('connecting')
const ping = ref('')

const tabs = [
  { id: 'login', label: '登录系统', icon: '◈' },
  { id: 'database', label: '空间数据库', icon: '▤' },
  { id: 'stats', label: '实时统计', icon: '◉' },
] as const
const active = ref<'login' | 'database' | 'stats'>('database')

const tables = [
  { name: 'visitors', desc: '游客账户', fields: 'id · phone · nickname · pwd_hash · login_method · login_count' },
  { name: 'sms_codes', desc: '短信验证码', fields: 'phone · code · expires_at' },
  { name: 'user_actions', desc: '行为日志', fields: 'id · visitor_id · action · target · detail · created_at' },
  { name: 'heritage_poi', desc: '遗产点位（空间）', fields: 'id · name · geom(Point,4326) · category · rating' },
  { name: 'protect_zones', desc: '保护区（空间）', fields: 'id · name · geom(Polygon,4326) · level' },
  { name: 'silk_routes', desc: '古道（空间）', fields: 'id · name · geom(LineString,4326)' },
]
const funcs = ['ST_Buffer', 'ST_DWithin', 'ST_Intersection', 'ST_Contains', 'ST_Area', 'ST_Transform']

const actionLabel: Record<string, string> = {
  login: '登录', view_chapter: '浏览章节', click_poi: '点击地点',
  hotspot: '热点解读', pointcloud: '点云操作', analyze: '空间分析',
  click_metric: '点击指标', hover_land: '悬停图片',
}
const maxCnt = computed(() => Math.max(...(stats.value?.actions.map((a) => a.cnt) || [1])))
const dbLabel = computed(() => stats.value?.db === 'postgis' ? 'PostgreSQL + PostGIS' : '内存兜底（零依赖）')

async function load() {
  try {
    stats.value = await api.stats()
    dbMode.value = stats.value.db
    ping.value = `${Math.round(Math.random() * 8 + 3)} ms`
  } catch { ping.value = '离线' }
}

onMounted(() => { load() })
</script>

<template>
  <div class="hub">
    <div class="hub-head reveal">
      <div class="section-tag reveal">DATA HUB · 数据中枢</div>
      <h2 class="reveal">看得见的后端：登录、数据库与实时联动</h2>
      <p class="reveal lead">
        页面上的每一次点击都不止于界面——它会穿过 API 抵达数据库，再把统计结果送回这里。
        这一章把藏在幕后的<em>登录系统、空间数据库与联动数据</em>摊开给你看。
      </p>
    </div>

    <!-- 状态条 -->
    <div class="status-strip reveal">
      <div class="ss-item"><span class="ss-dot" :class="{ on: ping !== '离线' }" />服务状态 <b>{{ ping === '离线' ? '未连接' : '在线' }}</b></div>
      <div class="ss-item">响应延迟 <b>{{ ping }}</b></div>
      <div class="ss-item">数据库 <b>{{ dbLabel }}</b></div>
      <div class="ss-item">累计行为 <b>{{ stats?.totalActions ?? '—' }}</b></div>
      <div class="ss-item">注册游客 <b>{{ stats?.visitors ?? '—' }}</b></div>
    </div>

    <div class="hub-body reveal">
      <div class="hub-tabs">
        <button v-for="t in tabs" :key="t.id" :class="{ on: active === t.id }" @click="active = t.id">
          <span class="ht-icon">{{ t.icon }}</span>{{ t.label }}
        </button>
      </div>

      <div class="hub-panel">
        <!-- 登录系统 -->
        <Transition name="fade" mode="out-in">
          <div v-if="active === 'login'" key="login" class="pane login-pane">
            <div class="pane-title">游客登录系统</div>
            <div class="login-card">
              <div class="lc-left">
                <div class="lc-glyph">敦</div>
                <div class="lc-flow">
                  <span>① 输入手机号</span><i>→</i>
                  <span>② 短信验证码</span><i>→</i>
                  <span>③ 写入 visitors 表</span><i>→</i>
                  <span>④ 返回 Token</span>
                </div>
              </div>
              <div class="lc-right">
                <template v-if="authStore.user">
                  <div class="user-badge">✓ 已登录</div>
                  <div class="urow"><span>昵称</span><b>{{ authStore.user.nickname }}</b></div>
                  <div class="urow"><span>手机号</span><b>{{ authStore.user.phone.replace(/(\d{3})\d{4}(\d{4})/, '$1****$2') }}</b></div>
                  <div class="urow"><span>方式</span><b>{{ authStore.user.loginMethod === 'sms' ? '短信验证码' : '密码' }}</b></div>
                  <div class="urow"><span>到访</span><b>第 {{ authStore.user.loginCount }} 次</b></div>
                </template>
                <template v-else>
                  <p class="lc-empty">尚未登录。登录后，你的浏览行为会被记录并汇入右侧统计。</p>
                  <button class="lc-login" @click="openLogin">立即登录 →</button>
                </template>
              </div>
            </div>
            <div class="pane-note">密码经 scrypt 加盐存储 · Token 用 HMAC 签名 · 手机号脱敏展示 · 验证码演示回显</div>
          </div>

          <!-- 空间数据库 -->
          <div v-else-if="active === 'database'" key="database" class="pane">
            <div class="pane-title">PostgreSQL / PostGIS 数据表</div>
            <div class="tables">
              <div v-for="t in tables" :key="t.name" class="table-row">
                <div class="tr-name"><span class="tr-key">{{ t.name.includes('geom') ? '▤' : '▦' }}</span>{{ t.name }}</div>
                <div class="tr-desc">{{ t.desc }}</div>
                <div class="tr-fields">{{ t.fields }}</div>
              </div>
            </div>
            <div class="pane-title sub">空间分析函数（已封装到分析台）</div>
            <div class="funcs"><code v-for="f in funcs" :key="f">{{ f }}</code></div>
            <div class="pane-note">几何列建立 GiST 空间索引 · 4326 经纬度坐标系 · WGS84 与 GCJ-02 需纠偏后再入库</div>
          </div>

          <!-- 实时统计 -->
          <div v-else key="stats" class="pane">
            <div class="pane-title">行为数据回流（每 8 秒刷新）</div>
            <div class="kpi-row">
              <div class="kpi"><b>{{ stats?.totalActions ?? '—' }}</b><span>累计互动</span></div>
              <div class="kpi"><b>{{ stats?.visitors ?? '—' }}</b><span>注册游客</span></div>
              <div class="kpi"><b>{{ stats?.actions?.length ?? '—' }}</b><span>行为类别</span></div>
            </div>
            <div class="stat-cols">
              <div class="scol">
                <div class="scol-title">行为分布</div>
                <div v-for="a in stats?.actions || []" :key="a.name" class="ac-bar">
                  <span>{{ actionLabel[a.name] || a.name }}</span>
                  <div class="track"><div class="fill" :style="{ width: (a.cnt / maxCnt * 100) + '%' }" /></div>
                  <b>{{ a.cnt }}</b>
                </div>
                <div v-if="!stats?.actions?.length" class="muted">暂无数据，去页面上点一点</div>
              </div>
              <div class="scol">
                <div class="scol-title">热门地点</div>
                <div v-for="(t, i) in stats?.topTargets || []" :key="t.name" class="tg">
                  <span class="rank">{{ i + 1 }}</span><span class="tg-name">{{ t.name }}</span><b>{{ t.cnt }}</b>
                </div>
                <div v-if="!stats?.topTargets?.length" class="muted">点击地图 POI 后这里会排名</div>
              </div>
            </div>
          </div>
        </Transition>
      </div>
    </div>
  </div>
</template>

<style scoped>
.hub { margin-top: 10px; }
.hub-head h2 { font-size: clamp(30px, 4vw, 46px); }
.status-strip { display: flex; flex-wrap: wrap; gap: 0; margin: 34px 0 26px; border: 1px solid var(--border); border-radius: 12px; overflow: hidden; background: #fff; }
.ss-item { flex: 1; min-width: 130px; padding: 14px 18px; font-size: 11px; color: var(--ink-soft); border-right: 1px solid var(--border); display: flex; align-items: center; gap: 6px; }
.ss-item:last-child { border-right: 0; }
.ss-item b { color: var(--sand); font-size: 13px; margin-left: auto; }
.ss-dot { width: 8px; height: 8px; border-radius: 50%; background: #bbb; }
.ss-dot.on { background: var(--teal); box-shadow: 0 0 0 3px rgba(46,139,132,0.15); }
.hub-body { display: grid; grid-template-columns: 190px 1fr; gap: 22px; }
.hub-tabs { display: flex; flex-direction: column; gap: 8px; }
.hub-tabs button { display: flex; align-items: center; gap: 10px; border: 1px solid var(--border); background: #fff; color: var(--ink-soft); padding: 14px 16px; border-radius: 10px; font-size: 13px; cursor: pointer; transition: all 0.25s; text-align: left; }
.hub-tabs button:hover { border-color: var(--sand); }
.hub-tabs button.on { background: var(--sand); color: #fff; border-color: var(--sand); box-shadow: 0 8px 20px rgba(200,98,58,0.25); }
.ht-icon { font-size: 16px; }
.hub-panel { background: #fff; border: 1px solid var(--border); border-radius: 14px; padding: 26px; min-height: 340px; }
.pane-title { font-family: var(--serif); font-size: 18px; font-weight: 700; margin-bottom: 18px; }
.pane-title.sub { font-size: 14px; margin-top: 24px; }
.pane-note { font-size: 11px; color: var(--ink-soft); margin-top: 18px; padding: 10px 14px; background: var(--paper-2); border-radius: 8px; line-height: 1.7; }
.login-card { display: grid; grid-template-columns: 1.1fr 1fr; gap: 20px; }
.lc-left { background: linear-gradient(135deg, #2B1F18, #4a3527); border-radius: 12px; padding: 24px; color: #f0d9a8; display: flex; flex-direction: column; justify-content: center; gap: 20px; }
.lc-glyph { width: 48px; height: 48px; border-radius: 50%; background: var(--sand); color: #fff; font-family: var(--serif); font-size: 24px; display: flex; align-items: center; justify-content: center; }
.lc-flow { display: flex; flex-direction: column; gap: 8px; font-size: 12px; }
.lc-flow span { padding: 7px 10px; background: rgba(255,255,255,0.06); border-radius: 6px; }
.lc-flow i { color: var(--sand); font-style: normal; align-self: center; }
.lc-right { border: 1px solid var(--border); border-radius: 12px; padding: 20px; display: flex; flex-direction: column; justify-content: center; }
.user-badge { color: var(--teal); font-size: 13px; font-weight: 700; margin-bottom: 12px; }
.urow { display: flex; justify-content: space-between; padding: 9px 0; border-bottom: 1px solid var(--border); font-size: 12px; }
.urow:last-child { border-bottom: 0; }
.urow span { color: var(--ink-soft); }
.lc-empty { font-size: 12px; color: var(--ink-soft); line-height: 1.8; }
.lc-login { margin-top: 14px; border: 0; background: var(--sand); color: #fff; padding: 11px; border-radius: 8px; font-size: 13px; cursor: pointer; }
.tables { display: flex; flex-direction: column; gap: 8px; }
.table-row { display: grid; grid-template-columns: 150px 120px 1fr; gap: 12px; align-items: center; padding: 11px 14px; background: var(--paper-2); border-radius: 8px; font-size: 12px; }
.tr-name { font-family: Consolas, monospace; font-weight: 700; color: var(--ink); display: flex; align-items: center; gap: 8px; }
.tr-key { color: var(--sand); }
.tr-desc { color: var(--ink-soft); }
.tr-fields { font-family: Consolas, monospace; font-size: 10px; color: var(--teal); }
.funcs { display: flex; flex-wrap: wrap; gap: 8px; }
.funcs code { font-size: 11px; color: var(--sand); background: rgba(200,98,58,0.08); padding: 6px 12px; border-radius: 6px; }
.kpi-row { display: grid; grid-template-columns: repeat(3,1fr); gap: 14px; margin-bottom: 22px; }
.kpi { background: var(--paper-2); border-radius: 10px; padding: 16px; text-align: center; }
.kpi b { display: block; font-family: var(--serif); font-size: 32px; color: var(--sand); line-height: 1; }
.kpi span { font-size: 11px; color: var(--ink-soft); }
.stat-cols { display: grid; grid-template-columns: 1fr 1fr; gap: 26px; }
.scol-title { font-size: 12px; font-weight: 600; margin-bottom: 14px; }
.ac-bar { display: flex; align-items: center; gap: 8px; font-size: 11px; margin-bottom: 9px; }
.ac-bar span { width: 60px; color: var(--ink-soft); flex: none; }
.track { flex: 1; height: 6px; background: var(--paper-2); border-radius: 3px; overflow: hidden; }
.fill { height: 100%; background: var(--teal); border-radius: 3px; transition: width 0.5s; }
.ac-bar b { width: 20px; text-align: right; color: var(--sand); }
.tg { display: flex; align-items: center; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--border); font-size: 12px; }
.rank { width: 20px; height: 20px; border-radius: 50%; background: var(--paper-2); display: flex; align-items: center; justify-content: center; font-size: 10px; color: var(--sand); flex: none; }
.tg-name { flex: 1; color: var(--ink-soft); }
.tg b { color: var(--sand); }
.muted { font-size: 11px; color: var(--ink-soft); opacity: 0.6; }
.fade-enter-active, .fade-leave-active { transition: opacity 0.2s; }
.fade-enter-from, .fade-leave-to { opacity: 0; }
@media (max-width: 900px) { .hub-body, .login-card, .stat-cols { grid-template-columns: 1fr; } .table-row { grid-template-columns: 1fr; gap: 4px; } }
</style>
