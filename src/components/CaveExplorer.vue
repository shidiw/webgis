<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import * as THREE from 'three'
import { caves, type CaveScene } from '../utils/dunhuang'
import { api } from '../utils/api'

const emit = defineEmits<{ (e: 'hotspot', id: string): void }>()

const host = ref<HTMLElement | null>(null)
const activeCave = ref<CaveScene>(caves[0])
const activeHot = ref<string | null>(null)
const cardOpen = ref(false)

/* 视角模式：外观全景 / 剖视内部 / 第一人称漫游 */
type ViewMode = 'exterior' | 'cutaway' | 'walk'
const viewMode = ref<ViewMode>('cutaway')
const entering = ref(false)
const nearHot = ref('')
const nearHotId = ref('')

/* 4 窟沿 X 轴排列的布局（米）——用甬道串联，可逐窟穿行 */
const LAYOUT = [
  { x: 0, w: 6.15, d: 6.3 },
  { x: 15, w: 6.6, d: 8.0 },
  { x: 30, w: 6.6, d: 6.6 },
  { x: 43, w: 2.9, d: 3.0 },
]
const activeIdx = computed(() => {
  const i = caves.findIndex((c) => c.id === activeCave.value.id)
  return i < 0 ? 0 : i
})

/* three 运行时 */
let renderer: THREE.WebGLRenderer
let scene: THREE.Scene
let camera: THREE.PerspectiveCamera
let raf = 0
let clock: THREE.Clock
let elapsed = 0

let world: THREE.Group                 // 含 4 窟、外壳、甬道、地面
let WG: THREE.Group                    // 当前 builder 工作 group
let shellGroups: THREE.Group[] = []    // 可切换显隐的建筑外壳
let doorSets: { left: THREE.Group; right: THREE.Group }[] = []
let hotspotMeshes: THREE.Mesh[] = []
let hotspotInfo: { id: string; title: string; pos: THREE.Vector3 }[] = []
const raycaster = new THREE.Raycaster()

/* 环绕相机参数 */
let yaw = 0, pitch = 0, targetYaw = 0, targetPitch = 0, radius = 7.4
let dragging = false, moved = false, downX = 0, downY = 0

/* 第一人称漫游参数 */
const EYE = 1.62                       // 人眼高度（米）
const walkPos = new THREE.Vector3(0, EYE, 4.2)
let walkYaw = 0, walkPitch = 0
const keys = new Set<string>()
let enterT = 0
const ENTER_DUR = 2.4
const enterFrom = new THREE.Vector3(0, EYE, 8.4)
const enterTo = new THREE.Vector3(0, EYE, 1.1)

/* 外观自由行走参数：站在窟前广场，WASD 走动、拖拽转向看外景布景 */
const extPos = new THREE.Vector3(20, 2.6, 18)
let extYaw = 0, extPitch = -0.06

/* 材质库（复用，避免重建泄漏） */
const loader = new THREE.TextureLoader()
function loadTex(path: string, rx = 1, ry = 1) {
  const t = loader.load(path, undefined, undefined, () => {})
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = THREE.RepeatWrapping
  t.wrapT = THREE.RepeatWrapping
  t.repeat.set(rx, ry)
  return t
}
const wallTex = () => loadTex('/images/mural-feitian.png', 1.2, 0.75)
const roofTex = () => loadTex('/images/cave-interior.webp')
const nicheDark = () => new THREE.MeshStandardMaterial({ color: '#241810', roughness: 1, side: THREE.DoubleSide })
const frameMat = () => new THREE.MeshStandardMaterial({ color: '#9c6b46', roughness: 0.92, side: THREE.DoubleSide })
const goldMat = new THREE.MeshStandardMaterial({ color: '#C9A24B', metalness: 0.35, roughness: 0.5 })
const robeMat = new THREE.MeshStandardMaterial({ color: '#a8624a', roughness: 0.9 })
const skinMat = new THREE.MeshStandardMaterial({ color: '#E8C9A0', roughness: 0.85 })

/* 工具：四点围成的四边形面片 */
function quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
    ...a.toArray(), ...b.toArray(), ...c.toArray(),
    ...a.toArray(), ...c.toArray(), ...d.toArray(),
  ]), 3))
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([
    0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1,
  ]), 2))
  g.computeVertexNormals()
  return g
}
function archShape(w: number, h: number) {
  const r = w / 2
  const straight = Math.max(0.02, h - r)
  const s = new THREE.Shape()
  s.moveTo(-r, 0); s.lineTo(-r, straight)
  s.absarc(0, straight, r, Math.PI, 0, true)
  s.lineTo(r, 0); s.closePath()
  return s
}
function archSolid(w: number, h: number, depth: number, mat: THREE.Material) {
  return new THREE.Mesh(new THREE.ExtrudeGeometry(archShape(w, h), { depth, bevelEnabled: false, curveSegments: 16 }), mat)
}
function archFrame(ow: number, oh: number, iw: number, ih: number, depth: number, mat: THREE.Material) {
  const outer = archShape(ow, oh)
  outer.holes.push(new THREE.Path(archShape(iw, ih).getPoints(24)))
  return new THREE.Mesh(new THREE.ExtrudeGeometry(outer, { depth, bevelEnabled: false, curveSegments: 16 }), mat)
}

/* 通用小构件 */
function monk(x: number, y: number, z: number, s = 1, ry = 0) {
  const g = new THREE.Group()
  const body = new THREE.Mesh(new THREE.ConeGeometry(0.26 * s, 0.5 * s, 12), robeMat)
  body.position.y = 0.25 * s; g.add(body)
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.13 * s, 12, 10), skinMat)
  head.position.y = 0.58 * s; g.add(head)
  const hood = new THREE.Mesh(new THREE.ConeGeometry(0.175 * s, 0.22 * s, 10), robeMat)
  hood.position.y = 0.67 * s; g.add(hood)
  g.position.set(x, y, z); g.rotation.y = ry
  WG.add(g)
}
function buddha(x: number, y: number, z: number, s = 1, crossLegged = false) {
  const g = new THREE.Group()
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.4 * s, 0.44 * s, 0.14 * s, 20), goldMat)
  base.position.y = 0.07 * s; g.add(base)
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.22 * s, 0.34 * s, 0.72 * s, 16), robeMat)
  body.position.y = 0.5 * s; g.add(body)
  if (!crossLegged) {
    [-1, 1].forEach((sg) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.13 * s, 0.42 * s, 0.16 * s), robeMat)
      leg.position.set(sg * 0.14 * s, 0.24 * s, 0.16 * s); g.add(leg)
    })
  }
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.17 * s, 16, 12), skinMat)
  head.position.y = 1.02 * s; g.add(head)
  const ushnisha = new THREE.Mesh(new THREE.SphereGeometry(0.09 * s, 12, 10), new THREE.MeshStandardMaterial({ color: '#2a1e14', roughness: 0.9 }))
  ushnisha.position.y = 1.17 * s; g.add(ushnisha)
  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.26 * s, 0.028 * s, 8, 24), goldMat)
  halo.position.set(0, 1.0 * s, -0.06 * s); g.add(halo)
  g.position.set(x, y, z); WG.add(g)
}
function flameCrest(cx: number, cy: number, z: number, w: number, count: number) {
  for (let i = 0; i < count; i++) {
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.13, 4), new THREE.MeshBasicMaterial({ color: '#C9A24B' }))
    f.position.set(cx - w / 2 + (i + 0.5) * (w / count), cy, z); WG.add(f)
  }
}

/** 通用房间外壳：四壁 + 地面 + 东壁正门；east/west 侧可开甬道门 */
function room(w: number, d: number, h: number, wallImg = wallTex(), side: { east?: boolean; west?: boolean } = {}) {
  const hw = w / 2, hd = d / 2
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ map: loadTex('/images/dunhuang-desert.jpg'), color: '#8a6a48', roughness: 1 }))
  floor.rotation.x = -Math.PI / 2; WG.add(floor)
  const mat = new THREE.MeshStandardMaterial({ map: wallImg, side: THREE.BackSide, roughness: 0.96 })
  const panel = (pw: number, x: number, z: number, ry: number, ph = h, y = h / 2) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), mat)
    m.position.set(x, y, z); m.rotation.y = ry; WG.add(m)
  }
  panel(w, 0, -hd, Math.PI)       // 西壁
  const dw = 1.4, dh = 2.25       // 侧门宽高
  if (side.east) {
    const seg = (d - dw) / 2
    panel(seg, hw, -(dw / 2 + seg / 2), Math.PI / 2, h, h / 2)
    panel(seg, hw, (dw / 2 + seg / 2), Math.PI / 2, h, h / 2)
    panel(dw, hw, 0, Math.PI / 2, h - dh, dh + (h - dh) / 2)
  } else panel(d, hw, 0, Math.PI / 2)
  if (side.west) {
    const seg = (d - dw) / 2
    panel(seg, -hw, -(dw / 2 + seg / 2), -Math.PI / 2, h, h / 2)
    panel(seg, -hw, (dw / 2 + seg / 2), -Math.PI / 2, h, h / 2)
    panel(dw, -hw, 0, -Math.PI / 2, h - dh, dh + (h - dh) / 2)
  } else panel(d, -hw, 0, -Math.PI / 2)
  const doorW = 1.3, doorH = Math.min(2.2, h - 0.4)  // 东壁正门
  const seg2 = (w - doorW) / 2
  panel(seg2, -(doorW / 2 + seg2 / 2), hd, 0)
  panel(seg2, doorW / 2 + seg2 / 2, hd, 0)
  panel(doorW, 0, hd, 0, h - doorH, doorH + (h - doorH) / 2)
  return { hw, hd }
}

/** 覆斗顶 + 藻井 */
function funnelRoof(w: number, d: number, h: number, top: number, cofferHalf: number) {
  const hw = w / 2, hd = d / 2, P = cofferHalf
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
  const mat = new THREE.MeshStandardMaterial({ map: roofTex(), side: THREE.DoubleSide, roughness: 0.95 })
  const slopes: [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3][] = [
    [V(-hw, h, -hd), V(hw, h, -hd), V(P, top, -P), V(-P, top, -P)],
    [V(hw, h, hd), V(-hw, h, hd), V(-P, top, P), V(P, top, P)],
    [V(hw, h, -hd), V(hw, h, hd), V(P, top, P), V(P, top, -P)],
    [V(-hw, h, hd), V(-hw, h, -hd), V(-P, top, -P), V(-P, top, P)],
  ]
  slopes.forEach(([a, b, c, d2]) => WG.add(new THREE.Mesh(quad(a, b, c, d2), mat)))
  const coffer = new THREE.Mesh(new THREE.PlaneGeometry(P * 2, P * 2), new THREE.MeshStandardMaterial({ color: '#6b4a33', side: THREE.DoubleSide, roughness: 1 }))
  coffer.rotation.x = Math.PI / 2; coffer.position.y = top - 0.012; WG.add(coffer)
  const cols = ['#B5654A', '#C9A24B', '#2E7D74', '#e8c87a', '#A8452F']
  cols.forEach((col, i) => {
    const r = P * 1.41 - i * (P * 0.25)
    const ring = new THREE.Mesh(new THREE.RingGeometry(Math.max(0.1, r - 0.13), r, 4), new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide }))
    ring.rotation.x = -Math.PI / 2; ring.rotation.z = Math.PI / 4
    ring.position.y = top - 0.024 - i * 0.012; WG.add(ring)
  })
  const lotus = new THREE.Mesh(new THREE.CircleGeometry(0.36, 20), new THREE.MeshBasicMaterial({ color: '#C9A24B', side: THREE.DoubleSide }))
  lotus.rotation.x = -Math.PI / 2; lotus.position.y = top - 0.09; WG.add(lotus)
  const inset = 0.42
  for (let i = 0; i < 8; i++) {
    const t = (i + 0.5) / 8
    monk(-hw + inset + t * (w - inset * 2), h + 0.02, -hd + inset, 0.3)
    monk(-hw + inset + t * (w - inset * 2), h + 0.02, hd - inset, 0.3)
  }
}

/* ========== 各洞窟内部 builder（按实测形制复原） ========== */

/** 第285窟：覆斗顶 + 西壁三龛 + 南北各四禅窟 + 中央土坛 */
function build285() {
  const w = 6.15, d = 6.3, h = 3.4, top = 4.7, hw = w / 2, hd = d / 2
  room(w, d, h, wallTex(), { east: true })
  funnelRoof(w, d, h, top, 1.2)
  const westNiche = (x: number, by: number, nw: number, nh: number, depth: number) => {
    const g = new THREE.Group()
    const inner = archSolid(nw, nh, depth, nicheDark()); inner.rotation.y = Math.PI; g.add(inner)
    const frame = archFrame(nw + 0.18, nh + 0.18, nw, nh, 0.09, frameMat()); frame.rotation.y = Math.PI; frame.position.z = 0.03; g.add(frame)
    g.position.set(x, by, -hd + 0.04); WG.add(g)
    flameCrest(x, by + nh + 0.08, -hd + 0.07, nw, Math.max(6, Math.round(nw / 0.14)))
  }
  westNiche(0, 0.95, 1.6, 2.15, 0.62)
  buddha(0, 1.02, -hd - 0.34, 1.05)
  buddha(-0.56, 1.04, -hd - 0.18, 0.62); buddha(0.56, 1.04, -hd - 0.18, 0.62)
  westNiche(-2.15, 1.18, 0.84, 1.2, 0.5); westNiche(2.15, 1.18, 0.84, 1.2, 0.5)
  monk(-2.15, 1.22, -hd - 0.26, 0.62); monk(2.15, 1.22, -hd - 0.26, 0.62)
  const cellZ = [-2.25, -0.75, 0.75, 2.25]
  cellZ.forEach((z) => {
    ;[-1, 1].forEach((side) => {
      const g = new THREE.Group()
      const inner = archSolid(0.94, 1.3, 0.72, nicheDark())
      const frame = archFrame(1.08, 1.44, 0.94, 1.3, 0.08, frameMat())
      frame.position.z = 0.03; g.add(inner, frame)
      g.position.set(side * (hw - 0.04), 0.3, z)
      g.rotation.y = side === 1 ? Math.PI / 2 : -Math.PI / 2
      WG.add(g)
      flameCrest(side * (hw - 0.06), 1.66, z, 0.9, 5)
      if (side === 1) monk(side * (hw - 0.5), 0.3, z, 0.6, -Math.PI / 2)
    })
  })
  const altar = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.3, 2.3), new THREE.MeshStandardMaterial({ color: '#7a5c3a', roughness: 1 }))
  altar.position.y = 0.15; WG.add(altar)
}

/** 第254窟：中心塔柱窟，前部人字披（带浮塑椽子）+ 后部平棋顶 + 塔柱四面开龛 */
function build254() {
  const w = 6.6, d = 8.0, h = 3.5, hw = w / 2, hd = d / 2
  room(w, d, h, wallTex(), { east: true, west: true })
  const gableMat = new THREE.MeshStandardMaterial({ map: roofTex(), side: THREE.DoubleSide, roughness: 0.95 })
  const ridge = 4.6
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
  const frontZ0 = 0.2, frontZ1 = hd
  WG.add(new THREE.Mesh(quad(V(-hw, h, frontZ0), V(0, ridge, frontZ0), V(0, ridge, frontZ1), V(-hw, h, frontZ1)), gableMat))
  WG.add(new THREE.Mesh(quad(V(0, ridge, frontZ0), V(hw, h, frontZ0), V(hw, h, frontZ1), V(0, ridge, frontZ1)), gableMat))
  const rafterMat = new THREE.MeshStandardMaterial({ color: '#8a5a38', roughness: 0.9 })
  for (let i = 0; i < 9; i++) {
    const z = frontZ0 + 0.35 + i * (frontZ1 - frontZ0 - 0.6) / 8
    ;[-1, 1].forEach((s) => {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(hw, 0.09, 0.09), rafterMat)
      beam.position.set(s * hw / 2, (h + ridge) / 2, z)
      beam.rotation.z = s * 0.33
      WG.add(beam)
    })
  }
  const flat = new THREE.Mesh(new THREE.PlaneGeometry(w, hd - frontZ0), new THREE.MeshStandardMaterial({ map: roofTex(), side: THREE.DoubleSide, roughness: 0.95 }))
  flat.rotation.x = Math.PI / 2; flat.position.set(0, h, -(frontZ0 + hd) / 2); WG.add(flat)
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
    const cell = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.32, 4), new THREE.MeshBasicMaterial({ color: '#B5654A', side: THREE.DoubleSide }))
    cell.rotation.x = -Math.PI / 2; cell.rotation.z = Math.PI / 4
    cell.position.set(-hw + 1.0 + i * (w - 2) / 3, h - 0.02, -hd + 0.8 + j * (hd - 1.2) / 2)
    WG.add(cell)
  }
  const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.7, h, 1.7), new THREE.MeshStandardMaterial({ map: wallTex(), roughness: 0.95 }))
  pillar.position.set(0, h / 2, -0.4); WG.add(pillar)
  const pz = -0.4
  const faceNiche = (x: number, z: number, ry: number, big: boolean) => {
    const g = new THREE.Group()
    const nw = big ? 1.1 : 0.72, nh = big ? 1.75 : 1.0
    g.add(archSolid(nw, nh, 0.12, nicheDark()))
    const fr = archFrame(nw + 0.14, nh + 0.14, nw, nh, 0.06, frameMat()); fr.position.z = 0.02; g.add(fr)
    g.position.set(x, big ? 1.1 : 1.4, z); g.rotation.y = ry; WG.add(g)
  }
  faceNiche(0, pz + 0.87, 0, true)
  faceNiche(0, pz - 0.87, Math.PI, false)
  faceNiche(0.87, pz, Math.PI / 2, false)
  faceNiche(-0.87, pz, -Math.PI / 2, false)
  buddha(0, 1.15, pz + 1.02, 0.85, true)
  ;[-1, 1].forEach((side) => {
    [-2.6, -1.5, -0.4, 0.7].forEach((z) => {
      const g = new THREE.Group()
      g.add(archSolid(0.6, 0.85, 0.1, nicheDark()))
      const fr = archFrame(0.72, 0.97, 0.6, 0.85, 0.05, frameMat()); fr.position.z = 0.02; g.add(fr)
      g.position.set(side * (hw - 0.04), 1.7, z)
      g.rotation.y = side === 1 ? Math.PI / 2 : -Math.PI / 2
      WG.add(g)
    })
  })
  const win = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.6), new THREE.MeshBasicMaterial({ color: '#3a2c22', side: THREE.DoubleSide }))
  win.position.set(0, h - 0.35, hd - 0.02); WG.add(win)
}

/** 第220窟：覆斗顶 + 西壁一龛 + 南北壁通壁经变 */
function build220() {
  const w = 6.6, d = 6.6, h = 3.6, top = 5.0, hd = d / 2
  room(w, d, h, wallTex(), { east: true, west: true })
  funnelRoof(w, d, h, top, 1.3)
  const g = new THREE.Group()
  g.add(archSolid(1.8, 2.3, 0.65, nicheDark()))
  const fr = archFrame(1.98, 2.48, 1.8, 2.3, 0.09, frameMat()); fr.position.z = 0.03; g.add(fr)
  g.position.set(0, 0.9, -hd + 0.04); WG.add(g)
  flameCrest(0, 3.28, -hd + 0.08, 1.8, 12)
  buddha(0, 1.05, -hd - 0.35, 1.1)
  monk(-0.7, 1.0, -hd - 0.15, 0.72); monk(0.7, 1.0, -hd - 0.15, 0.72)
  ;[-1, 1].forEach((s) => {
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.04, 8, 24), goldMat)
    halo.position.set(s * 1.7, 2.1, -hd + 0.06); WG.add(halo)
  })
  const muralMat = new THREE.MeshStandardMaterial({ map: wallTex(), side: THREE.BackSide, roughness: 0.95, transparent: true, opacity: 0.92 })
  ;[-1, 1].forEach((s) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(d - 0.6, h - 0.7), muralMat)
    m.position.set(s * (w / 2 - 0.02), h / 2, 0); m.rotation.y = s === 1 ? Math.PI / 2 : -Math.PI / 2
    WG.add(m)
  })
  const plaque = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.34, 0.05), new THREE.MeshStandardMaterial({ color: '#8a5a38', roughness: 0.9 }))
  plaque.position.set(0, h - 0.5, hd - 0.06); WG.add(plaque)
}

/** 第17窟：藏经洞影窟，近方形小室 + 覆斗顶 + 北壁禅床洪辩像 + 西壁告身碑 */
function build17() {
  const w = 2.9, d = 3.0, h = 2.7, top = 3.0, hd = d / 2, hw = w / 2
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ map: loadTex('/images/dunhuang-desert.jpg'), color: '#8a6a48', roughness: 1 }))
  floor.rotation.x = -Math.PI / 2; WG.add(floor)
  const plain = new THREE.MeshStandardMaterial({ color: '#b9a184', roughness: 1, side: THREE.BackSide })
  const panel = (pw: number, x: number, z: number, ry: number, ph = h, y = h / 2) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), plain)
    m.position.set(x, y, z); m.rotation.y = ry; WG.add(m)
  }
  panel(w, 0, -hd, Math.PI)
  panel(d, hw, 0, Math.PI / 2)
  const dw = 1.2, dh = 2.0, seg = (d - dw) / 2
  panel(seg, -hw, -(dw / 2 + seg / 2), -Math.PI / 2, h, h / 2)
  panel(seg, -hw, (dw / 2 + seg / 2), -Math.PI / 2, h, h / 2)
  panel(dw, -hw, 0, -Math.PI / 2, h - dh, dh + (h - dh) / 2)
  const doorW = 1.0, seg2 = (w - doorW) / 2
  panel(seg2, -(doorW / 2 + seg2 / 2), hd, 0); panel(seg2, doorW / 2 + seg2 / 2, hd, 0)
  funnelRoof(w, d, h, top, 0.55)
  const bed = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.34, 0.8), new THREE.MeshStandardMaterial({ color: '#8a6a48', roughness: 1 }))
  bed.position.set(0, 0.17, -hd + 0.55); WG.add(bed)
  monk(0, 0.34, -hd + 0.55, 1.35, Math.PI)
  const trunk = new THREE.MeshStandardMaterial({ color: '#5c4326', roughness: 1 })
  const leaf = new THREE.MeshStandardMaterial({ color: '#3c6b46', roughness: 1 })
  ;[-0.75, 0.75].forEach((x) => {
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 1.3, 8), trunk)
    t.position.set(x, 1.7, -hd + 0.06); WG.add(t)
    for (let i = 0; i < 3; i++) {
      const c = new THREE.Mesh(new THREE.SphereGeometry(0.34 - i * 0.05, 8, 6), leaf)
      c.position.set(x + (i - 1) * 0.18, 2.15 + i * 0.18, -hd + 0.06); WG.add(c)
    }
  })
  const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 0.22, 10), goldMat)
  bottle.position.set(-0.55, 1.55, -hd + 0.1); WG.add(bottle)
  const stele = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.5, 0.06), new THREE.MeshStandardMaterial({ color: '#6b5a48', roughness: 1 }))
  stele.position.set(-hw + 0.06, 1.15, 0.2); stele.rotation.y = Math.PI / 2; WG.add(stele)
}

const BUILDERS: Record<CaveScene['build'], () => void> = { c285: build285, c254: build254, c220: build220, c17: build17 }

/* ========== 完整封闭建筑外观 ========== */

/** 木构窟檐：立柱 + 柱础 + 横梁 + 斗拱 + 出檐瓦顶 + 匾额 */
function buildEaves(w: number, h: number, hd: number) {
  const wood = new THREE.MeshStandardMaterial({ color: '#8a5a38', roughness: 0.9 })
  const darkWood = new THREE.MeshStandardMaterial({ color: '#5a3c28', roughness: 0.9 })
  const tile = new THREE.MeshStandardMaterial({ color: '#4a4740', roughness: 0.95, side: THREE.DoubleSide })
  const doorW = 1.5
  ;[-1, 1].forEach((s) => {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 2.7, 12), wood)
    col.position.set(s * (doorW / 2 + 0.4), 1.35, hd + 0.42); WG.add(col)
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.2, 12), darkWood)
    base.position.set(s * (doorW / 2 + 0.4), 0.1, hd + 0.42); WG.add(base)
  })
  const beam = new THREE.Mesh(new THREE.BoxGeometry(doorW + 1.3, 0.24, 0.24), wood)
  beam.position.set(0, 2.72, hd + 0.42); WG.add(beam)
  for (let k = -1; k <= 1; k++) {
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.18, 0.55), darkWood)
    bracket.position.set(k * 0.62, 2.92, hd + 0.42); WG.add(bracket)
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.1, 0.22), wood)
    arm.position.set(k * 0.62, 3.05, hd + 0.42); WG.add(arm)
  }
  const eaveW = doorW + 2.0
  const eave = new THREE.Mesh(new THREE.BoxGeometry(eaveW, 0.14, 1.35), tile)
  eave.position.set(0, 3.18, hd + 0.85); eave.rotation.x = 0.2; WG.add(eave)
  for (let k = 0; k < 14; k++) {
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, 1.35), darkWood)
    ridge.position.set(-eaveW / 2 + 0.12 + k * (eaveW - 0.24) / 13, 3.27, hd + 0.85); ridge.rotation.x = 0.2; WG.add(ridge)
  }
  const plaque = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.38, 0.06), darkWood)
  plaque.position.set(0, 2.32, hd + 0.56); WG.add(plaque)
}

/** 每个窟的完整外壳：石砌墙体 + 覆斗顶外观 + 木构窟檐； doors 独立挂 world 便于动画 */
function buildShell(i: number) {
  const L = LAYOUT[i]
  const w = L.w + 0.6, d = L.d + 0.6, h = 4.0
  const hd = d / 2, hw = w / 2
  const stone = new THREE.MeshStandardMaterial({ map: loadTex('/images/dunhuang-desert.jpg', 2, 2), color: '#9a7a58', roughness: 1 })
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), stone)
  body.position.y = h / 2; WG.add(body)
  // 石块分层线
  for (let k = 1; k < 5; k++) {
    const line = new THREE.Mesh(new THREE.BoxGeometry(w + 0.03, 0.04, 0.05), new THREE.MeshStandardMaterial({ color: '#6b4a30', roughness: 1 }))
    line.position.set(0, k * h / 5, hd + 0.02); WG.add(line)
  }
  // 覆斗顶外观（四棱锥台）
  const roofMat = new THREE.MeshStandardMaterial({ color: '#7d5a3c', roughness: 1, side: THREE.DoubleSide })
  const topY = h + 1.6, P = 0.8
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
  const slopes: [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3][] = [
    [V(-hw, h, -hd), V(hw, h, -hd), V(P, topY, -P), V(-P, topY, -P)],
    [V(hw, h, hd), V(-hw, h, hd), V(-P, topY, P), V(P, topY, P)],
    [V(hw, h, -hd), V(hw, h, hd), V(P, topY, P), V(P, topY, -P)],
    [V(-hw, h, hd), V(-hw, h, -hd), V(-P, topY, -P), V(-P, topY, P)],
  ]
  slopes.forEach(([a, b, c, d2]) => WG.add(new THREE.Mesh(quad(a, b, c, d2), roofMat)))
  const cap = new THREE.Mesh(new THREE.PlaneGeometry(P * 2, P * 2), roofMat)
  cap.rotation.x = -Math.PI / 2; cap.position.y = topY; WG.add(cap)
  // 窟檐
  buildEaves(w, h, hd)
  // ——真实感细节：台基、踏步、格窗、转角立柱、檐下彩绘——
  const stoneDark = new THREE.MeshStandardMaterial({ color: '#6b4a30', roughness: 1 })
  const stoneLight = new THREE.MeshStandardMaterial({ color: '#a98a63', roughness: 1 })
  // 台基（出檐)
  const podium = new THREE.Mesh(new THREE.BoxGeometry(w + 0.9, 0.32, d + 1.1), stoneLight)
  podium.position.set(0, 0.16, 0.25); WG.add(podium)
  const stepMat = new THREE.MeshStandardMaterial({ color: '#b99a72', roughness: 1 })
  for (let s = 0; s < 3; s++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.12, 0.46), stepMat)
    step.position.set(0, 0.06 + s * 0.1, hd + 0.62 + s * 0.42); WG.add(step)
  }
  // 正立面两侧石雕假窗（方形格窗，敦煌石窟窟檐常见）
  const winFrame = new THREE.MeshStandardMaterial({ color: '#5a3c28', roughness: 0.9 })
  const winPane = new THREE.MeshStandardMaterial({ color: '#2b2118', roughness: 0.8 })
  ;[-1, 1].forEach((s) => {
    const wx = s * (hw - 0.95)
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.15, 0.12), winFrame)
    frame.position.set(wx, 2.15, hd + 0.06); WG.add(frame)
    const pane = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.95, 0.06), winPane)
    pane.position.set(wx, 2.15, hd + 0.14); WG.add(pane)
    // 窗棂：井字格
    for (let g = -1; g <= 1; g++) {
      const v = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.95, 0.04), winFrame)
      v.position.set(wx + g * 0.3, 2.15, hd + 0.19); WG.add(v)
      const h2 = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.05, 0.04), winFrame)
      h2.position.set(wx, 2.15 + g * 0.3, hd + 0.19); WG.add(h2)
    }
  })
  // 转角立柱（四角）
  ;[-1, 1].forEach((sx) => {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, h, 10), stoneDark)
    col.position.set(sx * (hw - 0.12), h / 2, hd + 0.12); WG.add(col)
  })
  // 檐下彩绘横带（藏式/唐风彩画，赭红+石绿）
  const bandA = new THREE.Mesh(new THREE.BoxGeometry(w + 0.05, 0.16, 0.06), new THREE.MeshStandardMaterial({ color: '#8a3b2e', roughness: 0.9 }))
  bandA.position.set(0, 3.36, hd + 0.05); WG.add(bandA)
  const bandB = new THREE.Mesh(new THREE.BoxGeometry(w + 0.05, 0.08, 0.06), new THREE.MeshStandardMaterial({ color: '#3f7d6e', roughness: 0.9 }))
  bandB.position.set(0, 3.22, hd + 0.05); WG.add(bandB)
  // 门（独立到 world，便于推门动画）
  buildDoors(i, hd)
}

/** 两扇可开合石门，挂到 world（世界坐标），保存枢轴引用 */
function buildDoors(i: number, hd: number) {
  const L = LAYOUT[i]
  const doorW = 1.5, doorH = 2.3
  const doorMat = new THREE.MeshStandardMaterial({ color: '#6b4a30', roughness: 0.95, side: THREE.DoubleSide })
  const studMat = new THREE.MeshStandardMaterial({ color: '#C9A24B', metalness: 0.5, roughness: 0.5 })
  const mk = (s: number) => {
    const pivot = new THREE.Group()
    pivot.position.set(L.x + s * doorW / 2, 0, hd + 0.06)
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(doorW / 2, doorH, 0.1), doorMat)
    leaf.position.set(-s * doorW / 4, doorH / 2, 0); pivot.add(leaf)
    for (let r = 0; r < 4; r++) for (let c = 0; c < 2; c++) {
      const stud = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), studMat)
      stud.position.set(-s * doorW / 4 + (c - 0.5) * 0.34, 0.45 + r * 0.55, s * 0.07); pivot.add(stud)
    }
    world.add(pivot)
    return pivot
  }
  doorSets.push({ left: mk(-1), right: mk(1) })
}

/** 相邻窟之间的甬道：地面 + 双壁 + 顶 + 拱券 + 壁灯 */
function buildCorridors() {
  const floorMat = new THREE.MeshStandardMaterial({ map: loadTex('/images/dunhuang-desert.jpg', 4, 1), color: '#8a6a48', roughness: 1 })
  const wallMat = new THREE.MeshStandardMaterial({ map: loadTex('/images/cave-interior.webp', 3, 1), side: THREE.DoubleSide, roughness: 1 })
  const archMat = new THREE.MeshStandardMaterial({ color: '#9c6b46', roughness: 0.9 })
  for (let i = 0; i < LAYOUT.length - 1; i++) {
    const a = LAYOUT[i], b = LAYOUT[i + 1]
    const x0 = a.x + a.w / 2 - 0.2, x1 = b.x - b.w / 2 + 0.2
    const len = x1 - x0, cx = (x0 + x1) / 2
    const ZW = 0.85, CH = 2.5
    const g = new THREE.Group()
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(len, ZW * 2), floorMat)
    floor.rotation.x = -Math.PI / 2; floor.position.set(cx, 0, 0); g.add(floor)
    ;[-1, 1].forEach((s) => {
      const wall = new THREE.Mesh(new THREE.PlaneGeometry(len, CH), wallMat)
      wall.position.set(cx, CH / 2, s * ZW); g.add(wall)
    })
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(len, ZW * 2), wallMat)
    ceil.rotation.x = Math.PI / 2; ceil.position.set(cx, CH, 0); g.add(ceil)
    // 半圆拱券装饰
    ;[x0 + 0.15, x1 - 0.15].forEach((x) => {
      const arch = new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.07, 8, 20, Math.PI), archMat)
      arch.position.set(x, 0.95, 0); arch.rotation.y = Math.PI / 2; g.add(arch)
    })
    // 壁灯
    const lamp = new THREE.PointLight(0xffb877, 0.9, 5.5)
    lamp.position.set(cx, 2.0, 0); g.add(lamp)
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffd98a' }))
    bulb.position.set(cx, 2.0, 0); g.add(bulb)
    world.add(g)
  }
}

/** 远景与布景：三危山山脊、戈壁植被、栈道栏杆、经幡柱（用真实地理意象增强外景真实感） */
function buildLandscape() {
  // ——三危山远景：多层锯齿山脊，敦煌石窟背靠三危山——
  const ridgeMats = [
    new THREE.MeshStandardMaterial({ color: '#8a6a52', roughness: 1, side: THREE.DoubleSide }),
    new THREE.MeshStandardMaterial({ color: '#6f5646', roughness: 1, side: THREE.DoubleSide }),
  ]
  ridgeMats.forEach((mat, layer) => {
    const z = -16 - layer * 7
    const baseY = layer === 0 ? 0 : 1.5
    const peakH = layer === 0 ? 13 : 18
    const verts: number[] = []
    const N = 26, span = 110
    for (let i = 0; i < N; i++) {
      const x0 = -35 + (i / N) * span
      const x1 = -35 + ((i + 1) / N) * span
      // 用确定性起伏模拟山脊，避免随机每次不同
      const h0 = 3 + Math.abs(Math.sin(i * 1.7 + layer)) * peakH + Math.sin(i * 0.6) * 2
      const h1 = 3 + Math.abs(Math.sin((i + 1) * 1.7 + layer)) * peakH + Math.sin((i + 1) * 0.6) * 2
      verts.push(x0, baseY, z, x1, baseY, z, x1, baseY + h1, z)
      verts.push(x0, baseY, z, x1, baseY + h1, z, x0, baseY + h0, z)
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3))
    geo.computeVertexNormals()
    world.add(new THREE.Mesh(geo, mat))
  })

  // ——戈壁植被：耐旱的胡杨/红柳，点缀在广场两侧——
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#6b4a30', roughness: 1 })
  const leafMat = new THREE.MeshStandardMaterial({ color: '#8a9a5b', roughness: 1 })
  const treeSpots: [number, number, number][] = [
    [-3, 13, 1.0], [6, 16, 0.8], [12, 15, 1.1], [22, 16, 0.9], [35, 15, 1.0], [47, 13, 0.85],
    [-2, -4, 0.9], [10, -5, 0.7], [48, -4, 0.9],
  ]
  treeSpots.forEach(([x, z, s]) => {
    const g = new THREE.Group()
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.09 * s, 0.14 * s, 2.0 * s, 7), trunkMat)
    trunk.position.y = 1.0 * s; g.add(trunk)
    for (let b = 0; b < 3; b++) {
      const crown = new THREE.Mesh(new THREE.IcosahedronGeometry((0.75 - b * 0.12) * s, 0), leafMat)
      crown.position.set((b - 1) * 0.45 * s, (2.15 + b * 0.35) * s, Math.sin(b * 2) * 0.3 * s); g.add(crown)
    }
    g.position.set(x, 0, z); world.add(g)
  })

  // ——栈道栏杆：广场前缘，增强"景区"空间感——
  const railMat = new THREE.MeshStandardMaterial({ color: '#7a5238', roughness: 1 })
  for (let x = -4; x <= 46; x += 2.5) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.0, 0.1), railMat)
    post.position.set(x, 0.5, 15.5); world.add(post)
  }
  const rail = new THREE.Mesh(new THREE.BoxGeometry(51, 0.08, 0.08), railMat)
  rail.position.set(21, 0.92, 15.5); world.add(rail)

  // ——经幡/标识柱：敦煌藏传佛教意象——
  const poleMat = new THREE.MeshStandardMaterial({ color: '#6b4a30', roughness: 1 })
  const flagColors = ['#c8623a', '#e0b84c', '#3f7d6e', '#f0e6d2', '#8a3b6e']
  ;[2, 26, 46].forEach((x) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 3.2, 8), poleMat)
    pole.position.set(x, 1.6, 12.5); world.add(pole)
    for (let f = 0; f < 5; f++) {
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.3), new THREE.MeshStandardMaterial({ color: flagColors[f], side: THREE.DoubleSide, roughness: 1 }))
      flag.position.set(x + 0.26, 2.9 - f * 0.42, 12.5); world.add(flag)
    }
  })
}

/** 组装整个洞窟群 */
function buildWorld() {
  if (world) {
    scene.remove(world)
    world.traverse((o) => { const m = o as THREE.Mesh; if (m.geometry) m.geometry.dispose() })
  }
  world = new THREE.Group()
  scene.add(world)
  shellGroups = []; doorSets = []; hotspotMeshes = []; hotspotInfo = []

  // 戈壁地面
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(90, 34), new THREE.MeshStandardMaterial({ map: loadTex('/images/dunhuang-desert.jpg', 14, 5), color: '#806145', roughness: 1 }))
  ground.rotation.x = -Math.PI / 2; ground.position.set(20, -0.03, 0); world.add(ground)

  // 窟前广场铺地（石板色带，突出"窟前"空间）
  const plaza = new THREE.Mesh(new THREE.PlaneGeometry(58, 12), new THREE.MeshStandardMaterial({ map: loadTex('/images/dunhuang-desert.jpg', 12, 3), color: '#c2a579', roughness: 1 }))
  plaza.rotation.x = -Math.PI / 2; plaza.position.set(20, 0.005, 10); world.add(plaza)

  buildLandscape()

  caves.forEach((c, i) => {
    const L = LAYOUT[i]
    // 内部
    WG = new THREE.Group(); WG.position.x = L.x; world.add(WG)
    BUILDERS[c.build]()
    // 窟内重点照明
    const fill = new THREE.PointLight(0xffb877, 1.15, 12); fill.position.set(L.x, 2.7, 0.6); world.add(fill)
    const back = new THREE.PointLight(0xffd9a8, 0.55, 9); back.position.set(L.x, 1.7, -1.4); world.add(back)
    // 外壳（可切换显隐）
    const shell = new THREE.Group(); shell.position.x = L.x; world.add(shell)
    shellGroups.push(shell)
    const prev = WG; WG = shell
    buildShell(i)
    WG = prev
    // 热点（世界坐标）
    c.hotspots.forEach((h) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffd98a }))
      const wp = new THREE.Vector3(L.x + h.pos[0], h.pos[1], h.pos[2])
      m.position.copy(wp); m.userData = { hotspot: h.id }
      world.add(m); hotspotMeshes.push(m)
      hotspotInfo.push({ id: h.id, title: h.title, pos: wp })
      const glow = new THREE.PointLight(0xffc978, 0.45, 3); glow.position.copy(wp); world.add(glow)
    })
  })
  buildCorridors()
  applyViewMode()
}

/* ========== 视角切换 / 推门动画 ========== */

function applyViewMode() {
  const ext = viewMode.value === 'exterior'
  // 外观用西北黄昏暖色天空，内部用石窟暗色，氛围区分
  if (scene) {
    scene.background = new THREE.Color(ext ? '#c9a878' : '#1a1310')
    const fog = scene.fog
    if (fog instanceof THREE.FogExp2) {
      fog.color.set(ext ? '#c9a878' : '#1a1310')
      fog.density = ext ? 0.006 : 0.011
    }
  }
  shellGroups.forEach((g) => (g.visible = ext))
  doorSets.forEach((d) => {
    if (ext) { d.left.rotation.y = 0; d.right.rotation.y = 0 }
    else if (viewMode.value === 'cutaway') { d.left.rotation.y = 1.5; d.right.rotation.y = -1.5 }
    // walk 模式由 startEnter 的动画控制
  })
}
function setView(m: ViewMode) {
  if (m === viewMode.value) return
  closeHotspot()
  if (m === 'walk') startEnter()
  else {
    viewMode.value = m
    if (m === 'exterior') {
      // 外观模式进入自由行走：站在窟前广场，正对建筑群
      extPos.set(20, 2.6, 17); extYaw = 0; extPitch = -0.05
    }
    applyViewMode()
    api.track('cave_view', m)
  }
}
function startEnter() {
  const L = LAYOUT[activeIdx.value]
  enterFrom.set(L.x, EYE, L.d / 2 + 5.4)
  enterTo.set(L.x, EYE, 1.1)
  walkPos.copy(enterFrom)
  walkYaw = 0; walkPitch = 0; enterT = 0
  entering.value = true
  viewMode.value = 'walk'
  applyViewMode()
  const d = doorSets[activeIdx.value]
  if (d) { d.left.rotation.y = 0; d.right.rotation.y = 0 }
  api.track('cave_enter_walk', activeCave.value.id)
}
function exitWalk() {
  if (viewMode.value !== 'walk') return
  const L = LAYOUT[activeIdx.value]
  walkPos.set(L.x, EYE, L.d / 2 + 0.6)
  viewMode.value = 'cutaway'
  applyViewMode()
}

/* ========== 交互 ========== */
let closeTimer: number | undefined
function cancelClose() { if (closeTimer) { clearTimeout(closeTimer); closeTimer = undefined } }
function scheduleClose(delay = 220) {
  cancelClose()
  closeTimer = window.setTimeout(() => closeHotspot(), delay)
}
function openHotspot(id: string) {
  cancelClose()
  activeHot.value = id
  cardOpen.value = true
  emit('hotspot', id)
}
function closeHotspot() {
  cancelClose()
  if (!activeHot.value && !cardOpen.value) return
  activeHot.value = null
  cardOpen.value = false
  emit('hotspot', '')
}
function switchCave(c: CaveScene) {
  if (c.id === activeCave.value.id) return
  closeHotspot()
  activeCave.value = c
  const i = caves.findIndex((x) => x.id === c.id)
  if (viewMode.value === 'walk') {
    const L = LAYOUT[i]
    walkPos.set(L.x, EYE, L.d / 2 + 0.8)
    walkYaw = 0
  } else {
    radius = 7.4; targetYaw = 0; targetPitch = 0
  }
  applyViewMode()
  api.track('cave_switch', c.id)
}
function onCanvasClick(e: MouseEvent) {
  if (moved) return
  const rect = (e.target as HTMLCanvasElement).getBoundingClientRect()
  const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1)
  raycaster.setFromCamera(ndc, camera)
  const hits = raycaster.intersectObjects(hotspotMeshes)
  if (hits.length) {
    openHotspot(hits[0].object.userData.hotspot)
    scheduleClose(3200)
  } else closeHotspot()
}
function onKeydown(e: KeyboardEvent) {
  const k = e.key.toLowerCase()
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault()
  keys.add(k)
  if (k === 'escape') {
    if (viewMode.value === 'walk') exitWalk()
    else if (viewMode.value === 'exterior') setView('cutaway')
    else closeHotspot()
  }
  if (k === 'e' && viewMode.value === 'walk' && nearHotId.value) openHotspot(nearHotId.value)
}
function onKeyup(e: KeyboardEvent) { keys.delete(e.key.toLowerCase()) }

/** 可穿行区域：窟内矩形 + 甬道矩形 */
function walkable(x: number, z: number): boolean {
  for (let i = 0; i < LAYOUT.length; i++) {
    const L = LAYOUT[i]
    if (x > L.x - L.w / 2 + 0.35 && x < L.x + L.w / 2 - 0.35 && z > -L.d / 2 + 0.35 && z < L.d / 2 - 0.35) return true
  }
  for (let i = 0; i < LAYOUT.length - 1; i++) {
    const a = LAYOUT[i], b = LAYOUT[i + 1]
    const x0 = a.x + a.w / 2 - 0.35, x1 = b.x - b.w / 2 + 0.35
    if (x > x0 && x < x1 && z > -0.62 && z < 0.62) return true
  }
  return false
}
/** 外观可走区域：窟前广场（建筑群前方一整片），不穿进建筑内部 */
function extWalkable(x: number, z: number): boolean {
  if (x < -6 || x > 50 || z < -7 || z > 24) return false   // 广场边界
  // 避开建筑本体（含外壳），只能在其前方/之间的空地行走
  for (const L of LAYOUT) {
    if (x > L.x - L.w / 2 - 0.6 && x < L.x + L.w / 2 + 0.6 && z > -L.d / 2 - 0.6 && z < L.d / 2 + 0.6) return false
  }
  return true
}
function animateExtWalk(dt: number) {
  const sp = 6.5 * dt
  const fx = -Math.sin(extYaw), fz = -Math.cos(extYaw)
  const rx = Math.cos(extYaw), rz = -Math.sin(extYaw)
  let dx = 0, dz = 0
  if (keys.has('w') || keys.has('arrowup')) { dx += fx * sp; dz += fz * sp }
  if (keys.has('s') || keys.has('arrowdown')) { dx -= fx * sp; dz -= fz * sp }
  if (keys.has('a') || keys.has('arrowleft')) { dx -= rx * sp; dz -= rz * sp }
  if (keys.has('d') || keys.has('arrowright')) { dx += rx * sp; dz += rz * sp }
  if (dx || dz) {
    if (extWalkable(extPos.x + dx, extPos.z)) extPos.x += dx
    if (extWalkable(extPos.x, extPos.z + dz)) extPos.z += dz
  }
  camera.position.copy(extPos)
  camera.rotation.set(extPitch, extYaw, 0, 'YXZ')
}

function updateNearHot() {
  let best = '', bestId = '', bd = 3.4
  hotspotInfo.forEach((h) => {
    const d = Math.hypot(h.pos.x - walkPos.x, h.pos.z - walkPos.z)
    if (d < bd) { bd = d; best = h.title; bestId = h.id }
  })
  nearHot.value = best; nearHotId.value = bestId
}

/* ========== 生命周期 ========== */
onMounted(() => {
  if (!host.value) return
  scene = new THREE.Scene()
  scene.background = new THREE.Color('#1a1310')
  scene.fog = new THREE.FogExp2('#1a1310', 0.011)
  camera = new THREE.PerspectiveCamera(62, 1, 0.1, 160)
  clock = new THREE.Clock()
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  host.value.appendChild(renderer.domElement)
  scene.add(new THREE.AmbientLight(0xffd9a8, 0.72))
  const key = new THREE.DirectionalLight(0xffcf9a, 0.9); key.position.set(2, 9, 5); scene.add(key)
  buildWorld()
  resize()
  window.addEventListener('resize', resize)
  window.addEventListener('keydown', onKeydown)
  window.addEventListener('keyup', onKeyup)

  const el = renderer.domElement
  el.addEventListener('pointerdown', (e) => {
    dragging = true; moved = false
    downX = e.clientX; downY = e.clientY
    el.setPointerCapture(e.pointerId)
  })
  el.addEventListener('pointermove', (e) => {
    if (!dragging) return
    const dx = e.clientX - downX, dy = e.clientY - downY
    if (Math.abs(dx) + Math.abs(dy) > 4) moved = true
    if (viewMode.value === 'walk') {
      walkYaw -= dx * 0.004
      walkPitch = Math.max(-1.15, Math.min(1.15, walkPitch + dy * 0.003))
    } else if (viewMode.value === 'exterior') {
      // 外观自由行走：拖拽转向
      extYaw -= dx * 0.004
      extPitch = Math.max(-0.9, Math.min(0.9, extPitch + dy * 0.003))
    } else {
      targetYaw = Math.max(-1.2, Math.min(1.2, targetYaw - dx * 0.004))
      targetPitch = Math.max(-0.45, Math.min(0.8, targetPitch + dy * 0.003))
    }
    downX = e.clientX; downY = e.clientY
  })
  el.addEventListener('pointerup', (e) => { dragging = false; el.releasePointerCapture(e.pointerId) })
  el.addEventListener('click', onCanvasClick)
  el.addEventListener('wheel', (e) => {
    e.preventDefault()
    if (viewMode.value === 'walk') return
    radius = Math.max(5, Math.min(14, radius + e.deltaY * 0.005))
  }, { passive: false })
  animate()
})

function resize() {
  if (!host.value || !renderer) return
  const w = host.value.clientWidth, h = host.value.clientHeight
  renderer.setSize(w, h)
  camera.aspect = w / h; camera.updateProjectionMatrix()
}

function animateOrbit() {
  const ext = viewMode.value === 'exterior'
  yaw += (targetYaw - yaw) * 0.1
  pitch += (targetPitch - pitch) * 0.1
  if (!dragging) targetYaw = Math.max(-1.2, Math.min(1.2, targetYaw + 0.0005))
  const cx = ext ? 20 : LAYOUT[activeIdx.value].x
  const r = ext ? 30 : radius
  const hh = ext ? 7 : (activeCave.value.build === 'c17' ? 1.6 : 2.4)
  camera.position.set(cx + r * Math.sin(yaw) * Math.cos(pitch), hh + r * Math.sin(pitch), r * Math.cos(yaw) * Math.cos(pitch))
  camera.lookAt(cx, ext ? 2.4 : (activeCave.value.build === 'c17' ? 1.4 : 2.1), ext ? 0 : -0.6)
}

function animateWalk(dt: number) {
  if (entering.value) {
    enterT += dt
    const k = Math.min(1, enterT / ENTER_DUR)
    const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2   // easeInOutQuad
    walkPos.lerpVectors(enterFrom, enterTo, e)
    const d = doorSets[activeIdx.value]
    if (d) { d.left.rotation.y = 1.5 * e; d.right.rotation.y = -1.5 * e }
    if (k >= 1) entering.value = false
  } else {
    const sp = 3.2 * dt
    const fx = -Math.sin(walkYaw), fz = -Math.cos(walkYaw)
    const rx = Math.cos(walkYaw), rz = -Math.sin(walkYaw)
    let dx = 0, dz = 0
    if (keys.has('w') || keys.has('arrowup')) { dx += fx * sp; dz += fz * sp }
    if (keys.has('s') || keys.has('arrowdown')) { dx -= fx * sp; dz -= fz * sp }
    if (keys.has('a') || keys.has('arrowleft')) { dx -= rx * sp; dz -= rz * sp }
    if (keys.has('d') || keys.has('arrowright')) { dx += rx * sp; dz += rz * sp }
    if (dx || dz) {
      if (walkable(walkPos.x + dx, walkPos.z)) walkPos.x += dx
      if (walkable(walkPos.x, walkPos.z + dz)) walkPos.z += dz
    }
  }
  camera.position.copy(walkPos)
  camera.rotation.set(walkPitch, walkYaw, 0, 'YXZ')
  updateNearHot()
}

function animate() {
  raf = requestAnimationFrame(animate)
  const dt = Math.min(0.05, clock.getDelta())
  elapsed += dt
  if (viewMode.value === 'walk') animateWalk(dt)
  else if (viewMode.value === 'exterior') animateExtWalk(dt)
  else animateOrbit()
  hotspotMeshes.forEach((m) => m.scale.setScalar(1 + Math.sin(elapsed * 3 + m.position.x) * 0.14))
  renderer.render(scene, camera)
}

onUnmounted(() => {
  cancelAnimationFrame(raf)
  cancelClose()
  window.removeEventListener('resize', resize)
  window.removeEventListener('keydown', onKeydown)
  window.removeEventListener('keyup', onKeyup)
  renderer?.dispose()
  if (renderer?.domElement?.parentNode) renderer.domElement.parentNode.removeChild(renderer.domElement)
})
</script>

<template>
  <div class="explorer">
    <div ref="host" class="cave-canvas" :class="{ grabbing: dragging, walking: viewMode === 'walk' || viewMode === 'exterior' }" />

    <!-- 视角切换 -->
    <div class="view-bar">
      <div class="view-tabs">
        <button :class="{ on: viewMode === 'exterior' }" @click="setView('exterior')">外观漫游</button>
        <button :class="{ on: viewMode === 'cutaway' }" @click="setView('cutaway')">剖视内部</button>
        <button :class="{ on: viewMode === 'walk' }" @click="setView('walk')">第一人称漫游</button>
      </div>
      <div class="view-tip">
        <template v-if="viewMode === 'walk'">W A S D 行走 · 拖拽转向 · 靠近光点按 E 解读 · Esc 退出</template>
        <template v-else-if="viewMode === 'exterior'">W A S D 在窟前广场自由行走 · 拖拽转向 · 看完整建筑外景</template>
        <template v-else>拖拽环视 · 滚轮缩放 · 悬停光点看解读</template>
      </div>
    </div>

    <!-- 推门过场 -->
    <Transition name="fade">
      <div v-if="entering" class="enter-veil">推开石门 · 走进千年洞窟…</div>
    </Transition>

    <!-- 漫游准星 -->
    <div v-if="viewMode === 'walk'" class="crosshair"><span /><span /><span /><span /></div>

    <!-- 附近热点提示 -->
    <Transition name="fade">
      <div v-if="viewMode === 'walk' && nearHot && !entering" class="near-tip">✦ {{ nearHot }} <kbd>E</kbd> 解读</div>
    </Transition>

    <!-- 实测参数面板 -->
    <div class="scale-note">
      <div class="sn-title">真实壁画影像 · 实测形制参数</div>
      <div v-for="f in activeCave.facts" :key="f.k"><span class="sn-k">{{ f.k }}</span> {{ f.v }}</div>
      <div class="sn-note">{{ activeCave.note }}</div>
      <div class="sn-src">来源：{{ activeCave.source }}</div>
    </div>

    <!-- 洞窟切换 -->
    <div class="cave-tabs">
      <button v-for="c in caves" :key="c.id" :class="{ on: c.id === activeCave.id }" @click="switchCave(c)">
        <span class="ct-no">{{ c.no }}</span>
        <span class="ct-name">{{ c.name }}</span>
        <span class="ct-era">{{ c.era.split('·')[0].trim() }}</span>
      </button>
    </div>

    <!-- 热点列表 -->
    <div class="hot-list" @mouseleave="scheduleClose()">
      <button v-for="h in activeCave.hotspots" :key="h.id" :class="{ on: activeHot === h.id && cardOpen }"
        @mouseenter="openHotspot(h.id)" @click="openHotspot(h.id)">
        <span class="hl-dot" />{{ h.title }}
      </button>
    </div>

    <!-- 热点解读卡片 -->
    <Transition name="card">
      <div v-if="cardOpen && activeHot" class="hot-card" @mouseenter="cancelClose" @mouseleave="scheduleClose()">
        <div class="hc-tag">构件解读 · {{ activeCave.hotspots.find(h => h.id === activeHot)?.sub }}</div>
        <div class="hc-title">{{ activeCave.hotspots.find(h => h.id === activeHot)?.title }}</div>
        <div class="hc-desc">{{ activeCave.hotspots.find(h => h.id === activeHot)?.desc }}</div>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.explorer { position: relative; width: 100%; height: 100%; overflow: hidden; background: #1a1310; }
.cave-canvas { width: 100%; height: 100%; cursor: grab; }
.cave-canvas.grabbing { cursor: grabbing; }
.cave-canvas.walking { cursor: crosshair; }

.view-bar {
  position: absolute; z-index: 6; left: 50%; top: 14px; transform: translateX(-50%);
  display: flex; flex-direction: column; align-items: center; gap: 6px; pointer-events: none;
}
.view-tabs {
  display: flex; gap: 3px; background: rgba(26,19,16,0.86); border: 1px solid rgba(232,184,122,0.25);
  border-radius: 22px; padding: 3px; pointer-events: auto; backdrop-filter: blur(8px);
}
.view-tabs button {
  border: 0; background: transparent; color: #c9a877; font-size: 11px; padding: 6px 15px;
  border-radius: 18px; cursor: pointer; white-space: nowrap; transition: all 0.25s;
}
.view-tabs button:hover { color: #fff; }
.view-tabs button.on { background: linear-gradient(90deg, #C8623A, #a34e2c); color: #fff; font-weight: 700; }
.view-tip { font-size: 10px; color: #b9a184; background: rgba(26,19,16,0.5); padding: 3px 12px; border-radius: 12px; letter-spacing: 0.5px; }

.enter-veil {
  position: absolute; inset: 0; z-index: 9; display: flex; align-items: center; justify-content: center;
  background: radial-gradient(circle at center, rgba(26,19,16,0.2), rgba(10,7,5,0.82));
  color: #f0d9a8; font-family: var(--serif); font-size: 20px; letter-spacing: 4px; pointer-events: none;
}
.fade-enter-active, .fade-leave-active { transition: opacity 0.5s; }
.fade-enter-from, .fade-leave-to { opacity: 0; }

.crosshair { position: absolute; top: 50%; left: 50%; transform: translate(-50%,-50%); z-index: 3; width: 28px; height: 28px; pointer-events: none; }
.crosshair span { position: absolute; background: rgba(240,217,168,0.75); }
.crosshair span:nth-child(1) { top: 0; left: 13px; width: 2px; height: 8px; }
.crosshair span:nth-child(2) { bottom: 0; left: 13px; width: 2px; height: 8px; }
.crosshair span:nth-child(3) { left: 0; top: 13px; height: 2px; width: 8px; }
.crosshair span:nth-child(4) { right: 0; top: 13px; height: 2px; width: 8px; }
.near-tip {
  position: absolute; left: 50%; bottom: 74px; transform: translateX(-50%); z-index: 6;
  font-size: 12px; color: #f0d9a8; background: rgba(200,98,58,0.88); padding: 7px 16px;
  border-radius: 20px; pointer-events: none; white-space: nowrap; box-shadow: 0 6px 20px rgba(0,0,0,0.4);
}
.near-tip kbd { font-size: 10px; background: rgba(0,0,0,0.3); padding: 1px 5px; border-radius: 4px; margin-left: 4px; }

.scale-note {
  position: absolute; right: 20px; top: 18px; z-index: 4;
  background: rgba(26,19,16,0.76); border: 1px solid rgba(232,184,122,0.2);
  border-radius: 10px; padding: 12px 15px; color: #d8c4a0; font-size: 11px; line-height: 1.7;
  backdrop-filter: blur(6px); pointer-events: none; max-width: 260px;
}
.sn-title { color: #f0d9a8; font-weight: 700; font-size: 12px; margin-bottom: 5px; letter-spacing: 1px; }
.sn-k { color: #e8b87a; display: inline-block; min-width: 62px; }
.sn-note { color: #b9a184; font-size: 10px; margin-top: 7px; line-height: 1.6; }
.sn-src { color: #9c8b74; font-size: 9px; margin-top: 6px; }

.cave-tabs { position: absolute; left: 22px; top: 50%; transform: translateY(-50%); z-index: 5; display: flex; flex-direction: column; gap: 8px; }
.cave-tabs button {
  display: flex; flex-direction: column; align-items: flex-start; gap: 2px; width: 152px; padding: 9px 13px; text-align: left;
  border: 1px solid rgba(232,184,122,0.22); border-left: 3px solid transparent;
  background: rgba(26,19,16,0.74); color: #d8c4a0; border-radius: 8px; cursor: pointer; transition: all 0.25s; backdrop-filter: blur(6px);
}
.cave-tabs button:hover { border-color: #C8623A; transform: translateX(3px); }
.cave-tabs button.on { background: linear-gradient(90deg, rgba(200,98,58,0.9), rgba(26,19,16,0.86)); border-color: #C8623A; border-left-color: #f0d9a8; color: #fff; }
.ct-no { font-size: 13px; font-weight: 700; font-family: var(--serif); }
.ct-name { font-size: 11px; }
.ct-era { font-size: 9px; opacity: 0.62; }

.hot-list { position: absolute; right: 20px; bottom: 18px; z-index: 5; display: flex; flex-wrap: wrap; gap: 6px; justify-content: flex-end; max-width: 60%; }
.hot-list button {
  display: flex; align-items: center; gap: 7px;
  border: 1px solid rgba(232,184,122,0.28); background: rgba(26,19,16,0.72); color: #d8c4a0;
  padding: 7px 12px; border-radius: 20px; font-size: 11px; cursor: pointer; transition: all 0.25s;
}
.hot-list button:hover { border-color: #C8623A; color: #fff; }
.hot-list button.on { background: rgba(200,98,58,0.85); color: #fff; border-color: #C8623A; }
.hl-dot { width: 7px; height: 7px; border-radius: 50%; background: #ffd98a; box-shadow: 0 0 8px #ffc978; flex: none; }

.hot-card {
  position: absolute; left: 50%; top: 14%; transform: translateX(-50%); z-index: 7;
  width: min(480px, 76%); background: rgba(30,22,17,0.95); border: 1px solid rgba(232,184,122,0.45);
  border-radius: 12px; padding: 18px 22px; color: #f0d9a8; box-shadow: 0 18px 50px rgba(0,0,0,0.5);
}
.hc-tag { font-size: 10px; letter-spacing: 2px; color: #C8623A; margin-bottom: 6px; }
.hc-title { font-size: 18px; font-weight: 700; }
.hc-desc { font-size: 12px; line-height: 1.8; color: #c9b596; margin-top: 8px; max-height: 140px; overflow-y: auto; }
.card-enter-active, .card-leave-active { transition: opacity 0.3s ease, transform 0.3s ease; }
.card-enter-from, .card-leave-to { opacity: 0; transform: translate(-50%, -8px); }

@media (max-width: 900px) {
  .scale-note { display: none; }
  .cave-tabs button { width: 116px; }
  .view-tip { display: none; }
}
</style>
