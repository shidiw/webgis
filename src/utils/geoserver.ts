/**
 * GeoServer 服务封装
 * 演示 WMS（地图瓦片服务）与 WFS（要素服务）的接入方式
 * 说明：默认演示使用内置数据；配置本地 GeoServer 后，可切换到真实 WMS/WFS 图层。
 *      配置方法见项目根目录 geoserver/README.md
 */

export interface GeoServerConfig {
  /** GeoServer 服务地址，如 http://localhost:8080/geoserver */
  baseUrl: string
  /** 工作区名称 */
  workspace: string
  /** 图层名称 */
  layer: string
}

export const defaultConfig: GeoServerConfig = {
  baseUrl: (import.meta as any).env?.VITE_GEOSERVER_URL || 'http://localhost:8080/geoserver',
  workspace: 'geo_insight',
  layer: 'monitoring_stations',
}

/** 拼接 WMS 服务地址（用于地图瓦片图层） */
export function wmsUrl(config: GeoServerConfig = defaultConfig): string {
  return `${config.baseUrl}/wms`
}

/** 生成 WMS GetMap 请求参数 */
export function wmsParams(config: GeoServerConfig = defaultConfig) {
  return {
    service: 'WMS',
    version: '1.3.0',
    request: 'GetMap',
    layers: `${config.workspace}:${config.layer}`,
    styles: '',
    format: 'image/png',
    transparent: true,
    srs: 'EPSG:4326',
  }
}

/** 生成 WFS GetFeature 请求地址（用于查询要素） */
export function wfsUrl(config: GeoServerConfig = defaultConfig): string {
  const params = new URLSearchParams({
    service: 'WFS',
    version: '2.0.0',
    request: 'GetFeature',
    typeNames: `${config.workspace}:${config.layer}`,
    outputFormat: 'application/json',
    srsName: 'EPSG:4326',
  })
  return `${config.baseUrl}/wfs?${params.toString()}`
}

/** 探测 GeoServer 服务是否可用 */
export async function checkGeoServer(config: GeoServerConfig = defaultConfig): Promise<boolean> {
  try {
    const res = await fetch(`${config.baseUrl}/ows?service=WFS&version=2.0.0&request=GetCapabilities`, {
      signal: AbortSignal.timeout(3000),
    })
    return res.ok
  } catch {
    return false
  }
}
