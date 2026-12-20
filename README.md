<div align="center">

# ◈ 数字敦煌 · 莫高窟时空漫游

**一个前后端联动的 WebGIS 空间叙事作品 —— 从二维瓦片到三维洞窟，再到真实的空间数据库分析**

[![Vue](https://img.shields.io/badge/Vue-3.5-42b883?logo=vue.js)](https://vuejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178c6?logo=typescript)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-6.0-646cff?logo=vite)](https://vitejs.dev/)
[![Three.js](https://img.shields.io/badge/Three.js-WebGL-000000?logo=three.js)](https://threejs.org/)
[![OpenLayers](https://img.shields.io/badge/OpenLayers-WMS%2FWMTS-1a6f9a)](https://openlayers.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-PostGIS-336791?logo=postgresql)](https://postgis.net/)
[![Node.js](https://img.shields.io/badge/Node.js-API-339933?logo=node.js)](https://nodejs.org/)

</div>

---

## 🏜️ 项目主题

以世界文化遗产「敦煌莫高窟」为主题，沿一条**故事线**层层推进：从历史缘起，到千年纪年，到地理选址，到二维空间分布，走进三维洞窟，观赏窟中瑰宝，最后用一套**一站式智慧旅游**场景（何时去 → 怎么去 → 看什么 → 住哪吃）把空间分析落到现实需求。**九章叙事，每章换一种展示方式，整页磁吸停靠、层层递进**。

> **序** → **缘起** → **纪年** → **山川** → **区位** → **洞窟** → **瑰宝** → **智游** → **关于**

### 九个章节，各有看点

- 🏜️ **序**：实景大图 + 视差 + 星光粒子 + 数字滚动；**启动页支持访客直接进入或登录后进入**。右上角在启动后才显示登录入口，已登录显示个人账户，访客显示"登录"
- 📜 **缘起**：故事化文字 + **可点击的统计数字**（点击从后端读取朝代/题材明细），结尾以一句话引向下一章的时间轴
- 🕰️ **纪年**：**每个年代独立一整页**——366、439、581—618、618—907、1036、1900、1987、2016 共八个节点，全屏实景背景 + 大年份 + 深入叙述 + 事实卡片，翻页带滑动过渡；配图均为敦煌实地素材
- ⛰️ **山川**：悬停实景图切换（鸣沙山 ↔ 敦煌日落）并浮出空间解读，讲清"为什么是这里"
- 🗺️ **区位**：OpenLayers + 高德瓦片（GCJ-02）二维地图，**两视图切换、各占满一屏（不再堆叠断页）**——① **遗产分布图**：14 个 POI，**地名直接标在地图上并自动避让**、类型筛选、分布统计、丝路连线、坐标纠偏工具，初始视野自动框住全部点位、左右留白对称不偏，点击点位可「⤢ 全图」一键复位（含 Esc）；地图带**比例尺 / 指北针 / 缩放 / 全屏控件**；② **空间研判台**：以"莫高窟周边划定建设控制带"这一**真实决策问题**切入，进入即自动跑一次分析，在**真实高德底图**上画缓冲圆并**完整框住**、圈内覆盖的现实要素直接标注到地图上，把"画圈"翻译成"划定保护控制带、附近检索、选址合规审查、古道穿越核查"等现实需求
- 🕯️ **洞窟**：**四座代表性洞窟做成左侧模块，点哪个进哪个**——① 第 285 窟（西魏禅窟，按实测 6.15×6.30 m、覆斗顶藻井、西壁三龛、南北八禅窟、中央土坛，坛上不臆造塑像）；② 第 254 窟（北魏塔庙窟，人字披椽子 + 中心塔柱四面开龛 + 千佛 1235 身）；③ 第 220 窟（初唐经变窟，覆斗顶 + 西壁佛龛 + 南北通壁经变画）；④ 第 17 窟（藏经洞影窟，禅床洪辩像 + 双树壁画 + 告身碑）。四壁映射真实壁画影像，场景内标注实测参数与来源；**点击发光标记或热点列表看构件解读，点空白 / 关闭按钮 / Esc 均可关闭解读卡片**
- 💎 **瑰宝**：6 件代表性彩塑/壁画/文献的画廊（3×2 排布、整章可滚，6 张全部可见），**卡片与详情均用对应实景图片背景并裁切不同区域突出细节**，鼠标悬停放大细节，点击展品立即在网格上方展开详情
- 🧭 **智游**：一站式智慧旅游——① **何时去**：1560 条到访记录**全部落到地图**（散点默认显示）+ 按景点聚合成**三维柱状图**（**柱底精确落在点位、不再悬浮**，柱高随到访量、颜色随热度，景点名标在柱底右侧并自动避让），按**月份横排筛选（全年 + 1—12 月，按敦煌旅游季节性分布）**，配**全年月度客流柱状图**（旺季 5—10 月）；② **怎么去**：**4452 条航线 OD**（90 城市 × 18 景点 × 6 年份），**线宽随客流人气变化、普通航线为虚线、流动飞机图标随航向旋转**，**城市名标注在地图上并自动避让**，年度趋势用 SVG 折线面积图呈现；③ **看什么**：左侧**12 个真实敦煌景点**地图（地名标注 + 自动避让 + 初始视野框住全部景点）联动右侧 Three.js 三维场景，每个景点有独立场景——九层楼（实测 45 m / 面阔 14.4 m / 上两层八角攒尖 / 35.5 m 大佛）、小方盘城（24.5×26.4 m / 残高 9.7 m / 西北开门）、阳关烽燧、汉长城芦苇夹层、西千佛洞崖壁窟群、三危山、宕泉河谷、月牙泉、雅丹；④ **住哪吃**：Dijkstra 最短路 + 餐饮住宿最佳选址，**只在底图上显示起点、终点、路径点与餐饮/旅店/景点**，服务点用**独一无二的图标化缩略图**（类型图标 + 名称首字 + 不同色系，不再是同一张风景图）四方位错落防压盖，路线节点校准到高德真实道路走向、最短路线白色描边 + 橙色加粗，**视野自动框住整条路线 + 全部服务点**
- 👤 **关于**：个人背景、求职意向与技术栈

> 顶部可**登录**（短信验证码 / 密码），登录后右上角变为个人账户；未登录也可作为访客完整漫游。**全站无音频**，讲解全部以文字呈现。

---

## 🔗 前后端 + 数据库联动（本次重点）

这是一个**真实可运行**的全栈链路，不是静态展示：

```
前端交互 (Vue)
   │  fetch /api/*
   ▼
Vite 代理 (5173 / 4173)
   │
   ▼
Node.js API (server/index.js，零依赖)
   │
   ├─ 有 PostgreSQL → PostGIS 空间函数
   └─ 无数据库 → 内存兜底（开箱即用）
```

**三类真实联动：**

1. **登录系统**：`POST /api/auth/send-code` → `POST /api/auth/login`，后端返回用户 `id / 昵称 / 手机号(脱敏) / 登录方式 / 登录次数`，前端渲染用户卡片。密码用 scrypt 加盐存储，Token 用 HMAC 签名。
2. **行为采集与统计**：点击章节、POI、热点、指标、登录、空间分析都会 `POST /api/track` 入库；`GET /api/stats` 聚合返回行为分布、热门地点。
3. **空间分析**：`SpatialLab` 面板选择点位与半径，调用后端四种分析，结果直接**在真实底图上高亮并标注覆盖要素名称**，并用现实业务语言解释用途——
   - `POST /api/analysis/buffer` 服务范围划定（如保护控制带 / 门店覆盖）→ 返回 GeoJSON，**并列出圈内覆盖的现实要素及距离**
   - `POST /api/analysis/within` 附近检索（ST_DWithin，如"附近 3 公里"）→ 同时查 heritage 与 surroundings
   - `POST /api/analysis/overlay` 选址合规审查（ST_Intersection，算压占保护区面积）
   - `POST /api/analysis/topology` 关系核查（within / intersects / disjoint，如古道是否穿越保护区）
4. **智慧旅游数据集**：`server/travel-data.js` 用确定性种子生成**千条级**数据——1560 条到访记录（按**月份**分布，5—10 月旺季权重更高）、4452 条航线 OD（90 城市 × 18 景点 × 6 年份，累计约 52 万人次）、11 个餐饮住宿 POI、**31 节点 45 边路网**（节点校准到高德真实道路走向）。接口：
   - `GET /api/travel/visits?month=` 按**月份**（全年 + 1—12）聚合 → 全部散点 + 景点级 `spots`（带坐标）+ 月度/景点/时段统计
   - `GET /api/travel/flights?top=&year=` 按年份筛选、按客流人气排序 → 航线按人气加粗
   - `GET /api/travel/flight-trend` 年度客流趋势 → 图表（体现疫情后回升）
   - `GET /api/travel/meta` 航线年份、总客流等元数据
   - `GET /api/travel/shortest` Dijkstra 最短路、`GET /api/travel/service` 最佳选址

**数据库双模式**：检测到 PostgreSQL 环境变量即用 PostGIS（`db/schema.sql` 含游客表、行为日志表、空间数据表与空间函数）；否则自动用内存兜底——**因此开箱即用，无需先装数据库**。

---

## 🚀 快速开始

```bash
# 终端 1：启动后端 API（零依赖，无需 npm install）
node server/index.js          # → http://localhost:3001

# 终端 2：启动前端
npm install
npm run dev                   # → http://localhost:5173
```

访问后即可完整体验：登录、行为统计、空间分析、三维洞窟、二维地图。**不需要装 PostgreSQL / PostGIS / GeoServer，也不需要科学上网**（高德瓦片国内直连）。

> 若已启动后端，前端会自动连上；若未启动，页面仍可正常浏览（API 请求降级处理），只是统计与空间分析不可用。

也可一键启动前后端：

```bash
npm run dev:full
```

---

## ✨ 亮点速览

| 模块 | 技术 | 效果 |
|---|---|---|
| 三维洞窟 | Three.js / WebGL | **4 窟模块切换**：285（实测 6.15×6.30 m 覆斗顶三龛八禅窟 + 2.3 m 土坛）、254（中心塔柱 + 人字披）、220（经变窟）、17（藏经洞影窟）；真实壁画贴图 + 实测参数标注 + 热点解读可关闭 |
| 形制考据 | 敦煌研究院 / 学术测绘 | 页面中显式标注实测尺寸与数据来源，坛上不臆造塑像，热点解读注明争议（如中央佛塔年代诸说） |
| 场景交互 | 射线拾取 + 拖拽 | 点击光点/热点/展品立即查看**对应解读**，不自动播放 |
| 二维地图 | OpenLayers + 高德瓦片 | GCJ-02、矢量/影像切换、14 POI、丝路连线、坐标纠偏、比例尺/指北针/缩放/全屏控件 |
| 空间分析 | PostGIS / 内存兜底 | 四种真实分析，结果在**真实底图上高亮并标注覆盖要素名称** |
| 智慧旅游 | 千条级数据集 + OL/Three.js | 1560 到访**全散点 + 三维柱状（柱底落点、不悬浮）** + **月份筛选** + 4452 条航线按人气加粗/虚线/飞机图标 + SVG 年度趋势 + 12 景点独立 VR 场景（按实测参数）+ 31×45 路网最短路与唯一图标气泡标注 |
| 登录系统 | Node + scrypt + HMAC | 短信验证码 / 密码登录，用户数据入库 |
| 滚动叙事 | scroll-snap + IntersectionObserver | 章节磁吸停靠、整页入场过渡、渐显、进度条，排版参考故事大赛作品 |
| 鼠标特效 | 自定义光标 | 惯性光环 + 悬停放大 |

> 🔇 本项目已**撤掉全部音频功能**，讲解全部以文字呈现，不自动播放、不打扰阅读。

---

## 🛠️ 技术栈（对应岗位要求）

| 分类 | 技术 | 岗位要求对照 |
|---|---|---|
| **前端三件套** | HTML5 / CSS3 / JavaScript | ✅ 熟练掌握 |
| **前端框架** | Vue 3 | ✅ React/Vue/Angular 至少一种 |
| **TypeScript** | TS 5.7 | ✅ TypeScript / ES6+ |
| **工程化** | Vite 6 / 手动分包 | ✅ Webpack/Vite 构建工具 |
| **三维引擎** | Three.js / WebGL / 点云 / 射线拾取 | ✅ WebGL / Three.js / Cesium.js |
| **地图库** | OpenLayers | ✅ 空间数据可视化与编辑 |
| **地图服务** | 高德瓦片 / GeoServer / WMS / WMTS | ✅ 瓦片 / WMS / WMTS 数据处理 |
| **空间数据库** | PostgreSQL / PostGIS / 空间函数 | ✅ PostGIS / PostgreSQL |
| **后端** | Node.js / 零依赖 HTTP API | ✅ 服务端接口 |

---

## 🗂️ 项目结构

```
geo-insight-portfolio/
├── src/
│   ├── App.vue                     # 九章叙事主页（整章总控）
│   ├── components/
│   │   ├── Splash.vue              # ★ 启动/登录界面（访客直达 / 登录后放行）
│   │   ├── PoiMap.vue              # OpenLayers + 高德瓦片二维地图 + 覆盖要素标注 + 地图控件
│   │   ├── CaveExplorer.vue        # ★ Three.js 第285窟实测形制 1:1 复原 + 真实壁画贴图（核心）
│   │   ├── SpatialLab.vue          # ★ 空间分析台（前后端联动 + 覆盖要素清单 + 右侧出图）
│   │   ├── SmartTravel.vue         # ★ 智慧旅游主容器（何时去→怎么去→看什么→住哪吃）
│   │   ├── HeatmapPanel.vue        # ★ 1560 条全散点 + 景点三维柱状（柱底落点）+ 月份筛选 + 月度柱状图
│   │   ├── FlightMap.vue           # ★ 4452 条航线飞线 + 按人气加粗 + 虚线 + 飞机图标 + 城市名避让标注
│   │   ├── VRExperience.vue        # ★ 地图联动 Three.js 三维虚拟游览（12 景点独立场景，按实测参数建模）
│   │   ├── RoutePlanner.vue        # ★ 31×45 Dijkstra 路网（贴合真实道路走向）+ 唯一图标气泡选址
│   │   ├── LoginModal.vue          # ★ 登录系统 UI
│   │   ├── MetricCard.vue          # ★ 可点击统计数字
│   │   ├── Timeline.vue            # ★ 纪年章：八个年代各一整页，实景背景 + 深入文字 + 事实卡片
│   │   ├── Treasures.vue           # 瑰宝画廊（点击即展开详情）
│   │   └── CustomCursor.vue        # 自定义鼠标光标
│   ├── utils/
│   │   ├── api.ts                  # ★ 前端 API 封装
│   │   ├── store.ts                # ★ 全局登录态
│   │   ├── narration.ts            # 语音讲解接口（已整体 no-op 撤掉）
│   │   ├── dunhuang.ts             # POI / 热点 / 时间轴 / 瑰宝 / 指标数据
│   │   ├── spatial.ts              # 空间算法
│   │   ├── geoserver.ts            # WMS/WFS 封装
│   │   └── useReveal.ts            # 滚动渐显 + 整页入场过渡
│   └── styles/global.css           # 主题 + 磁吸 + 整页过渡动画
├── public/images/                  # 本地实景图片
├── db/schema.sql                   # ★ PostGIS 建表 + 空间函数
├── server/index.js                 # ★ 零依赖 Node 后端（双模式）
├── server/travel-data.js           # ★ 千条级智慧旅游数据集（航线/到访/路网）
├── geoserver/README.md             # GeoServer 配置指南
└── vite.config.ts                  # 构建 / 代理配置（含 preview 代理）
```
（★ 为本次新增/重构的前后端联动模块）

---

## 🧩 可选：连接真实 PostGIS 数据库

默认内存兜底即可运行。若要切换到真实数据库：

```bash
# 1. 安装 PostgreSQL + PostGIS，创建库 dunhuang
createdb dunhuang
psql -U postgres -d dunhuang -f db/schema.sql

# 2. 设置环境变量（后端启动时自动探测）
export PGHOST=localhost PGPORT=5432 PGDATABASE=dunhuang PGUSER=postgres PGPASSWORD=xxx
node server/index.js
```

后端日志会显示 `数据库模式: PostgreSQL + PostGIS`，此时所有空间分析走真实 PostGIS 函数。

---

## 📮 关于作者

**张凯文** · 首都师范大学 资源环境与旅游学院 · 地图学与地理信息系统（推免）

自学编程基础与前端工程，能读懂代码、检索资料并独立改错；把地理空间问题变成可交互、可探索、好看的作品，是这个项目最想证明的事。

- 📧 m13506285915@163.com
- 🔗 GitHub: [shidiw/webgis](https://github.com/shidiw/webgis)
- 🌐 在线演示: [https://shidiw.github.io/webgis/](https://shidiw.github.io/webgis/)（开启 Pages 后可用）

> 本项目为求职展示用途；实景图片来自 Unsplash / 网络公开素材，主题数据为教学示例；三维场景、点云、空间算法、空间分析、瓦片地图与前后端联动均为真实实现。
