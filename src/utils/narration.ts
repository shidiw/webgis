/**
 * 语音讲解模块 —— 当前已按要求撤掉全部音频。
 * ------------------------------------------------------------------
 * 保留接口为 no-op，方便后续在指定位置重新接入音频时无需改动调用方。
 */
import { reactive } from 'vue'

export const narrationState = reactive({
  enabled: false,
  speaking: false,
  currentId: '' as string,
  voiceName: '已关闭',
})

export function initNarration() { /* 音频已撤掉 */ }
export function stopNarration() { narrationState.speaking = false; narrationState.currentId = '' }
export function toggleNarration() { /* 音频已撤掉 */ }
export function speakNarration(_id: string, _text: string) { /* 音频已撤掉 */ }
