<script setup lang="ts">
import { ref, onMounted, watch } from 'vue'
import { api } from '../utils/api'
import { authStore, openLogin, closeLogin, setUser } from '../utils/store'
import type { ApiUser } from '../utils/api'

const emit = defineEmits<{ (e: 'enter'): void; (e: 'login-enter'): void }>()
const leaving = ref(false)
const dbMode = ref('connecting')
const pendingLogin = ref(false)

onMounted(() => {
  api.health().then((h) => { dbMode.value = h.db; authStore.dbMode = h.db }).catch(() => { dbMode.value = 'offline' })
  api.me().then((r) => { if (r.user) setUser(r.user as ApiUser) }).catch(() => {})
})

// 登录后自动进入主站（登录弹窗已在 App 层全局挂载）
watch(() => authStore.user, (u) => {
  if (u && pendingLogin.value) {
    pendingLogin.value = false
    authStore.loginOpen = false
    leaving.value = true
    api.track('login', u.phone, { method: u.loginMethod || 'sms' })
    setTimeout(() => emit('login-enter'), 620)
  }
})

function enter() {
  // 访客进入：确保清掉登录弹窗与待登录状态，避免弹窗残留在主站
  pendingLogin.value = false
  closeLogin()
  leaving.value = true
  api.track('view_chapter', 'splash_enter')
  setTimeout(() => emit('enter'), 620)
}

function startLogin() {
  pendingLogin.value = true
  openLogin()
}
</script>

<template>
  <Transition name="splash" appear>
    <div v-if="!leaving" class="splash">
      <div class="sp-bg" /><div class="sp-stars" /><div class="sp-vignette" />
      <div class="sp-inner">
        <div class="sp-kicker">DIGITAL DUNHUANG · 数字敦煌</div>
        <div class="sp-seal">敦</div>
        <h1 class="sp-title"><span>千年石窟</span><span class="sp-title-sub">的空间重生</span></h1>
        <p class="sp-desc">一段从历史走进洞窟、从二维瓦片走向三维重建的空间旅程</p>

        <div class="sp-actions">
          <button v-if="authStore.user" class="sp-primary" @click="enter">
            <span>欢迎回来，{{ authStore.user.nickname }}</span><span class="sp-arrow">→</span>
          </button>
          <template v-else>
            <button class="sp-primary" @click="startLogin">
              <span>登录并开始漫游</span><span class="sp-arrow">→</span>
            </button>
            <button class="sp-ghost" @click="enter">以访客身份直接进入，无需登录</button>
          </template>
        </div>

        <div class="sp-meta">
          <span><i class="sp-dot" :class="{ on: dbMode !== 'offline' }" />{{ dbMode === 'postgis' ? 'PostGIS 已连接' : dbMode === 'memory' ? '服务已就绪' : '离线模式' }}</span>
          <span>Vue 3 · Three.js · OpenLayers · PostGIS</span>
        </div>
      </div>
      <div class="sp-foot">© 2026 · 一个 GIS 学生的空间叙事实验</div>
    </div>
  </Transition>
</template>

<style scoped>
.splash { position: fixed; inset: 0; z-index: 1000; display: flex; align-items: center; justify-content: center; overflow: hidden; }
.sp-bg { position: absolute; inset: 0; background: url('/images/dunhuang-cover.webp') center / cover no-repeat; transform: scale(1.05); animation: slowZoom 20s ease-in-out infinite alternate; }
.sp-stars { position: absolute; inset: 0; background-image: radial-gradient(2px 2px at 15% 25%, rgba(255,235,190,0.8) 50%, transparent), radial-gradient(1.5px 1.5px at 78% 18%, rgba(255,235,190,0.7) 50%, transparent), radial-gradient(2px 2px at 62% 62%, rgba(255,235,190,0.6) 50%, transparent), radial-gradient(1px 1px at 35% 75%, rgba(255,235,190,0.7) 50%, transparent); animation: twinkle 4s ease-in-out infinite alternate; }
.sp-vignette { position: absolute; inset: 0; background: radial-gradient(ellipse at center, rgba(20,12,8,0.35) 0%, rgba(20,12,8,0.88) 100%); }
@keyframes slowZoom { from { transform: scale(1.05); } to { transform: scale(1.16); } }
@keyframes twinkle { from { opacity: 0.4; } to { opacity: 1; } }
.sp-inner { position: relative; z-index: 2; text-align: center; color: #FFF4E2; padding: 0 24px; }
.sp-kicker { font-size: 12px; letter-spacing: 6px; opacity: 0.75; margin-bottom: 26px; }
.sp-seal { width: 66px; height: 66px; margin: 0 auto 22px; border: 2px solid var(--gold); border-radius: 8px; display: flex; align-items: center; justify-content: center; font-family: var(--serif); font-size: 34px; color: var(--gold); transform: rotate(-4deg); box-shadow: 0 0 30px rgba(232,184,122,0.25); }
.sp-title { font-family: var(--serif); margin: 0 0 20px; font-size: clamp(46px, 8vw, 92px); letter-spacing: 10px; line-height: 1.15; }
.sp-title span { display: block; }
.sp-title-sub { font-size: clamp(18px, 3vw, 34px); letter-spacing: 8px; font-weight: 400; opacity: 0.9; margin-top: 8px; }
.sp-desc { font-size: 14px; letter-spacing: 2px; opacity: 0.8; margin: 0 0 40px; }
.sp-actions { display: flex; flex-direction: column; align-items: center; gap: 14px; }
.sp-primary { display: inline-flex; align-items: center; gap: 18px; border: 1px solid var(--gold); background: rgba(232,184,122,0.12); backdrop-filter: blur(6px); color: #FFF4E2; padding: 15px 34px; border-radius: 44px; font-size: 15px; letter-spacing: 2px; transition: all 0.35s; }
.sp-primary:hover { background: var(--sand); border-color: var(--sand); transform: translateY(-3px); box-shadow: 0 14px 40px rgba(200,98,58,0.45); }
.sp-arrow { font-size: 19px; transition: transform 0.3s; }
.sp-primary:hover .sp-arrow { transform: translateX(5px); }
.sp-ghost { border: 0; background: none; color: rgba(255,244,226,0.7); font-size: 12px; letter-spacing: 2px; padding: 8px; transition: color 0.3s; }
.sp-ghost:hover { color: #FFF4E2; }
.sp-meta { margin-top: 44px; display: flex; flex-direction: column; gap: 8px; font-size: 10px; letter-spacing: 2px; opacity: 0.55; }
.sp-meta span { display: flex; align-items: center; justify-content: center; gap: 8px; }
.sp-dot { width: 7px; height: 7px; border-radius: 50%; background: #999; }
.sp-dot.on { background: #6fd0a8; box-shadow: 0 0 0 3px rgba(111,208,168,0.18); }
.sp-foot { position: absolute; bottom: 24px; left: 0; right: 0; z-index: 2; text-align: center; color: rgba(255,244,226,0.45); font-size: 10px; letter-spacing: 2px; }
.splash-leave-active { transition: opacity 0.6s, transform 0.6s; }
.splash-leave-to { opacity: 0; transform: scale(1.06); }
.splash-enter-active { transition: opacity 0.6s; }
.splash-enter-from { opacity: 0; }
</style>
