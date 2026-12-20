<script setup lang="ts">
import { ref } from 'vue'
import { api, type ApiUser } from '../utils/api'
import { authStore, closeLogin, setUser } from '../utils/store'

const mode = ref<'sms' | 'password'>('sms')
const phone = ref('')
const nickname = ref('')
const password = ref('')
const code = ref('')
const sentCode = ref('')
const loading = ref(false)
const error = ref('')
const step = ref<'input' | 'code'>('input')

async function sendCode() {
  error.value = ''
  if (!/^1\d{10}$/.test(phone.value)) { error.value = '请输入 11 位手机号'; return }
  loading.value = true
  try {
    const r = await api.sendCode(phone.value)
    sentCode.value = r.code
    if (r.demo) step.value = 'code'
  } catch (e: any) { error.value = e.message }
  finally { loading.value = false }
}

async function doLogin() {
  error.value = ''
  loading.value = true
  try {
    const payload = mode.value === 'sms'
      ? { phone: phone.value, code: code.value, nickname: nickname.value, method: 'sms' }
      : { phone: phone.value, password: password.value, method: 'password' }
    const r = await api.login(payload)
    setUser(r.user as ApiUser)
    api.track('login', phone.value, { method: mode.value })
    closeLogin()
  } catch (e: any) { error.value = e.message }
  finally { loading.value = false }
}

async function logout() {
  await api.logout().catch(() => {})
  setUser(null)
}
</script>

<template>
  <Transition name="modal">
    <div v-if="authStore.loginOpen" class="mask" @click.self="closeLogin">
      <div class="login-card">
        <button class="close" @click="closeLogin">×</button>
        <template v-if="authStore.user">
          <div class="ok-badge">✓</div>
          <h3>欢迎回来，{{ authStore.user.nickname }}</h3>
          <p class="sub">你已登录 · 第 {{ authStore.user.loginCount }} 次到访</p>
          <div class="profile">
            <div><span>手机号</span><b>{{ authStore.user.phone.replace(/(\d{3})\d{4}(\d{4})/, '$1****$2') }}</b></div>
            <div><span>用户 ID</span><b class="mono">{{ authStore.user.id.slice(0, 12) }}…</b></div>
            <div><span>登录方式</span><b>{{ authStore.user.loginMethod === 'sms' ? '短信验证码' : '密码' }}</b></div>
            <div><span>数据库</span><b>{{ authStore.dbMode === 'postgis' ? 'PostgreSQL' : '内存兜底' }}</b></div>
          </div>
          <button class="primary ghost" @click="logout">退出登录</button>
        </template>

        <template v-else>
          <div class="login-head">
            <div class="login-glyph">敦</div>
            <h3>登录 · 数字敦煌</h3>
            <p class="sub">登录后，你的每一次浏览都会被记录并统计分析</p>
          </div>

          <div class="tabs">
            <button :class="{ on: mode === 'sms' }" @click="mode = 'sms'; step = 'input'">短信登录</button>
            <button :class="{ on: mode === 'password' }" @click="mode = 'password'">密码登录</button>
          </div>

          <label>手机号</label>
          <input v-model="phone" placeholder="请输入 11 位手机号" maxlength="11" />

          <template v-if="mode === 'sms'">
            <label v-if="step === 'input'">昵称（选填）</label>
            <input v-if="step === 'input'" v-model="nickname" placeholder="给自己起个昵称" />
            <div v-if="step === 'code'" class="code-row">
              <input v-model="code" placeholder="输入 6 位验证码" maxlength="6" />
              <span class="code-hint">演示码：{{ sentCode }}</span>
            </div>
            <button v-if="step === 'input'" class="primary" :disabled="loading" @click="sendCode">
              {{ loading ? '发送中…' : '获取验证码' }}
            </button>
            <button v-else class="primary" :disabled="loading" @click="doLogin">
              {{ loading ? '登录中…' : '登录' }}
            </button>
          </template>

          <template v-else>
            <label>密码</label>
            <input v-model="password" type="password" placeholder="请输入密码" />
            <button class="primary" :disabled="loading" @click="doLogin">{{ loading ? '登录中…' : '登录' }}</button>
          </template>

          <p v-if="error" class="error">{{ error }}</p>
          <p class="tip">演示环境：验证码直接回显；短信登录时可顺带设置密码供下次使用。</p>
        </template>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.mask { position: fixed; inset: 0; z-index: 2000; background: rgba(20,12,8,0.7); backdrop-filter: blur(6px); display: flex; align-items: center; justify-content: center; padding: 20px; }
.login-card { position: relative; width: min(400px, 100%); background: var(--paper); border-radius: 18px; padding: 34px; box-shadow: 0 30px 80px rgba(0,0,0,0.4); }
.close { position: absolute; top: 14px; right: 18px; background: none; border: 0; font-size: 26px; color: var(--ink-soft); cursor: pointer; line-height: 1; }
.login-head { text-align: center; margin-bottom: 22px; }
.login-glyph { width: 54px; height: 54px; margin: 0 auto 14px; border-radius: 50%; background: var(--sand); color: #fff; font-family: var(--serif); font-size: 26px; display: flex; align-items: center; justify-content: center; }
.login-card h3 { font-family: var(--serif); font-size: 22px; margin: 0 0 6px; text-align: center; }
.sub { font-size: 12px; color: var(--ink-soft); text-align: center; margin: 0 0 20px; line-height: 1.6; }
.tabs { display: flex; gap: 4px; background: var(--paper-2); padding: 4px; border-radius: 10px; margin-bottom: 18px; }
.tabs button { flex: 1; border: 0; background: transparent; padding: 9px; border-radius: 7px; font-size: 13px; color: var(--ink-soft); cursor: pointer; }
.tabs button.on { background: var(--sand); color: #fff; }
label { display: block; font-size: 12px; color: var(--ink-soft); margin: 12px 0 6px; }
input { width: 100%; padding: 11px 13px; border: 1px solid var(--border); border-radius: 9px; background: #fff; font-size: 14px; color: var(--ink); outline: none; }
input:focus { border-color: var(--sand); }
.code-row { display: flex; flex-direction: column; gap: 6px; }
.code-hint { font-size: 11px; color: var(--teal); }
.primary { width: 100%; margin-top: 18px; padding: 12px; border: 0; border-radius: 9px; background: var(--sand); color: #fff; font-size: 14px; letter-spacing: 1px; cursor: pointer; }
.primary:disabled { opacity: 0.6; }
.primary.ghost { background: transparent; color: var(--sand); border: 1px solid var(--sand); }
.error { font-size: 12px; color: #c0392b; margin: 10px 0 0; text-align: center; }
.tip { font-size: 11px; color: var(--ink-soft); opacity: 0.7; margin: 14px 0 0; text-align: center; line-height: 1.6; }
.ok-badge { width: 54px; height: 54px; margin: 0 auto 14px; border-radius: 50%; background: var(--teal); color: #fff; font-size: 26px; display: flex; align-items: center; justify-content: center; }
.profile { border: 1px solid var(--border); border-radius: 10px; overflow: hidden; margin-bottom: 8px; }
.profile > div { display: flex; justify-content: space-between; padding: 10px 14px; font-size: 12px; border-bottom: 1px solid var(--border); }
.profile > div:last-child { border-bottom: 0; }
.profile span { color: var(--ink-soft); }
.profile b { font-weight: 600; }
.mono { font-family: Consolas, monospace; }
.modal-enter-active, .modal-leave-active { transition: opacity 0.25s; }
.modal-enter-from, .modal-leave-to { opacity: 0; }
</style>
