/**
 * 空间分析工具函数
 * 演示 WebGIS 中常见的空间运算：距离、缓冲区、面积、坐标转换
 * 生产环境中这些能力由 PostGIS（ST_Distance / ST_Buffer / ST_Area）承担，见 db/schema.sql
 */

const R = 6371000 // 地球半径（米）
const rad = (d: number) => (d * Math.PI) / 180

/** 两点间球面距离（Haversine 公式），返回米 */
export function haversine(lng1: number, lat1: number, lng2: number, lat2: number): number {
  const dLat = rad(lat2 - lat1)
  const dLng = rad(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(a))
}

/** 生成圆缓冲区坐标（近似），用于地图展示 */
export function bufferCircle(lng: number, lat: number, radiusMeters: number, points = 64): [number, number][] {
  const coords: [number, number][] = []
  const latRad = rad(lat)
  const dLat = radiusMeters / R
  const dLng = radiusMeters / (R * Math.cos(latRad))
  for (let i = 0; i <= points; i++) {
    const theta = (i / points) * 2 * Math.PI
    coords.push([lng + dLng * Math.cos(theta), lat + dLat * Math.sin(theta)])
  }
  return coords
}

/** 经纬度多边形面积（球面近似），返回平方公里 */
export function polygonAreaKm2(coords: [number, number][]): number {
  let area = 0
  const lat0 = rad(coords[0][1])
  for (let i = 0; i < coords.length; i++) {
    const [lng1, lat1] = coords[i]
    const [lng2, lat2] = coords[(i + 1) % coords.length]
    area += rad(lng2 - lng1) * (2 + Math.sin(rad(lat1)) + Math.sin(rad(lat2)))
  }
  return Math.abs((area * R * R) / 2) / 1e6
}

/** WGS84 转 Web 墨卡托（EPSG:4326 -> EPSG:3857），GeoServer 常用 */
export function wgs84ToWebMercator(lng: number, lat: number): [number, number] {
  const x = (lng * 20037508.34) / 180
  const y =
    (Math.log(Math.tan((90 + lat) * Math.PI / 360)) / (Math.PI / 180)) *
    (20037508.34 / 180)
  return [x, y]
}
