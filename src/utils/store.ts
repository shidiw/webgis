/** 全局轻量状态：登录用户 + 登录弹窗开关 */
import { reactive } from 'vue'
import type { ApiUser } from './api'

export const authStore = reactive({
  user: null as ApiUser | null,
  loginOpen: false,
  dbMode: 'connecting' as string,
})

export function openLogin() { authStore.loginOpen = true }
export function closeLogin() { authStore.loginOpen = false }
export function setUser(u: ApiUser | null) { authStore.user = u }
