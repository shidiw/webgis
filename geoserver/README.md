# GeoServer 地图服务配置（可选）

本项目默认使用内置示例数据运行，**无需安装 GeoServer**。本文档展示 GeoServer 服务的接入方式，对应招聘要求中"GeoServer 地图服务发布、WMS/WFS 服务"能力。

## 1. 发布 WMS 图层

1. 启动 GeoServer（默认 `http://localhost:8080/geoserver`）
2. 新建工作区 `geo_insight`
3. 新建数据存储，指向 PostgreSQL 数据库（PostGIS 插件）
4. 发布图层 `monitoring_stations`
5. 在 `src/utils/geoserver.ts` 中配置服务地址

## 2. WMS 服务调用示例

```
http://localhost:8080/geoserver/wms?
  service=WMS&version=1.3.0&request=GetMap
  &layers=geo_insight:monitoring_stations
  &bbox=-180,-90,180,90&width=800&height=600
  &srs=EPSG:4326&format=image/png&transparent=true
```

前端接入（Leaflet）：
```ts
L.tileLayer.wms('http://localhost:8080/geoserver/wms', {
  layers: 'geo_insight:monitoring_stations',
  format: 'image/png',
  transparent: true,
}).addTo(map)
```

## 3. WFS 要素查询示例

```
http://localhost:8080/geoserver/wfs?
  service=WFS&version=2.0.0&request=GetFeature
  &typeNames=geo_insight:monitoring_stations
  &outputFormat=application/json
```

## 4. 前端封装

`src/utils/geoserver.ts` 已封装：
- `wmsUrl()` / `wmsParams()` —— WMS 地图服务
- `wfsUrl()` —— WFS 要素服务
- `checkGeoServer()` —— 服务可用性探测

通过环境变量 `VITE_GEOSERVER_URL` 配置服务地址即可切换。
