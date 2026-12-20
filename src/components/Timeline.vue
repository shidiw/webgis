<script setup lang="ts">
import { ref, computed } from 'vue'
import { timeline } from '../utils/dunhuang'

const active = ref(0)
const cur = computed(() => timeline[active.value])
function go(i: number) { active.value = (i + timeline.length) % timeline.length }
</script>

<template>
  <div class="chrono">
    <!-- 顶部年代节点轴：点选即整页切换 -->
    <div class="chrono-nav">
      <button
        v-for="(t, i) in timeline"
        :key="t.year"
        class="cn-item"
        :class="{ on: active === i, passed: i < active }"
        @click="go(i)"
      >
        <span class="cn-dot" />
        <span class="cn-year">{{ t.year }}</span>
      </button>
    </div>

    <!-- 一个年代 = 一整页：全屏背景 + 大年份 + 深入叙述 -->
    <Transition name="chrono" mode="out-in">
      <div class="chrono-page" :key="active">
        <div class="cp-bg" :style="{ backgroundImage: `url(${cur.img})` }" />
        <div class="cp-veil" />
        <div class="cp-inner">
          <div class="cp-left">
            <div class="cp-kicker">CHRONICLE · 千年纪年</div>
            <div class="cp-year">{{ cur.year }}</div>
            <div class="cp-title">{{ cur.title }}</div>
            <div class="cp-lead">{{ cur.lead }}</div>
          </div>
          <div class="cp-right">
            <p class="cp-body">{{ cur.body }}</p>
            <p class="cp-highlight">{{ cur.highlight }}</p>
            <div class="cp-facts">
              <div v-for="f in cur.facts" :key="f.k"><span>{{ f.k }}</span><b>{{ f.v }}</b></div>
            </div>
          </div>
        </div>
        <div class="cp-foot">
          <span class="cp-count">{{ String(active + 1).padStart(2, '0') }} / {{ String(timeline.length).padStart(2, '0') }}</span>
          <div class="cp-arrows">
            <button @click="go(active - 1)">← 上一年代</button>
            <button @click="go(active + 1)">下一年代 →</button>
          </div>
        </div>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.chrono { position: relative; width: 100%; height: 100vh; display: flex; flex-direction: column; }

/* 年代节点轴 */
.chrono-nav {
  position: relative; z-index: 6; flex: none;
  display: flex; justify-content: space-between; gap: 2px;
  padding: 96px 8vw 0; margin-bottom: 14px;
}
.chrono-nav::before { content: ''; position: absolute; top: 102px; left: calc(8vw + 3%); right: calc(8vw + 3%); height: 1px; background: rgba(90,71,56,0.35); }
.cn-item { position: relative; z-index: 1; display: flex; flex-direction: column; align-items: center; gap: 6px; background: none; border: 0; padding: 0 2px; color: var(--ink-soft); flex: 1; }
.cn-dot { width: 12px; height: 12px; border-radius: 50%; background: var(--paper); border: 2px solid rgba(90,71,56,0.4); transition: all 0.3s; }
.cn-item.passed .cn-dot { background: var(--sand); border-color: var(--sand); }
.cn-item.on .cn-dot { background: var(--sand); border-color: var(--sand); box-shadow: 0 0 0 5px rgba(200,98,58,0.2); transform: scale(1.25); }
.cn-year { font-family: var(--serif); font-size: 11px; white-space: nowrap; transition: color 0.3s; }
.cn-item.on .cn-year { color: var(--sand-deep); font-weight: 700; }

/* 整页背景 */
.chrono-page {
  position: relative; flex: 1; min-height: 0; margin: 0 8vw 4vh;
  border-radius: 18px; overflow: hidden; color: #FFF4E2;
  box-shadow: 0 24px 70px rgba(60,40,25,0.28);
}
.cp-bg { position: absolute; inset: 0; background-size: cover; background-position: center; transform: scale(1.04); }
.cp-veil { position: absolute; inset: 0; background: linear-gradient(100deg, rgba(20,12,8,0.9) 0%, rgba(20,12,8,0.72) 42%, rgba(20,12,8,0.35) 100%); }
.cp-inner { position: relative; z-index: 2; height: 100%; box-sizing: border-box; display: grid; grid-template-columns: 0.9fr 1.1fr; gap: 4vw; align-items: center; padding: 3vh 4vw; }

.cp-left { min-width: 0; }
.cp-kicker { font-size: 11px; letter-spacing: 4px; color: var(--gold-light); opacity: 0.85; margin-bottom: 10px; }
.cp-year { font-family: var(--serif); font-size: clamp(64px, 10vw, 132px); font-weight: 700; line-height: 0.95; letter-spacing: 2px; text-shadow: 0 8px 30px rgba(0,0,0,0.45); }
.cp-title { font-family: var(--serif); font-size: clamp(26px, 3.4vw, 44px); margin-top: 12px; letter-spacing: 4px; }
.cp-lead { margin-top: 14px; font-size: 16px; letter-spacing: 0; line-height: 1.7; color: #FFF4DE; font-family: 'Microsoft YaHei', 'PingFang SC', 'Noto Sans CJK SC', sans-serif; }

.cp-right { min-width: 0; max-width: 640px; }
.cp-body { font-size: 15px; line-height: 2; margin: 0 0 16px; color: #F5E7D0; font-family: 'Microsoft YaHei', 'PingFang SC', 'Noto Sans CJK SC', sans-serif; }
.cp-highlight { font-size: 15px; line-height: 1.9; margin: 0 0 20px; padding: 14px 18px; border-left: 3px solid var(--sand); background: rgba(232,184,122,0.1); border-radius: 0 10px 10px 0; color: #FFE9C8; font-family: 'Microsoft YaHei', 'PingFang SC', 'Noto Sans CJK SC', sans-serif; }
.cp-facts { display: flex; flex-wrap: wrap; gap: 10px 22px; }
.cp-facts > div { display: flex; flex-direction: column; gap: 3px; }
.cp-facts span { font-size: 10px; letter-spacing: 2px; color: var(--gold-light); opacity: 0.7; }
.cp-facts b { font-family: var(--serif); font-size: 13px; color: #FFF4E2; font-weight: 600; }

.cp-foot { position: absolute; z-index: 3; left: 4vw; right: 4vw; bottom: 1vh; display: flex; align-items: center; justify-content: space-between; }
.cp-count { font-family: var(--serif); font-size: 15px; letter-spacing: 3px; color: var(--gold-light); }
.cp-arrows { display: flex; gap: 10px; }
.cp-arrows button { border: 1px solid rgba(232,184,122,0.5); background: rgba(20,12,8,0.4); color: #FFF4E2; border-radius: 22px; padding: 9px 18px; font-size: 12px; cursor: none; backdrop-filter: blur(4px); transition: all 0.25s; }
.cp-arrows button:hover { background: var(--sand); border-color: var(--sand); color: #fff; }

/* 翻页过渡：纯淡入淡出，避免位移造成文字重影/压盖 */
.chrono-enter-active, .chrono-leave-active { transition: opacity 0.3s ease; }
.chrono-enter-from { opacity: 0; }
.chrono-leave-to { opacity: 0; }

@media (max-width: 900px) {
  .chrono-nav { padding: 90px 5vw 0; }
  .chrono-nav::before { left: calc(5vw + 3%); right: calc(5vw + 3%); }
  .cp-inner { grid-template-columns: 1fr; gap: 18px; align-content: center; overflow-y: auto; }
  .chrono-page { margin: 0 5vw 3vh; }
  .cp-year { font-size: 62px; }
  .cp-cn-year { font-size: 9px; }
}
</style>
