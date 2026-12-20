<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue'

// 自定义光标：惯性跟随的外环 + 精准的小圆点，悬停可交互元素时外环放大变色
const dot = ref<HTMLElement | null>(null)
const ring = ref<HTMLElement | null>(null)
const active = ref(false)
const hidden = ref(false)

let mx = 0
let my = 0
let rx = 0
let ry = 0
let raf = 0

function onMove(e: PointerEvent) {
  mx = e.clientX
  my = e.clientY
  hidden.value = true
  const el = e.target as HTMLElement
  // 悬停可交互元素时放大光环
  active.value = !!el.closest('button, a, .poi-card, .nav-dot, .chapter-nav, [data-cursor="hover"], .clickable')
}

function loop() {
  // 外环即时跟随，几乎无延迟；小点完全同步
  rx += (mx - rx) * 0.9
  ry += (my - ry) * 0.9
  if (dot.value) dot.value.style.transform = `translate3d(${mx}px, ${my}px, 0) translate(-50%, -50%)`
  if (ring.value) ring.value.style.transform = `translate3d(${rx}px, ${ry}px, 0) translate(-50%, -50%)`
  raf = requestAnimationFrame(loop)
}

onMounted(() => {
  window.addEventListener('pointermove', onMove)
  raf = requestAnimationFrame(loop)
})
onUnmounted(() => {
  window.removeEventListener('pointermove', onMove)
  cancelAnimationFrame(raf)
})
</script>

<template>
  <div class="cursor-layer" aria-hidden="true">
    <div
      ref="ring"
      class="cursor-ring"
      :class="{ active, visible: hidden }"
    />
    <div
      ref="dot"
      class="cursor-dot"
      :class="{ visible: hidden }"
    />
  </div>
</template>

<style scoped>
.cursor-layer {
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: 9999;
}
.cursor-dot,
.cursor-ring {
  position: fixed;
  top: 0;
  left: 0;
  border-radius: 50%;
  opacity: 0;
  transition: opacity 0.3s, width 0.25s, height 0.25s, background 0.25s, border-color 0.25s;
  will-change: transform;
}
.cursor-dot.visible,
.cursor-ring.visible { opacity: 1; }
.cursor-dot {
  width: 6px;
  height: 6px;
  background: #fff;
  mix-blend-mode: difference;
}
/* 外环默认隐藏：白色光环悬停在文字/数字上会压盖内容（如“228”），
   只保留精准小圆点，彻底杜绝压盖 */
.cursor-ring {
  width: 6px;
  height: 6px;
  border: 0;
  background: transparent;
  opacity: 0 !important;
}
.cursor-ring.active { opacity: 0 !important; }
@media (pointer: coarse) {
  .cursor-layer { display: none; }
}
</style>
