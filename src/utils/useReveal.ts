import { onMounted, onUnmounted, type Ref } from 'vue'

/** 元素进入视口时添加 .in 类，触发 CSS 渐显动画；整页进入时加 .in-view 触发章节过渡 */
export function useReveal(root: Ref<HTMLElement | null>, selector = '.reveal') {
  let observer: IntersectionObserver | null = null
  let pageObserver: IntersectionObserver | null = null
  onMounted(() => {
    observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((en) => {
          if (en.isIntersecting) en.target.classList.add('in')
        })
      },
      { threshold: 0.15 }
    )
    root.value?.querySelectorAll(selector).forEach((el) => observer?.observe(el))

    // 整页过渡：section 进入视口超过 55% 时标记 in-view，驱动标题/内容的错层入场
    pageObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((en) => {
          if (en.isIntersecting && en.intersectionRatio >= 0.55) {
            en.target.classList.add('in-view')
          }
        })
      },
      { threshold: [0.55] }
    )
    root.value?.querySelectorAll('section.snap').forEach((el) => pageObserver?.observe(el))
  })
  onUnmounted(() => { observer?.disconnect(); pageObserver?.disconnect() })
}

/** 当前激活章节索引 */
export function useActiveChapter(root: Ref<HTMLElement | null>, chapters: string[]) {
  return new Promise<void>(() => {})
}
