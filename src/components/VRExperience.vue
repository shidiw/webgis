<script setup lang="ts">
import { ref, onMounted, onUnmounted, watch, nextTick } from 'vue'
import * as THREE from 'three'
import Map from 'ol/Map'
import View from 'ol/View'
import TileLayer from 'ol/layer/Tile'
import VectorLayer from 'ol/layer/Vector'
import VectorSource from 'ol/source/Vector'
import XYZ from 'ol/source/XYZ'
import Feature from 'ol/Feature'
import Point from 'ol/geom/Point'
import Style from 'ol/style/Style'
import CircleStyle from 'ol/style/Circle'
import Fill from 'ol/style/Fill'
import Stroke from 'ol/style/Stroke'
import Text from 'ol/style/Text'
import { fromLonLat } from 'ol/proj'

type Spot = {
  id: string; name: string; lng: number; lat: number
  scene: 'mogao' | 'crescent' | 'yumen' | 'yardang' | 'digital' | 'yangguan' | 'greatwall' | 'cliff' | 'yulin' | 'mountain' | 'river' | 'mingsha'
}
const spots: Spot[] = [
  { id: 'mogao', name: '莫高窟九层楼', lng: 94.8042, lat: 40.0379, scene: 'mogao' },
  { id: 'crescent', name: '鸣沙山月牙泉', lng: 94.6682, lat: 40.0836, scene: 'crescent' },
  { id: 'yumen', name: '玉门关', lng: 93.8635, lat: 40.3587, scene: 'yumen' },
  { id: 'yardang', name: '雅丹魔鬼城', lng: 93.1728, lat: 40.5206, scene: 'yardang' },
  { id: 'digital', name: '数字展示中心', lng: 94.6712, lat: 40.1289, scene: 'digital' },
  { id: 'yangguan', name: '阳关', lng: 94.0919, lat: 39.9083, scene: 'yangguan' },
  { id: 'hanyangling', name: '汉长城遗址', lng: 93.8833, lat: 40.3667, scene: 'greatwall' },
  { id: 'xqfodong', name: '西千佛洞', lng: 94.2833, lat: 40.1167, scene: 'cliff' },
  { id: 'yulin', name: '榆林窟', lng: 95.8833, lat: 40.1167, scene: 'yulin' },
  { id: 'sanwei', name: '三危山', lng: 94.8833, lat: 40.0667, scene: 'mountain' },
  { id: 'dangquan', name: '宕泉河谷', lng: 94.8167, lat: 40.0167, scene: 'river' },
  { id: 'mingsha', name: '鸣沙山主峰', lng: 94.6833, lat: 40.0833, scene: 'mingsha' },
]
const vrTexts: Record<string, string> = {
  mogao: '第96窟九层楼：通高约 45 m、底层面阔 14.4 m、进深 15.5 m，下七层依崖、上两层八角攒尖顶，内藏 35.5 m 弥勒大佛。模型按 1:5 比例复原形制。',
  digital: '数字展示中心以球幕展示洞窟。此处以莫高窟地标九层楼的实测形制 demonstrate 几何重建 + 纹理映射：先采集几何，再贴真实壁画纹理。',
  crescent: '月牙泉被鸣沙山环抱，沙水共生。三维场景用曲面重建沙丘形态，再叠加影像纹理，让你足不出户就能看见这片沙漠奇观。',
  yumen: '玉门关小方盘城：城垣东西 24.5 m、南北 26.4 m、残高 9.7 m，下宽 5 m 上宽 3 m，西北各开一门，黄土夯筑。按 1:4 比例复原。',
  yardang: '雅丹魔鬼城的风蚀垄槽形态奇特，三维重建用点云数据生成地形网格，再贴上岩石纹理，模拟风蚀后的地貌。',
  yangguan: '阳关是汉代通往西域的南道关口，"西出阳关无故人"即指此地。三维复原了关城夯土残垣与烽燧，重现丝路关隘的苍茫。',
  hanyangling: '汉长城遗址是敦煌境内保存最完整的汉代烽燧线，夯土夹芦苇层叠筑成。三维重建还原了烽燧与墙体的层理结构。',
  xqfodong: '西千佛洞开凿于党河崖壁，是莫高窟的姊妹窟。三维场景按崖壁窟群形态复原，展现早期洞窟的营造序列。',
  yulin: '榆林窟坐落于榆林河谷，以精美的西夏壁画著称。三维复原了河谷崖壁与窟檐，呈现石窟与自然的空间关系。',
  sanwei: '三危山是敦煌的地理坐标，莫高窟背靠此山。"危峰东峙"为敦煌八景之一，三维重建表现其山体与石窟的选址关系。',
  dangquan: '宕泉河自窟前流过，是莫高窟千年营建的水源命脉。三维场景还原了河谷与绿洲，讲清"为什么是这里"的选址逻辑。',
  mingsha: '鸣沙山绵延四十里，流沙环抱月牙泉千年不掩。三维场景用曲面重建沙丘起伏，表现风沙搬运的地形形态。',
}

const active = ref<Spot>(spots[0])
const mapEl = ref<HTMLElement | null>(null)
const vrEl = ref<HTMLElement | null>(null)
const autoRotate = ref(true)
let map: Map | null = null
let markerLayer: VectorLayer<VectorSource> | null = null
let renderer: THREE.WebGLRenderer | null = null
let scene: THREE.Scene | null = null
let camera: THREE.PerspectiveCamera | null = null
let raf = 0
let modelGroup: THREE.Group | null = null
let dragYaw = 0, targetYaw = 0, dragging = false, lastX = 0

const gaode = new XYZ({
  url: 'https://webrd0{1-4}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=7&x={x}&y={y}&z={z}',
  crossOrigin: 'anonymous', maxZoom: 18,
})

/** 程序化纹理：模拟壁画/砖石/沙岩表面 */
function makeTexture(base: string, seed: number) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256
  const g = c.getContext('2d')!
  g.fillStyle = base; g.fillRect(0, 0, 256, 256)
  let s = seed
  for (let i = 0; i < 900; i++) {
    s = (s * 9301 + 49297) % 233280; const r = s / 233280
    g.fillStyle = `rgba(${20 + r * 60},${10 + r * 40},${5 + r * 30},${0.05 + r * 0.2})`
    g.fillRect((r * 256), ((s % 233) / 233 * 256), 3 + r * 22, 3 + r * 22)
  }
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}

/** 每个景点对应的真实照片背景（项目内实景素材）——同一张素材配不同色调，绝不出现两个场景背景完全一样 */
const scenePhoto: Record<string, string> = {
  mogao: '/images/dunhuang-cover.webp',
  yulin: '/images/mural-feitian.png',
  cliff: '/images/cave-interior.webp',
  digital: '/images/dunhuang-sunset.webp',
  crescent: '/images/dunhuang-desert.jpg',
  yumen: '/images/dunhuang-cover.webp',
  yardang: '/images/dunhuang-desert.jpg',
  yangguan: '/images/dunhuang-sunset.webp',
  greatwall: '/images/cave-interior.webp',
  mountain: '/images/dunhuang-sunset.webp',
  river: '/images/dunhuang-cover.webp',
  mingsha: '/images/dunhuang-desert.jpg',
}
/** 背景幕色调滤镜：让复用同一素材的场景也能一眼区分 */
const sceneTint: Record<string, number> = {
  mogao: 0xffffff, yulin: 0xf3e0c0, cliff: 0xcfe3dd, digital: 0xffd9b0,
  crescent: 0xfff3d6, yumen: 0xd9c6a0, yardang: 0xb98f6a, yangguan: 0xffd2a8,
  greatwall: 0xcfd9c4, mountain: 0xe8b98a, river: 0xd6e6cf, mingsha: 0xffdfae,
}
let photoLoader: THREE.TextureLoader | null = null

/** 真实照片背景幕：置于场景后方，营造真实地物氛围 */
function addBackdrop(g: THREE.Group, spot: Spot) {
  if (!photoLoader) photoLoader = new THREE.TextureLoader()
  const tex = photoLoader.load(scenePhoto[spot.scene] || '/images/dunhuang-desert.jpg')
  tex.colorSpace = THREE.SRGBColorSpace
  const mat = new THREE.MeshBasicMaterial({ map: tex, fog: false, side: THREE.DoubleSide, color: sceneTint[spot.scene] || 0xffffff })
  // 大平面竖立于场景后方（-z），相机从 +z 看向 -z
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(90, 52), mat)
  bg.position.set(0, 16, -34)
  g.add(bg)
}

/** 根据景点类型建不同的三维模型：几何体 + 纹理贴图 */
function buildModel(spot: Spot) {
  if (!scene || !modelGroup) return
  scene.remove(modelGroup)
  modelGroup = new THREE.Group()
  const g = modelGroup
  addBackdrop(g, spot)

  if (spot.scene === 'mogao' || spot.scene === 'digital') {
    /*
     * 九层楼（第96窟）实测参数（敦煌研究院 / 百科）：
     *   通高约 45 m、底层面阔约 14.4 m、进深约 15.5 m
     *   下七层依崖而建、上两层八角攒尖顶；窟内弥勒大佛高 35.5 m
     * 场景按 1:5 缩放（45 m → 9 单位），层面阔 14.4 m → 2.88 单位。
     */
    const S = 0.2  // 1 米 = 0.2 场景单位
    const redMat = new THREE.MeshStandardMaterial({ color: '#9e3b2a', roughness: 0.7 })
    const goldMat = new THREE.MeshStandardMaterial({ color: '#C9A24B', metalness: 0.5, roughness: 0.5 })
    const roofMat = new THREE.MeshStandardMaterial({ color: '#3a2a1e', roughness: 0.9 })
    const woodMat = new THREE.MeshStandardMaterial({ map: makeTexture('#7a3b2e', 5), roughness: 0.85 })
    // 崖壁（依山而建）：宽 18 m、高 40 m
    const rock = new THREE.Mesh(new THREE.BoxGeometry(18 * S, 40 * S, 12 * S), new THREE.MeshStandardMaterial({ map: makeTexture('#8a6a48', 3), roughness: 1 }))
    rock.position.set(0, 40 * S / 2 - 0.8, -7 * S); g.add(rock)
    // 下七层：逐层收分，底层面阔 14.4 m、进深 15.5 m
    const H7 = 32 * S  // 下七层约 32 m
    for (let i = 0; i < 7; i++) {
      const w = (14.4 - i * 0.9) * S
      const d = (15.5 - i * 0.9) * S
      const y = 0.2 + i * (H7 / 7) + (H7 / 7) / 2
      const floor = new THREE.Mesh(new THREE.BoxGeometry(w, H7 / 7 * 0.82, d), woodMat)
      floor.position.y = y; g.add(floor)
      ;[-1, 1].forEach((sx) => [-1, 1].forEach((sz) => {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.045 * S * 10, 0.045 * S * 10, H7 / 7 * 0.82, 8), redMat)
        col.position.set(sx * w * 0.44, y, sz * d * 0.44); g.add(col)
      }))
      // 窗棂
      const win = new THREE.Mesh(new THREE.BoxGeometry(w * 0.5, H7 / 7 * 0.5, 0.02), goldMat)
      win.position.set(0, y, d * 0.5 + 0.01); g.add(win)
      // 斗拱 + 飞檐
      const bracket = new THREE.Mesh(new THREE.BoxGeometry(w * 1.08, 0.06, d * 1.05), goldMat)
      bracket.position.y = y + H7 / 7 * 0.42; g.add(bracket)
      const eave = new THREE.Mesh(new THREE.ConeGeometry(w * 0.82, 0.18, 4), roofMat)
      eave.position.y = y + H7 / 7 * 0.55; eave.rotation.y = Math.PI / 4; g.add(eave)
    }
    // 上两层：八角攒尖顶（用 CylinderGeometry 8 边模拟八角楼身 + 攒尖锥顶）
    const upperBase = 0.2 + H7
    for (let i = 0; i < 2; i++) {
      const r = (5.2 - i * 0.7) * S
      const oct = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.9, r, 1.1, 8), woodMat)
      oct.position.y = upperBase + 0.55 + i * 1.2; g.add(oct)
      const eave = new THREE.Mesh(new THREE.ConeGeometry(r * 1.25, 0.22, 8), roofMat)
      eave.position.y = upperBase + 1.15 + i * 1.2; g.add(eave)
    }
    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.7 * S * 4, 1.0, 8), roofMat)
    spire.position.y = upperBase + 2.4 + 0.5; g.add(spire)
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), goldMat)
    finial.position.y = upperBase + 2.4 + 1.05; g.add(finial)
    // 底层中央大佛龛（35.5 m 大佛以金色坐佛示意，透过一层门洞可见）
    const buddha = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12), new THREE.MeshStandardMaterial({ color: '#C9A24B', metalness: 0.4, roughness: 0.6 }))
    buddha.scale.y = 1.4; buddha.position.set(0, 1.0, 15.5 * S * 0.5 - 0.15); g.add(buddha)
  } else if (spot.scene === 'crescent') {
    // 沙丘 + 月牙泉水面
    const sand = makeTexture('#c9a24b', 7)
    for (let i = 0; i < 5; i++) {
      const dune = new THREE.Mesh(new THREE.SphereGeometry(3 + i * 0.6, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ map: sand, roughness: 1 }))
      dune.position.set((i - 2) * 2.6, -0.6, -1 + Math.abs(i - 2) * 0.5)
      dune.scale.y = 0.55; g.add(dune)
    }
    const water = new THREE.Mesh(new THREE.CircleGeometry(1.8, 32), new THREE.MeshStandardMaterial({ color: '#2E8B84', metalness: 0.5, roughness: 0.15 }))
    water.rotation.x = -Math.PI / 2; water.position.set(0, -0.4, 1.2); water.scale.set(1, 0.5, 1); g.add(water)
  } else if (spot.scene === 'yumen') {
    /*
     * 玉门关小方盘城实测（酒泉市政府 / 百度百科 / 央视网）：
     *   城垣东西长 24.5 m、南北宽 26.4 m、残高 9.7 m
     *   城墙下宽 5 m、上宽 3 m（收分），西、北各开一门，面积约 633 m²
     * 场景按 1:4 缩放：24.5 m → 6.1 单位，26.4 m → 6.6 单位，9.7 m → 2.4 单位
     */
    const S = 0.25
    const W = 24.5 * S, D = 26.4 * S, H = 9.7 * S, BOT = 5 * S, TOP = 3 * S
    const wallMat = new THREE.MeshStandardMaterial({ map: makeTexture('#9a7a52', 11), roughness: 1 })
    const darkMat = new THREE.MeshStandardMaterial({ color: '#2a1e14', roughness: 1 })
    // 夯土墙：用 trapezoid 截面（下宽上窄）以 BoxGeometry 近似 + 收分层
    const wall = (w: number, d: number, x: number, z: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, H, d), wallMat)
      m.position.set(x, H / 2 - 0.6, z); g.add(m)
      // 顶部收分压顶（模拟上宽 3 m）
      const cap = new THREE.Mesh(new THREE.BoxGeometry(w * 0.6, 0.12, d * 0.6), wallMat)
      cap.position.set(x, H - 0.58, z); g.add(cap)
    }
    wall(W, BOT, 0, -D / 2); wall(W, BOT, 0, D / 2)
    wall(BOT, D, -W / 2, 0); wall(BOT, D, W / 2, 0)
    // 北门、西门（两个门洞）
    ;[[0, -D / 2], [-W / 2, 0]].forEach(([x, z]) => {
      const gate = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.8, BOT + 0.1), darkMat)
      gate.position.set(x, 0.3, z); g.add(gate)
    })
    // 夯层：横向细带（夯层厚 0.05~0.1 m，示意层理）
    for (let i = 0; i < 16; i++) {
      const y = -0.55 + i * (H / 16)
      ;[[W, BOT, 0, -D / 2], [W, BOT, 0, D / 2], [BOT, D, -W / 2, 0], [BOT, D, W / 2, 0]].forEach(([w, d, x, z]) => {
        const layer = new THREE.Mesh(new THREE.BoxGeometry((w as number) + 0.04, 0.05, (d as number) + 0.04),
          new THREE.MeshStandardMaterial({ color: i % 2 ? '#7a5c38' : '#8a6a44' }))
        layer.position.set(x as number, y, z as number); g.add(layer)
      })
    }
    // 四角角墩
    ;[-1, 1].forEach((sx) => [-1, 1].forEach((sz) => {
      const t = new THREE.Mesh(new THREE.BoxGeometry(1.1, H * 1.15, 1.1), wallMat)
      t.position.set(sx * W / 2, H * 0.55, sz * D / 2); g.add(t)
    }))
  } else if (spot.scene === 'yangguan') {
    // 阳关烽燧（墩墩山烽火台）：残高 4.7 m、上宽南北 8 m 东西 6.8 m、底宽南北 8.8 m 东西 7.5 m
    const S = 0.55
    const mat = new THREE.MeshStandardMaterial({ map: makeTexture('#9a7a52', 21), roughness: 1 })
    const base = new THREE.Mesh(new THREE.CylinderGeometry(4.2 * S, 4.4 * S, 4.7 * S, 4), mat)
    base.rotation.y = Math.PI / 4; base.position.set(0, 4.7 * S / 2 - 0.6, 0); g.add(base)
    // 顶部女墙残迹
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2
      const seg = new THREE.Mesh(new THREE.BoxGeometry(3.4 * S, 0.5, 0.35), mat)
      seg.position.set(Math.cos(a) * 2.0 * S, 4.7 * S - 0.5, Math.sin(a) * 2.0 * S)
      seg.rotation.y = -a; g.add(seg)
    }
  } else if (spot.scene === 'greatwall') {
    // 汉长城：砂砾石夹芦苇/红柳间层叠压筑，保存段残高 3.25 m、基宽 3 m、上宽 1 m
    const S = 0.6
    const span = 9
    const soil = new THREE.MeshStandardMaterial({ map: makeTexture('#9a8258', 23), roughness: 1 })
    const reed = new THREE.MeshStandardMaterial({ color: '#a68a4e', roughness: 1 })
    const wall = new THREE.Mesh(new THREE.BoxGeometry(span, 3.25 * S, 3 * S), soil)
    wall.position.set(0, 3.25 * S / 2 - 0.6, 0); g.add(wall)
    // 芦苇夹层：每 0.4 m 一道横向层
    for (let i = 0; i < 7; i++) {
      const layer = new THREE.Mesh(new THREE.BoxGeometry(span + 0.05, 0.06, 3 * S + 0.05), reed)
      layer.position.y = -0.5 + i * 0.42; g.add(layer)
    }
    // 烽燧：方形夯土台
    const tower = new THREE.Mesh(new THREE.BoxGeometry(3.2, 4.2, 3.2), soil)
    tower.position.set(span / 2 - 1, 1.6, 0); g.add(tower)
  } else if (spot.scene === 'cliff') {
    // 窟群崖壁：党河/榆林河谷崖壁开凿的洞窟序列（西千佛洞、榆林窟）
    const S = 0.5
    const cliff = new THREE.Mesh(new THREE.BoxGeometry(12, 8, 4), new THREE.MeshStandardMaterial({ map: makeTexture('#8a6a48', 27), roughness: 1 }))
    cliff.position.set(0, 3.4, -2); g.add(cliff)
    const holeMat = new THREE.MeshStandardMaterial({ color: '#2a1e14', roughness: 1 })
    for (let i = 0; i < 8; i++) {
      const hole = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.5, 0.15), holeMat)
      hole.position.set(-5 + i * 1.45, 1.6 + (i % 3) * 1.6, 0.05); g.add(hole)
      // 窟檐
      const eave = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.12, 0.5), new THREE.MeshStandardMaterial({ color: '#7a3b2e', roughness: 0.9 }))
      eave.position.set(-5 + i * 1.45, 2.45 + (i % 3) * 1.6, 0.25); g.add(eave)
    }
    // 河流
    const river = new THREE.Mesh(new THREE.PlaneGeometry(14, 2.2), new THREE.MeshStandardMaterial({ color: '#2E8B84', metalness: 0.4, roughness: 0.25 }))
    river.rotation.x = -Math.PI / 2; river.position.set(0, -0.55, 3); g.add(river)
  } else if (spot.scene === 'yulin') {
    // 榆林窟：榆林河谷.red崖壁 + 稀疏窟龛 + 河谷绿树，区别于党河崖壁的西千佛洞
    const S = 0.5
    const cliff = new THREE.Mesh(new THREE.BoxGeometry(13, 9, 4), new THREE.MeshStandardMaterial({ map: makeTexture('#a0613c', 51), roughness: 1 }))
    cliff.position.set(0, 3.9, -2); g.add(cliff)
    const holeMat = new THREE.MeshStandardMaterial({ color: '#2a1e14', roughness: 1 })
    const eaveMat = new THREE.MeshStandardMaterial({ color: '#6b3b2e', roughness: 0.9 })
    // 榆林窟洞窟少而集中（现存 43 窟），分上下两层错落分布
    for (let i = 0; i < 5; i++) {
      const x = -4.5 + i * 2.3
      const y = 1.7 + (i % 2) * 2.9
      const hole = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.7, 0.16), holeMat)
      hole.position.set(x, y, 0.05); g.add(hole)
      const eave = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.14, 0.6), eaveMat)
      eave.position.set(x, y + 1.0, 0.28); g.add(eave)
    }
    // 榆林河
    const river = new THREE.Mesh(new THREE.PlaneGeometry(15, 2.6), new THREE.MeshStandardMaterial({ color: '#2E8B84', metalness: 0.4, roughness: 0.25 }))
    river.rotation.x = -Math.PI / 2; river.position.set(0, -0.55, 3.4); g.add(river)
    // 河谷绿洲：杨树
    const green = new THREE.MeshStandardMaterial({ color: '#6f8f4a', roughness: 1 })
    for (let i = 0; i < 7; i++) {
      const tree = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.7, 6), green)
      tree.position.set(-6 + i * 2, 0.25, 2.2 + (i % 2) * 0.6); g.add(tree)
    }
  } else if (spot.scene === 'mountain') {
    // 三危山：敦煌南山屏障，"危峰东峙"
    const rock = new THREE.MeshStandardMaterial({ map: makeTexture('#8a6a48', 31), roughness: 1 })
    for (let i = 0; i < 6; i++) {
      const h = 2.5 + (i % 3) * 1.2
      const peak = new THREE.Mesh(new THREE.ConeGeometry(2.2 - i * 0.15, h, 5), rock)
      peak.position.set((i - 2.5) * 2.0, h / 2 - 0.6, (i % 2) * 1.2 - 0.6); g.add(peak)
    }
  } else if (spot.scene === 'river') {
    // 宕泉河谷：莫高窟千年营建的水源，河谷 + 绿洲 + 窟群崖壁
    const river = new THREE.Mesh(new THREE.PlaneGeometry(3, 14), new THREE.MeshStandardMaterial({ color: '#2E8B84', metalness: 0.4, roughness: 0.25 }))
    river.rotation.x = -Math.PI / 2; river.position.set(0, -0.55, 0); g.add(river)
    const green = new THREE.MeshStandardMaterial({ color: '#6a8a4a', roughness: 1 })
    for (let i = 0; i < 10; i++) {
      const tree = new THREE.Mesh(new THREE.ConeGeometry(0.4, 1.4, 6), green)
      tree.position.set((i % 2 ? 1 : -1) * (2.0 + Math.random() * 0.8), 0.2, -5 + i * 1.1); g.add(tree)
    }
    const cliff = new THREE.Mesh(new THREE.BoxGeometry(3, 5, 12), new THREE.MeshStandardMaterial({ map: makeTexture('#8a6a48', 33), roughness: 1 }))
    cliff.position.set(-4, 1.9, 0); g.add(cliff)
  } else if (spot.scene === 'mingsha') {
    // 鸣沙山主峰：高耸沙山 + 沙脊线，与月牙泉（沙丘环水）区分
    const sand = makeTexture('#c9a24b', 7)
    for (let i = 0; i < 6; i++) {
      const h = 2.6 + (i % 3) * 1.1
      const dune = new THREE.Mesh(new THREE.SphereGeometry(3.2 + i * 0.4, 28, 18, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ map: sand, roughness: 1 }))
      dune.position.set((i - 2.5) * 2.4, -0.6, -1.5 + Math.abs(i - 2.5) * 0.4)
      dune.scale.y = 0.85 + (i % 3) * 0.12; dune.rotation.y = i * 0.5; g.add(dune)
    }
  } else {
    // 雅丹：风蚀垄槽群——拉长的不规则土墩 + 顶部风蚀帽 + 层理
    const rock = makeTexture('#7a5a3c', 19)
    const dark = new THREE.MeshStandardMaterial({ color: '#5a4028', roughness: 1 })
    for (let i = 0; i < 14; i++) {
      const h = 1.0 + (i % 5) * 0.65
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 1.0, h, 7), new THREE.MeshStandardMaterial({ map: rock, roughness: 1 }))
      m.position.set(((i * 7) % 9 - 4) * 1.3, h / 2 - 0.6, ((i * 5) % 7 - 3) * 1.5)
      m.scale.x = 1.5; m.rotation.y = i * 0.7; g.add(m)
      // 顶部坚硬风蚀帽
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.34, 0.14, 7), dark)
      cap.position.set(m.position.x, h - 0.55, m.position.z); cap.scale.x = 1.5; cap.rotation.y = i * 0.7; g.add(cap)
      // 横向层理
      for (let l = 0; l < 3; l++) {
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.62, 0.05, 7), dark)
        band.position.set(m.position.x, 0.1 + l * (h / 3.4), m.position.z)
        band.scale.x = 1.5; band.rotation.y = i * 0.7; g.add(band)
      }
    }
  }
  // 无边界沙地：大面积平面 + 雾效融入背景，塔自然立于地面，不再像嵌在圆盘上
  const groundMat = new THREE.MeshStandardMaterial({ map: makeTexture('#cbb08a', 42), color: '#dcc9a8', roughness: 1 })
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), groundMat)
  ground.rotation.x = -Math.PI / 2; ground.position.y = 0; g.add(ground)
  scene.add(g)
  // 按场景体量自适应相机：高楼看远看高，矮遗址看近看低
  if (camera) {
    const tall = spot.scene === 'mogao' || spot.scene === 'digital' || spot.scene === 'cliff'
    camera.position.set(0, tall ? 5.2 : 2.8, tall ? 16 : 11)
    camera.lookAt(0, tall ? 3.6 : 1.2, 0)
  }
}

onMounted(() => {
  // 左侧地图
  if (mapEl.value) {
    markerLayer = new VectorLayer({ source: new VectorSource(), declutter: true })
    map = new Map({ target: mapEl.value, layers: [new TileLayer({ source: gaode }), markerLayer], view: new View({ center: fromLonLat([94.5, 40.1]), zoom: 9 }) })
    const src = markerLayer.getSource()!
    spots.forEach((s) => {
      src.addFeature(new Feature({ geometry: new Point(fromLonLat([s.lng, s.lat])), spot: s }))
    })
    // 视野自动框住全部景点，让主要要素均匀铺在地图主体区；留白收紧让点位更舒展
    const fitMap = () => {
      const ext = src.getExtent()
      if (ext && ext.every(Number.isFinite) && map) {
        map.updateSize()
        map.getView().fit(ext, { size: map.getSize(), padding: [60, 72, 60, 72], duration: 400, maxZoom: 9 })
      }
    }
    nextTick(() => setTimeout(fitMap, 100))
    // 隐藏章节首次可见时尺寸会变，用 ResizeObserver 在稳定后重框，避免地图扁/点位挤
    if (mapEl.value && typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => { fitMap() })
      ro.observe(mapEl.value)
    }
    markerLayer.setStyle((feature) => {
      const s = feature.get('spot') as Spot
      const on = s?.id === active.value.id
      return new Style({
        image: new CircleStyle({ radius: on ? 9 : 6, fill: new Fill({ color: on ? '#C8623A' : '#2E8B84' }), stroke: new Stroke({ color: '#fff', width: 2 }) }),
        // 地名标注：白描边 + declutter 自动避让，不压盖
        text: new Text({
          text: s?.name || '',
          offsetY: -13,
          font: on ? '700 12px "Microsoft YaHei",sans-serif' : '600 10px "Microsoft YaHei",sans-serif',
          fill: new Fill({ color: on ? '#8a2f16' : '#2b4a45' }),
          stroke: new Stroke({ color: '#fff', width: 3 }),
          padding: [2, 2, 2, 2],
          declutterMode: 'declutter',
        }),
      })
    })
    map.on('pointermove', (e) => {
      if (e.dragging) return
      const f = map!.forEachFeatureAtPixel(e.pixel, (feat) => feat, { layerFilter: (l) => l === markerLayer, hitTolerance: 8 })
      mapEl.value!.style.cursor = f ? 'pointer' : 'grab'
      // 悬停即切换右侧场景：无需点击，鼠标停在哪个景点就展示对应三维场景；默认开场为莫高窟九层楼
      if (f) {
        const s = f.get('spot') as Spot
        if (s && s.id !== active.value.id) { active.value = s; selectSpot(s, true) }
      }
    })
    map.on('singleclick', (e) => {
      const f = map!.forEachFeatureAtPixel(e.pixel, (feat) => feat, { layerFilter: (l) => l === markerLayer, hitTolerance: 8 })
      if (f) { const s = f.get('spot') as Spot; if (s) { active.value = s; selectSpot(s, true) } }
    })
  }
  // 右侧 VR 场景
  if (vrEl.value) {
    scene = new THREE.Scene()
    scene.background = new THREE.Color('#d9c6a8')
    // 雾效让远处沙地融入背景，地面无边界、塔自然落地
    scene.fog = new THREE.Fog('#d9c6a8', 22, 62)
    camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
    camera.position.set(0, 4.2, 15)
    camera.lookAt(0, 3, 0)
    renderer = new THREE.WebGLRenderer({ antialias: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    vrEl.value.appendChild(renderer.domElement)
    scene.add(new THREE.AmbientLight(0xffe6c0, 0.9))
    const dl = new THREE.DirectionalLight(0xffffff, 1.1); dl.position.set(4, 9, 6); scene.add(dl)
    modelGroup = new THREE.Group()
    buildModel(active.value)
    const el = renderer.domElement
    el.addEventListener('pointerdown', (e: PointerEvent) => { dragging = true; lastX = e.clientX; el.setPointerCapture(e.pointerId) })
    el.addEventListener('pointermove', (e: PointerEvent) => { if (!dragging) return; targetYaw -= (e.clientX - lastX) * 0.01; lastX = e.clientX })
    el.addEventListener('pointerup', (e: PointerEvent) => { dragging = false; el.releasePointerCapture(e.pointerId) })
    resize()
    window.addEventListener('resize', resize)
    animate()
  }
})

function selectSpot(s: Spot, _speak: boolean) {
  active.value = s
  buildModel(s)
}
function resize() {
  if (!vrEl.value || !renderer || !camera) return
  const w = vrEl.value.clientWidth, h = vrEl.value.clientHeight
  renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix()
}
function animate() {
  raf = requestAnimationFrame(animate)
  if (autoRotate.value && !dragging) targetYaw += 0.003
  dragYaw += (targetYaw - dragYaw) * 0.1
  if (modelGroup) {
    modelGroup.rotation.y = dragYaw
    modelGroup.position.y = Math.sin(Date.now() / 900) * 0.06
  }
  renderer?.render(scene!, camera!)
}
onUnmounted(() => {
  cancelAnimationFrame(raf)
  window.removeEventListener('resize', resize)
  renderer?.dispose()
  if (renderer?.domElement?.parentNode) renderer.domElement.parentNode.removeChild(renderer.domElement)
})
</script>

<template>
  <div class="vr-panel">
    <div class="vr-head">
      <div>
        <div class="vr-kicker">STEP 03 · 看什么</div>
        <h3>VR 虚拟游览：没去过，也能身临其境</h3>
        <p>左侧地图分布着景点，悬停或点击即可在右侧切换对应的三维场景——几何建模 + 纹理贴图 + 三维重建，带用户提前"走"一遍。</p>
      </div>
      <button class="vr-auto" :class="{ on: autoRotate }" @click="autoRotate = !autoRotate">{{ autoRotate ? '⟳ 自动旋转' : '⏸ 已暂停' }}</button>
    </div>
    <div class="vr-body">
      <div class="vr-left">
        <div ref="mapEl" class="vr-map allow-scroll" />
        <div class="vr-map-hint">悬停 / 点击景点切换三维场景</div>
      </div>
      <div class="vr-right">
        <div ref="vrEl" class="vr-canvas allow-scroll" />
        <div class="vr-overlay">
          <div class="vo-tag">VR · 三维重建</div>
          <div class="vo-name">{{ active.name }}</div>
          <div class="vo-desc">{{ vrTexts[active.id] }}</div>
        </div>
        <div class="vr-drag-hint">拖拽旋转 · 观察几何与纹理</div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.vr-panel { width: 100%; }
.vr-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 20px; }
.vr-kicker { font-size: 11px; letter-spacing: 3px; color: var(--sand); margin-bottom: 8px; font-weight: 600; }
.vr-head h3 { font-family: var(--serif); font-size: 24px; margin: 0 0 8px; }
.vr-head p { font-size: 13px; line-height: 1.7; color: var(--ink-soft); margin: 0; white-space: nowrap; }
.vr-auto { flex: none; border: 1px solid var(--border); background: #fff; color: var(--ink-soft); border-radius: 18px; padding: 8px 14px; font-size: 11px; cursor: none; }
.vr-auto.on { border-color: var(--sand); color: var(--sand); }
.vr-body { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; margin-top: 22px; }
.vr-left { position: relative; }
.vr-map { height: 380px; border-radius: 12px; overflow: hidden; border: 3px solid #fff; box-shadow: 0 12px 30px rgba(60,40,25,0.14); }
.vr-map-hint { margin-top: 8px; font-size: 11px; color: var(--ink-soft); text-align: center; }
.vr-right { position: relative; border-radius: 12px; overflow: hidden; border: 3px solid #2B1F18; box-shadow: 0 12px 30px rgba(0,0,0,0.25); }
.vr-canvas { height: 380px; background: #d9c6a8; }
.vr-overlay { position: absolute; top: 14px; left: 16px; z-index: 3; }
.vo-tag { font-size: 10px; letter-spacing: 2px; color: var(--gold); background: rgba(30,22,17,0.6); padding: 4px 10px; border-radius: 12px; display: inline-block; }
.vo-name { font-family: var(--serif); font-size: 22px; color: #fff; text-shadow: 0 2px 10px rgba(0,0,0,0.6); margin-top: 8px; }
.vo-desc { max-width: 260px; margin-top: 8px; font-size: 11px; line-height: 1.7; color: #f0d9a8; background: rgba(30,22,17,0.55); border-radius: 8px; padding: 8px 10px; }
.vr-drag-hint { position: absolute; bottom: 12px; left: 50%; transform: translateX(-50%); z-index: 3; font-size: 10px; color: #fff; background: rgba(30,22,17,0.55); padding: 5px 12px; border-radius: 12px; white-space: nowrap; }
.vr-note { margin-top: 18px; display: flex; align-items: center; gap: 16px; background: rgba(46,139,132,0.08); border-left: 3px solid var(--teal); border-radius: 0 8px 8px 0; padding: 12px 16px; }
.vr-note b { font-size: 12px; color: var(--teal); flex: none; }
.vr-note span { font-size: 11px; color: var(--ink-soft); line-height: 1.7; }
@media (max-width: 900px) { .vr-body { grid-template-columns: 1fr; } .vr-head { flex-direction: column; } }
</style>
