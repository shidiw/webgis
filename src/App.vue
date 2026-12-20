<script setup lang="ts">
import { ref, onMounted, onUnmounted, nextTick, type ComponentPublicInstance } from 'vue'
import CustomCursor from './components/CustomCursor.vue'
import PoiMap from './components/PoiMap.vue'
import CaveExplorer from './components/CaveExplorer.vue'
import Timeline from './components/Timeline.vue'
import Treasures from './components/Treasures.vue'
import MetricCard from './components/MetricCard.vue'
import LoginModal from './components/LoginModal.vue'
import SpatialLab from './components/SpatialLab.vue'
import SmartTravel from './components/SmartTravel.vue'
import Splash from './components/Splash.vue'
import { useReveal } from './utils/useReveal'
import { caveHotspots, type Poi } from './utils/dunhuang'
import { api, type ApiUser } from './utils/api'
import { authStore, openLogin, setUser } from './utils/store'

const root = ref<HTMLElement | null>(null)
const entered = ref(false)          // 是否已通过启动页进入主站
const activeChapter = ref(0)
const selectedPoi = ref<Poi | null>(null)
const activeHotspot = ref<(typeof caveHotspots)[number] | null>(null)
const scrollY = ref(0)
const heroNum = ref(0)
const progress = ref(0)
const bufferGeojson = ref<unknown | null>(null)
const covered = ref<{ name: string; type: string; lng: number; lat: number; distance_m: number }[]>([])
const labResult = ref('')
const geoView = ref<'map' | 'lab'>('map')
const labRef = ref<ComponentPublicInstance<{ ensureReady: () => void }> | null>(null)

const chapters = [
  { id: 'hero', label: '序' },
  { id: 'history', label: '缘起' },
  { id: 'chronicle', label: '纪年' },
  { id: 'land', label: '山川' },
  { id: 'geo', label: '区位' },
  { id: 'cave', label: '洞窟' },
  { id: 'treasures', label: '瑰宝' },
  { id: 'smart', label: '智游' },
  { id: 'about', label: '关于' },
]

const geoFacts = [
  { k: '坐标', v: '40.0379°N, 94.8042°E' },
  { k: '位置', v: '鸣沙山东麓 · 宕泉河西岸' },
  { k: '地貌', v: '戈壁—绿洲过渡带' },
]

/* 山川相册：多张实景图，点击指示点 / 悬停左右区切换 */
const landPhotos = [
  { img: '/images/dunhuang-desert.jpg', tip: '鸣沙山 · 沙丘起伏' },
  { img: '/images/dunhuang-sunset.webp', tip: '大漠 · 长河落日' },
  { img: '/images/dunhuang-cover.webp', tip: '莫高窟 · 崖壁全景' },
  { img: '/images/cave-interior.webp', tip: '洞窟 · 壁彩与彩塑' },
]
const landIndex = ref(0)
const landHover = ref(false)
function landStep(d: number) {
  landIndex.value = (landIndex.value + d + landPhotos.length) % landPhotos.length
  api.track('land_gallery', String(landIndex.value))
}
function landGo(i: number) { landIndex.value = i }

useReveal(root)

function goTo(i: number) {
  const el = document.getElementById(chapters[i].id)
  el?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

function onScroll() {
  scrollY.value = window.scrollY
  let idx = 0
  chapters.forEach((c, i) => {
    const el = document.getElementById(c.id)
    if (el && el.getBoundingClientRect().top <= window.innerHeight * 0.5) idx = i
  })
  activeChapter.value = idx
  const max = document.body.scrollHeight - window.innerHeight
  progress.value = max > 0 ? Math.min(100, Math.round(window.scrollY / max * 100)) : 0
  const hero = document.getElementById('hero')
  if (hero && hero.getBoundingClientRect().bottom > 0) {
    heroNum.value = Math.min(100, Math.round(Math.max(0, -window.scrollY / 6)))
  }
}

onMounted(async () => {
  await nextTick()
  window.addEventListener('scroll', onScroll, { passive: true })
  onScroll()
  // 后端健康检查 + 登录态恢复（真实前后端联动）
  api.health().then((h) => { authStore.dbMode = h.db }).catch(() => { authStore.dbMode = 'offline' })
  api.me().then((r) => { if (r.user) setUser(r.user as ApiUser) }).catch(() => {})
  api.track('view_chapter', 'hero')
})
onUnmounted(() => { window.removeEventListener('scroll', onScroll) })

// 点击 POI：只更新信息、上报行为
function onPoiSelect(poi: Poi) {
  selectedPoi.value = poi
  api.track('click_poi', poi.name)
}
function onHotspot(id: string) {
  activeHotspot.value = caveHotspots.find((h) => h.id === id) ?? null
  if (id) api.track('hotspot', id)
}
function onBuffer(gj: unknown) { bufferGeojson.value = gj }
function onCovered(list: { name: string; type: string; lng: number; lat: number; distance_m: number }[]) { covered.value = list }
function onLabResult(text: string) { labResult.value = text }

function goToTracked(i: number) {
  goTo(i)
  api.track('view_chapter', chapters[i].id)
}
function switchGeoView(v: 'map' | 'lab') {
  geoView.value = v
  api.track('geo_view', v)
  // v-show 切换后地图容器由 0 变为实际尺寸，通知 OpenLayers 重新测量并复位视野
  nextTick(() => setTimeout(() => {
    window.dispatchEvent(new Event('resize'))
    if (v === 'lab') labRef.value?.ensureReady()
  }, 80))
}
function onEnter() { entered.value = true; authStore.loginOpen = false; nextTick(() => onScroll()) }
// 启动页登录成功 → 直接进入主站
function onLoginEnter() { entered.value = true; authStore.loginOpen = false; nextTick(() => onScroll()) }
</script>

<template>
  <div ref="root" class="site">
    <CustomCursor />
    <Splash v-if="!entered" @enter="onEnter" @login-enter="onLoginEnter" />
    <LoginModal />

    <!-- 左侧整页导航：强化"一屏一页"的分页感 -->
    <div class="page-rail" v-if="entered">
      <button
        v-for="(c, i) in chapters"
        :key="c.id"
        :class="{ on: activeChapter === i }"
        @click="goToTracked(i)"
        :title="c.label"
      ><span>{{ c.label }}</span></button>
    </div>

    <nav class="chapter-nav" :class="{ dark: chapters[activeChapter]?.id === 'cave' || chapters[activeChapter]?.id === 'about' }" v-if="entered">
      <div class="brand" @click="goToTracked(0)">数字敦煌<span>·</span>DIGITAL DUNHUANG</div>
      <div class="nav-dots">
        <button v-for="(c, i) in chapters" :key="c.id" class="nav-dot" :class="{ active: activeChapter === i }" @click="goToTracked(i)">
          <span class="dot" /><span class="dot-label">{{ c.label }}</span>
        </button>
      </div>
      <button class="login-btn" :class="{ account: !!authStore.user }" @click="openLogin">
        <template v-if="authStore.user">
          <span class="lb-avatar">{{ authStore.user.nickname?.slice(0, 1) || '游' }}</span>
          <span class="lb-name">{{ authStore.user.nickname }}</span>
        </template>
        <template v-else>
          <span class="lb-dot" />
          <span>登录</span>
        </template>
      </button>
    </nav>

    <div class="scroll-progress" v-if="entered" :style="{ height: progress + '%' }" />

    <!-- 序 -->
    <section id="hero" class="hero snap">
      <div class="hero-bg" /><div class="hero-overlay" /><div class="hero-stars" />
      <div class="hero-content">
        <div class="hero-kicker reveal">河西走廊 · 甘肃敦煌 · 40.0379°N 94.8042°E</div>
        <h1 class="hero-title reveal">
          <span class="line">数字敦煌</span>
          <span class="line sub">千年石窟的空间重生</span>
        </h1>
        <p class="hero-desc reveal">一座石窟，一场与时间的赛跑。<br />当壁画遇见三维重建与 WebGIS，千年文明在数字世界里再次呼吸。</p>
        <button class="hero-cta reveal" @click="goToTracked(1)"><span>开启漫游</span><span class="arrow">↓</span></button>
      </div>
      <div class="hero-scroll"><span class="mouse"><i /></span><span>SCROLL TO EXPLORE</span></div>
      <div class="hero-index">01 / {{ heroNum }}<small>千年 · 一瞬</small></div>
    </section>

    <!-- 缘起 · 历史 -->
    <section id="history" class="chapter history snap">
      <div class="chapter-num">CH.01</div>
      <div class="bridge-from reveal">序 · 一座石窟的诞生，要从一个时间坐标说起 ↓</div>
      <div class="section-tag reveal">THE ORIGIN · 缘起</div>
      <h2 class="reveal">在沙漠深处，凿穿一千六百年</h2>
      <p class="reveal lead">
        公元 366 年，僧人乐僎在鸣沙山东麓开凿第一个洞窟。此后千年，无数画工与信众在此描绘信仰——
        735 个洞窟、45,000 平方米壁画、2,415 身彩塑，层层叠叠地沉淀成一部<em>刻在崖壁上的中国艺术史</em>。
      </p>
      <div class="history-grid">
        <div class="history-text reveal">
          <p>十多个朝代轮番营建：北凉的质朴、北魏的清瘦、盛唐的丰腴、西夏的密宗气象。它不是静态的博物馆，而是一条<em>可被空间定位的时间轴</em>。</p>
          <p>1900 年藏经洞发现，五万余件文书重见天日，催生了敦煌学——石窟从此成为历史、地理、艺术的交叉证据链。</p>
        </div>
        <div class="stat-stack reveal">
          <MetricCard metric-key="caves" value="735" unit="个" label="现存洞窟" />
          <MetricCard metric-key="murals" value="4.5万" unit="m²" label="壁画面积" />
          <MetricCard metric-key="sculptures" value="2415" unit="身" label="彩塑" />
          <MetricCard metric-key="heritage" value="1987" unit="年" label="列入世遗" />
        </div>
      </div>
      <div class="bridge-hint reveal">一千六百年的营建，浓缩在下面这条时间轴上——每一年，都是独立的一页 ↓</div>
    </section>

    <!-- 纪年 · 时间轴（每个年代独立一整页） -->
    <section id="chronicle" class="chapter chronicle snap">
      <div class="chapter-num">CH.02</div>
      <Timeline />
    </section>

    <!-- 山川 · 地理 -->
    <section id="land" class="chapter land snap">
      <div class="chapter-num">CH.03</div>
      <div class="land-grid">
        <div class="land-text">
          <div class="bridge-from reveal">缘起 · 历史写完了，接着问：为什么偏偏是这里？ ↓</div>
        <div class="section-tag reveal">THE LAND · 山川</div>
          <h2 class="reveal">为什么是这里？</h2>
          <p class="reveal">
            敦煌之名，源于三危山。莫高窟背靠三危、面向鸣沙，宕泉河自窟前流过——
            在极端干旱的戈壁中，<em>水源、崖壁与丝路通道</em>三者交汇，才有了开窟与守窟的可能。
          </p>
          <div class="geo-facts reveal">
            <div v-for="f in geoFacts" :key="f.k"><span class="gk">{{ f.k }}</span><span class="gv">{{ f.v }}</span></div>
          </div>
        </div>
        <div class="land-visual reveal">
          <div class="land-album">
            <div class="land-photo"
              :style="{ backgroundImage: `url(${landPhotos[landIndex].img})` }"
              @mouseenter="landHover = true" @mouseleave="landHover = false">
              <button class="la-arrow left" @click="landStep(-1)" aria-label="上一张">‹</button>
              <button class="la-arrow right" @click="landStep(1)" aria-label="下一张">›</button>
              <div class="la-hint" :class="{ show: landHover }">
                <span class="la-hint-icon">↔</span> 悬停可翻看 · 点击箭头切换照片
              </div>
              <Transition name="fade">
                <div v-if="landHover" class="land-reveal">
                  <b>{{ landPhotos[landIndex].tip }}</b>
                  <p>{{ landIndex + 1 }} / {{ landPhotos.length }} · 敦煌实景影像</p>
                </div>
              </Transition>
            </div>
            <div class="la-dots">
              <button v-for="(_, i) in landPhotos" :key="i" :class="{ on: landIndex === i }" :aria-label="`第 ${i + 1} 张`" @click="landGo(i)" />
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- 区位 · 二维地图 + 空间研判（两个视图切换，各占满一屏，不再堆叠断页） -->
    <section id="geo" class="chapter geo snap">
      <div class="chapter-num">CH.04</div>
      <div class="geo-head">
        <div class="bridge-from reveal">山川 · 看清一处选址，再把视角拉远看整条丝路 ↓</div>
        <div class="section-tag reveal">LOCATION · 区位</div>
        <h2 class="reveal">把视角拉远，看见文明的分布</h2>
        <p class="reveal">
          莫高窟并非孤例——它与西千佛洞、榆林窟、阳关、玉门关沿丝路次第排布。
          同一套空间数据，既能<em>看见分布</em>，也能<em>回答决策</em>：切换下方视图，从"在哪里"走到"该怎么选"。
        </p>
      </div>
      <div class="geo-tabs reveal">
        <button :class="{ on: geoView === 'map' }" @click="switchGeoView('map')">◎ 遗产分布图</button>
      </div>
      <div class="geo-stage">
        <div v-show="geoView === 'map'" class="geo-stage-pane">
          <PoiMap :buffer-geojson="bufferGeojson" :covered="covered" @select="onPoiSelect" />
        </div>
        <div v-show="geoView === 'lab'" class="geo-stage-pane">
          <SpatialLab ref="labRef" @buffer="onBuffer" @covered="onCovered" @result="onLabResult" />
        </div>
      </div>
    </section>

    <!-- 洞窟 · 三维 -->
    <section id="cave" class="chapter cave snap">
      <div class="chapter-num">CH.05</div>
      <div class="cave-head">
        <div class="section-tag reveal">IMMERSIVE · 沉浸</div>
        <h2 class="reveal">推开石门，走进千年洞窟</h2>
        <p class="reveal">
          二维地图指引我们抵达，三维重建则让我们<em>置身其中</em>。这里依据敦煌研究院公布的形制，复原四座代表性洞窟——
          西魏禅窟、北魏塔庙窟、初唐经变窟与晚唐藏经洞。左侧切换洞窟，拖拽环视、滚轮拉近，点击发光标记查看构件解读，点空白或按 Esc 关闭。
        </p>
      </div>
      <div class="cave-scene reveal"><CaveExplorer @hotspot="onHotspot" /></div>
      <div class="cave-info reveal">
        <div class="cave-info-text">
          <div class="info-kicker">HOTSPOT · 壁画解读</div>
          <template v-if="activeHotspot">
            <h3>{{ activeHotspot.title }}</h3>
            <div class="info-en">{{ activeHotspot.sub }}</div>
            <p>{{ activeHotspot.desc }}</p>
          </template>
          <template v-else>
            <h3>对准光点，拾取故事</h3>
            <p>将屏幕中央的准星对准洞窟内的发光标记，停留片刻即可解锁该处的壁画解读。</p>
          </template>
        </div>
        <div class="cave-legend">
          <div><span class="lg dot1" />实测形制</div>
          <div><span class="lg dot2" />真实壁画贴图</div>
          <div><span class="lg dot3" />交互热点</div>
        </div>
      </div>
    </section>

    <!-- 瑰宝 · 陈列 -->
    <section id="treasures" class="chapter treasures snap">
      <div class="chapter-num">CH.06</div>
      <div class="bridge-from reveal">洞窟 · 看清了空间，再细看窟里的一件件珍藏 ↓</div>
      <div class="section-tag reveal">TREASURES · 瑰宝</div>
      <h2 class="reveal">窟中陈列，一眼千年</h2>
      <p class="reveal lead">
        洞窟里真正震撼人的，是那些<em>彩塑、壁画与经卷</em>。它们既是信仰的载体，也是唐代生活、服饰、音乐的图像百科。
        将鼠标悬停在展品上，读懂每一件背后的一千年。
      </p>
      <div class="reveal"><Treasures /></div>
    </section>

    <!-- 智游 · 一站式智慧旅游（4 步场景链，单屏内完整展示） -->
    <section id="smart" class="chapter smart snap">
      <div class="chapter-num">CH.07</div>
      <SmartTravel />
    </section>

    <!-- 关于 -->
    <section id="about" class="chapter about snap">
      <div class="about-bg" />
      <div class="about-inner">
        <div class="bridge-from reveal">智游 · 讲了这么多，最后认识一下做这件事的人 ↓</div>
        <div class="section-tag reveal">关于作者 · ABOUT</div>
        <h2 class="reveal">你好，我是张凯文</h2>
        <p class="reveal lead">首都师范大学，地图学与地理信息系统硕士在读，本科就读于山西农业大学地理信息科学专业。热爱空间信息，也热爱把它变成看得见、摸得着的前端体验。</p>
        <div class="about-grid">
          <div class="about-card reveal"><div class="ac-icon">◇</div><h4>空间数据</h4><p>熟悉 GIS 原理、遥感图像处理与空间分析，能完成从建库、质检到专题制图的完整流程。</p></div>
          <div class="about-card reveal"><div class="ac-icon">◇</div><h4>WebGIS 开发</h4><p>掌握 HTML/CSS/JavaScript、Vue 3、TypeScript，能对接瓦片、WMS/WMTS 与空间服务。</p></div>
          <div class="about-card reveal"><div class="ac-icon">◇</div><h4>三维可视化</h4><p>了解 Three.js / WebGL 与多视图几何重建，能把点云与模型做成可交互的三维场景。</p></div>
        </div>
        <div class="about-contact reveal"><span>求职意向：GIS 开发 / WebGIS 前端 / 地图开发实习</span><span>📧 m13506285915@163.com</span></div>
        <div class="about-foot reveal"><span>数字敦煌 · 一个 GIS 学生的空间叙事实验</span><span>© 2026 · Made with Vue3 + Three.js + OpenLayers</span></div>
      </div>
    </section>
  </div>
</template>
