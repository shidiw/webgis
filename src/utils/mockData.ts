/**
 * 火星着陆选址主题 · 示例空间数据（GeoJSON）
 * 说明：项目默认使用本地内置数据，无需 PostgreSQL/PostGIS 或 GeoServer 即可运行演示。
 *      生产级空间数据建模见 db/schema.sql，地图服务集成见 geoserver/README.md。
 */

export type SiteType = '候选着陆区' | '科考点' | '中继站' | '采样点'

export interface Station {
  id: number
  name: string
  type: SiteType
  lng: number
  lat: number
  value: number       // 选址适宜度评分 0-100
  status: '推荐' | '待评估'
  updated: string
}

/** 火星着陆候选点/科考点（点要素） */
export const stations: Station[] = [
  { id: 1, name: '耶泽罗撞击坑', type: '候选着陆区', lng: 77.45, lat: 18.44, value: 92, status: '推荐', updated: '2025-03-18' },
  { id: 2, name: '盖尔撞击坑', type: '候选着陆区', lng: 77.21, lat: -4.59, value: 88, status: '推荐', updated: '2025-03-17' },
  { id: 3, name: '乌托邦平原', type: '候选着陆区', lng: 118.0, lat: 25.0, value: 85, status: '待评估', updated: '2025-03-16' },
  { id: 4, name: '阿西达利亚平原', type: '候选着陆区', lng: 32.0, lat: 30.0, value: 79, status: '待评估', updated: '2025-03-15' },
  { id: 5, name: '水手谷东段', type: '科考点', lng: 64.0, lat: -14.0, value: 74, status: '待评估', updated: '2025-03-14' },
  { id: 6, name: '奥林帕斯山南麓', type: '科考点', lng: 226.0, lat: 16.0, value: 71, status: '待评估', updated: '2025-03-13' },
  { id: 7, name: '极地冰盖边缘', type: '采样点', lng: 120.0, lat: 82.0, value: 68, status: '待评估', updated: '2025-03-12' },
  { id: 8, name: '赫拉斯盆地', type: '科考点', lng: 70.0, lat: -42.0, value: 66, status: '待评估', updated: '2025-03-11' },
  { id: 9, name: '大瑟提斯高原', type: '采样点', lng: 90.0, lat: 25.0, value: 63, status: '待评估', updated: '2025-03-10' },
  { id: 10, name: '埃律西昂山', type: '科考点', lng: 147.0, lat: 25.0, value: 61, status: '待评估', updated: '2025-03-09' },
  { id: 11, name: '米拉斯谷', type: '中继站', lng: 200.0, lat: -30.0, value: 58, status: '待评估', updated: '2025-03-08' },
  { id: 12, name: '诺克提斯迷宫', type: '采样点', lng: 310.0, lat: -20.0, value: 55, status: '待评估', updated: '2025-03-07' },
]

export const stationsGeoJSON = {
  type: 'FeatureCollection',
  features: stations.map((s) => ({
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [s.lng, s.lat] },
    properties: { id: s.id, name: s.name, type: s.type, value: s.value, status: s.status, updated: s.updated },
  })),
}

/** 地形风险区示意面（用于专题制图演示） */
export const districtsGeoJSON = {
  type: 'FeatureCollection',
  features: [
    { type: 'Feature', properties: { name: '耶泽罗安全区', value: 90 }, geometry: { type: 'Polygon', coordinates: [[[72,14],[82,14],[82,23],[72,23],[72,14]]] } },
    { type: 'Feature', properties: { name: '盖尔安全区', value: 84 }, geometry: { type: 'Polygon', coordinates: [[[72,-9],[83,-9],[83,0],[72,0],[72,-9]]] } },
    { type: 'Feature', properties: { name: '乌托邦候选区', value: 76 }, geometry: { type: 'Polygon', coordinates: [[[110,20],[128,20],[128,30],[110,30],[110,20]]] } },
  ],
}

/** 巡视路线（线要素） */
export const routeGeoJSON = {
  type: 'Feature',
  properties: { name: '巡视探测路线 A' },
  geometry: { type: 'LineString', coordinates: [[77.45,18.44],[79.0,16.0],[81.0,13.0],[77.21,-4.59]] },
}

export const typeColors: Record<SiteType, string> = {
  候选着陆区: '#fb923c',
  科考点: '#38bdf8',
  中继站: '#a78bfa',
  采样点: '#34d399',
}

/** 三维重建流水线步骤（叙事用） */
export const pipelineSteps = [
  { no: '01', title: '影像获取', desc: '环绕器与着陆器多视角采集火星表面影像，构建重叠像对。', tag: '数据端', icon: 'Camera', color: '#38bdf8' },
  { no: '02', title: '多视图几何', desc: '特征匹配与光束法平差求解相机位姿，三角测量恢复稀疏点云。', tag: '几何重建', icon: 'Connection', color: '#818cf8' },
  { no: '03', title: 'LiDAR 融合', desc: '飞行时间测距获取高精度深度，与影像点云配准融合。', tag: '多源融合', icon: 'Aim', color: '#34d399' },
  { no: '04', title: '3DGS 重建', desc: '三维高斯泼溅实时渲染，生成照片级地表模型与地形细节。', tag: '神经渲染', icon: 'Star', color: '#fb923c' },
  { no: '05', title: '智能选址', desc: '坡度/岩石/光照多因子空间分析，输出着陆适宜性评价。', tag: '决策端', icon: 'DataAnalysis', color: '#f472b6' },
]
