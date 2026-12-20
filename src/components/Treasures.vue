<script setup lang="ts">
import { ref } from 'vue'
import { treasures } from '../utils/dunhuang'

const active = ref(0)
function pick(i: number) { active.value = i }
</script>

<template>
  <div class="treasures">
    <!-- 详情放上方：点击卡片后介绍文字立即在视口内，不再串到下一页 -->
    <Transition name="fade" mode="out-in">
      <div class="tr-detail" :key="treasures[active].id">
        <div class="tr-detail-photo" :style="{ backgroundImage: `url(${treasures[active].img})`, backgroundPosition: treasures[active].pos }" />
        <div class="tr-detail-body">
          <div class="tr-detail-head">
            <span class="tr-detail-tag">{{ treasures[active].type }} · {{ treasures[active].cave }}</span>
            <span class="tr-detail-name">{{ treasures[active].name }}</span>
          </div>
          <p>{{ treasures[active].desc }}</p>
        </div>
      </div>
    </Transition>
    <div class="tr-grid">
      <button
        v-for="(t, i) in treasures"
        :key="t.id"
        class="tr-card"
        :class="{ active: active === i }"
        @mouseenter="active = i"
        @click="pick(i)"
      >
        <div class="tr-visual" :style="{ backgroundImage: `url(${t.img})`, backgroundPosition: t.pos }">
          <span class="tr-type">{{ t.type }}</span>
          <span class="tr-cave">{{ t.cave }}</span>
        </div>
        <div class="tr-name">{{ t.name }}</div>
        <div class="tr-en">{{ t.en }}</div>
      </button>
    </div>
  </div>
</template>

<style scoped>
.treasures { margin-top: 26px; }
.tr-detail { margin-bottom: 20px; display: flex; gap: 20px; padding: 14px; background: #fff; border-radius: 14px; border: 1px solid var(--border); border-left: 3px solid var(--sand); min-height: 132px; }
.tr-detail-photo { flex: none; width: 150px; border-radius: 9px; background-size: cover; box-shadow: 0 6px 18px rgba(60,40,25,0.18); }
.tr-detail-body { flex: 1; display: flex; flex-direction: column; justify-content: center; }
.tr-detail-head { display: flex; align-items: baseline; gap: 14px; margin-bottom: 8px; flex-wrap: wrap; }
.tr-detail-tag { font-size: 11px; color: var(--sand); letter-spacing: 1px; }
.tr-detail-name { font-family: var(--serif); font-size: 19px; font-weight: 700; color: var(--ink); }
.tr-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 18px; }
.tr-card { background: none; border: 0; padding: 0; cursor: pointer; text-align: left; color: var(--ink); transition: transform 0.35s; }
.tr-card:hover, .tr-card.active { transform: translateY(-8px); }
.tr-visual { position: relative; height: 175px; border-radius: 12px; overflow: hidden; background-size: cover; box-shadow: 0 12px 30px rgba(60,40,25,0.15); transition: transform 0.5s, background-size 0.5s; }
.tr-card:hover .tr-visual { background-size: 118%; }
.tr-visual::after { content: ''; position: absolute; inset: 0; background: linear-gradient(180deg, rgba(20,12,8,0.28) 0%, transparent 40%, rgba(20,12,8,0.6) 100%); }
.tr-card:hover .tr-visual { transform: scale(1.04); }
.tr-card.active .tr-visual { box-shadow: 0 18px 40px rgba(200,98,58,0.35); }
.tr-type { position: absolute; z-index: 2; top: 12px; left: 12px; font-size: 10px; color: #fff; background: rgba(0,0,0,0.45); padding: 3px 9px; border-radius: 20px; letter-spacing: 1px; backdrop-filter: blur(3px); }
.tr-cave { position: absolute; z-index: 2; bottom: 10px; right: 12px; font-size: 10px; color: rgba(255,255,255,0.92); text-shadow: 0 1px 4px rgba(0,0,0,0.6); }
.tr-name { font-family: var(--serif); font-size: 15px; font-weight: 700; margin-top: 12px; }
.tr-card.active .tr-name { color: var(--sand); }
.tr-en { font-size: 10px; color: var(--ink-soft); opacity: 0.6; margin-top: 2px; }
.tr-detail p { margin: 0; font-size: 13px; line-height: 1.9; color: var(--ink-soft); }
.fade-enter-active, .fade-leave-active { transition: opacity 0.25s; }
.fade-enter-from, .fade-leave-to { opacity: 0; }
@media (max-width: 900px) { .tr-grid { grid-template-columns: repeat(2, 1fr); } }
@media (max-width: 600px) { .tr-grid { grid-template-columns: 1fr 1fr; } .tr-visual { height: 120px; } .tr-glyph { font-size: 44px; } }
</style>
