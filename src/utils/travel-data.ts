// @ts-nocheck
/**
 * 智慧旅游数据集（确定性种子随机，保证每次启动数据一致）
 * 提供：游客访问记录(1500+)、航线OD(4000+，含年份/人气)、餐饮住宿POI、路网图
 * 这些数据用于驱动前端热力图 / 航线动画 / 路网选址等真实分析场景。
 */

// 简单可复现的伪随机
function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const rnd = mulberry32(20261216)
const pick = (arr) => arr[Math.floor(rnd() * arr.length)]
const between = (a, b) => a + rnd() * (b - a)

/** 敦煌景点（终点，GCJ-02 近似坐标） */
export const scenicSpots = [
  { id: 'mogao', name: '莫高窟', lng: 94.8042, lat: 40.0379, weight: 1.0 },
  { id: 'crescent', name: '鸣沙山月牙泉', lng: 94.6682, lat: 40.0836, weight: 0.9 },
  { id: 'yangguan', name: '阳关', lng: 94.1029, lat: 39.9958, weight: 0.5 },
  { id: 'yumen', name: '玉门关', lng: 93.8635, lat: 40.3587, weight: 0.55 },
  { id: 'yulin', name: '榆林窟', lng: 96.2156, lat: 40.1502, weight: 0.45 },
  { id: 'xiqianfo', name: '西千佛洞', lng: 94.3712, lat: 40.0238, weight: 0.4 },
  { id: 'yardang', name: '雅丹魔鬼城', lng: 93.1728, lat: 40.5206, weight: 0.5 },
  { id: 'museum', name: '敦煌博物馆', lng: 94.6602, lat: 40.1415, weight: 0.6 },
  { id: 'sanwei', name: '三危山', lng: 94.7234, lat: 40.0489, weight: 0.3 },
  { id: 'digital', name: '数字展示中心', lng: 94.6712, lat: 40.1289, weight: 0.7 },
  { id: 'ancient', name: '敦煌古城', lng: 94.6982, lat: 40.0936, weight: 0.42 },
  { id: 'hechang', name: '河仓城', lng: 93.9102, lat: 40.3721, weight: 0.3 },
  { id: 'hanwall', name: '汉长城遗址', lng: 93.8845, lat: 40.3612, weight: 0.35 },
  { id: 'leiyin', name: '雷音寺', lng: 94.6725, lat: 40.0882, weight: 0.48 },
  { id: 'baima', name: '白马塔', lng: 94.6598, lat: 40.1352, weight: 0.38 },
  { id: 'danghe', name: '党河风情线', lng: 94.6535, lat: 40.1306, weight: 0.55 },
  { id: 'xihu', name: '敦煌西湖湿地', lng: 94.0521, lat: 40.0832, weight: 0.28 },
  { id: 'subei', name: '肃北蒙古风情园', lng: 94.8652, lat: 39.9182, weight: 0.32 },
]

/** 客源城市（航线起点，全国主要城市，覆盖多省份；pop 为客源规模权重） */
export const originCities = [
  { name: '北京', lng: 116.4074, lat: 39.9042, pop: 1.0 }, { name: '上海', lng: 121.4737, lat: 31.2304, pop: 1.0 },
  { name: '广州', lng: 113.2644, lat: 23.1291, pop: 0.95 }, { name: '深圳', lng: 114.0579, lat: 22.5431, pop: 0.92 },
  { name: '成都', lng: 104.0665, lat: 30.5723, pop: 0.9 }, { name: '重庆', lng: 106.5516, lat: 29.5630, pop: 0.88 },
  { name: '西安', lng: 108.9398, lat: 34.3416, pop: 0.95 }, { name: '杭州', lng: 120.1551, lat: 30.2741, pop: 0.85 },
  { name: '南京', lng: 118.7969, lat: 32.0603, pop: 0.8 }, { name: '武汉', lng: 114.3055, lat: 30.5928, pop: 0.82 },
  { name: '长沙', lng: 112.9388, lat: 28.2282, pop: 0.75 }, { name: '郑州', lng: 113.6254, lat: 34.7466, pop: 0.78 },
  { name: '济南', lng: 117.1201, lat: 36.6512, pop: 0.7 }, { name: '青岛', lng: 120.3826, lat: 36.0671, pop: 0.72 },
  { name: '天津', lng: 117.2009, lat: 39.0842, pop: 0.74 }, { name: '沈阳', lng: 123.4315, lat: 41.8057, pop: 0.65 },
  { name: '哈尔滨', lng: 126.6425, lat: 45.7563, pop: 0.62 }, { name: '长春', lng: 125.3235, lat: 43.8171, pop: 0.58 },
  { name: '昆明', lng: 102.8329, lat: 24.8801, pop: 0.7 }, { name: '贵阳', lng: 106.6302, lat: 26.6470, pop: 0.55 },
  { name: '南宁', lng: 108.3669, lat: 22.8170, pop: 0.55 }, { name: '福州', lng: 119.2965, lat: 26.0745, pop: 0.6 },
  { name: '厦门', lng: 118.0894, lat: 24.4798, pop: 0.65 }, { name: '合肥', lng: 117.2272, lat: 31.8206, pop: 0.6 },
  { name: '南昌', lng: 115.8582, lat: 28.6829, pop: 0.55 }, { name: '太原', lng: 112.5489, lat: 37.8706, pop: 0.58 },
  { name: '石家庄', lng: 114.5149, lat: 38.0428, pop: 0.6 }, { name: '兰州', lng: 103.8343, lat: 36.0611, pop: 0.85 },
  { name: '西宁', lng: 101.7782, lat: 36.6171, pop: 0.62 }, { name: '银川', lng: 106.2782, lat: 38.4872, pop: 0.6 },
  { name: '乌鲁木齐', lng: 87.6168, lat: 43.8256, pop: 0.8 }, { name: '拉萨', lng: 91.1322, lat: 29.6604, pop: 0.55 },
  { name: '海口', lng: 110.3312, lat: 20.0311, pop: 0.5 }, { name: '大连', lng: 121.6147, lat: 38.9140, pop: 0.58 },
  { name: '苏州', lng: 120.5853, lat: 31.2989, pop: 0.7 }, { name: '无锡', lng: 120.3119, lat: 31.4912, pop: 0.6 },
  { name: '宁波', lng: 121.5498, lat: 29.8683, pop: 0.62 }, { name: '温州', lng: 120.6994, lat: 27.9949, pop: 0.55 },
  { name: '洛阳', lng: 112.4518, lat: 34.6197, pop: 0.58 }, { name: '开封', lng: 114.3074, lat: 34.7971, pop: 0.5 },
  { name: '济南', lng: 117.1201, lat: 36.6512, pop: 0.68 }, { name: '烟台', lng: 121.4479, lat: 37.4638, pop: 0.5 },
  { name: '徐州', lng: 117.2845, lat: 34.2058, pop: 0.52 }, { name: '常州', lng: 119.9736, lat: 31.8114, pop: 0.5 },
  { name: '南通', lng: 120.8943, lat: 32.0162, pop: 0.5 }, { name: '绍兴', lng: 120.5824, lat: 30.0028, pop: 0.5 },
  { name: '嘉兴', lng: 120.7551, lat: 30.7463, pop: 0.48 }, { name: '金华', lng: 119.6496, lat: 29.0794, pop: 0.48 },
  { name: '泉州', lng: 118.5952, lat: 24.9064, pop: 0.52 }, { name: '珠海', lng: 113.5767, lat: 22.2710, pop: 0.5 },
  { name: '东莞', lng: 113.7463, lat: 23.0207, pop: 0.6 }, { name: '佛山', lng: 113.1214, lat: 23.0218, pop: 0.6 },
  { name: '桂林', lng: 110.2900, lat: 25.2736, pop: 0.55 }, { name: '三亚', lng: 109.5119, lat: 18.2528, pop: 0.5 },
  { name: '揭阳', lng: 116.3794, lat: 23.5494, pop: 0.42 }, { name: '汕头', lng: 116.6818, lat: 23.3537, pop: 0.45 },
  { name: '遵义', lng: 106.9270, lat: 27.7258, pop: 0.42 }, { name: '大理', lng: 100.2676, lat: 25.6065, pop: 0.5 },
  { name: '丽江', lng: 100.2330, lat: 26.8721, pop: 0.5 }, { name: '西双版纳', lng: 100.7972, lat: 22.0016, pop: 0.42 },
  { name: '绵阳', lng: 104.6797, lat: 31.4671, pop: 0.45 }, { name: '宜宾', lng: 104.6425, lat: 28.7695, pop: 0.42 },
  { name: '咸阳', lng: 108.7091, lat: 34.3294, pop: 0.42 }, { name: '宝鸡', lng: 107.2363, lat: 34.3616, pop: 0.4 },
  { name: '天水', lng: 105.7249, lat: 34.5809, pop: 0.4 }, { name: '张掖', lng: 100.4497, lat: 38.9259, pop: 0.42 },
  { name: '嘉峪关', lng: 98.2905, lat: 39.7717, pop: 0.4 }, { name: '酒泉', lng: 98.5100, lat: 39.7305, pop: 0.42 },
  { name: '武威', lng: 102.6346, lat: 37.9275, pop: 0.38 }, { name: '喀什', lng: 75.9898, lat: 39.4704, pop: 0.45 },
  { name: '伊犁', lng: 81.3179, lat: 43.9218, pop: 0.42 }, { name: '库尔勒', lng: 86.1451, lat: 41.7641, pop: 0.38 },
  { name: '格尔木', lng: 94.9031, lat: 36.3996, pop: 0.35 }, { name: '敦煌', lng: 94.6612, lat: 40.1421, pop: 0.5 },
  { name: '白银', lng: 104.1387, lat: 36.5494, pop: 0.32 }, { name: '庆阳', lng: 107.6383, lat: 35.7027, pop: 0.32 },
  { name: '榆林', lng: 109.7347, lat: 38.2857, pop: 0.38 }, { name: '延安', lng: 109.4899, lat: 36.5857, pop: 0.4 },
  { name: '大同', lng: 113.3001, lat: 40.0764, pop: 0.38 }, { name: '包头', lng: 109.8403, lat: 40.6574, pop: 0.38 },
  { name: '呼和浩特', lng: 111.7492, lat: 40.8426, pop: 0.48 }, { name: '秦皇岛', lng: 119.6004, lat: 39.9354, pop: 0.4 },
  { name: '唐山', lng: 118.1804, lat: 39.6305, pop: 0.45 }, { name: '保定', lng: 115.4658, lat: 38.8740, pop: 0.42 },
  { name: '邯郸', lng: 114.5391, lat: 36.6255, pop: 0.4 }, { name: '衡阳', lng: 112.5722, lat: 26.8934, pop: 0.4 },
  { name: '岳阳', lng: 113.1293, lat: 29.3706, pop: 0.4 }, { name: '宜昌', lng: 111.2865, lat: 30.6912, pop: 0.42 },
  { name: '襄阳', lng: 112.1222, lat: 32.0091, pop: 0.4 }, { name: '株洲', lng: 113.1305, lat: 27.8276, pop: 0.38 },
]

/** 餐饮 / 住宿 POI（围绕敦煌城区，GCJ-02） */
export const servicePoi = [
  { id: 'h1', name: '敦煌宾馆', type: '住宿', lng: 94.6612, lat: 40.1421, rating: 4.6, price: 480 },
  { id: 'h2', name: '飞天大酒店', type: '住宿', lng: 94.6588, lat: 40.1398, rating: 4.5, price: 420 },
  { id: 'h3', name: '鸣沙山客栈', type: '住宿', lng: 94.6691, lat: 40.0855, rating: 4.7, price: 360 },
  { id: 'h4', name: '丝路驿站民宿', type: '住宿', lng: 94.6738, lat: 40.1276, rating: 4.8, price: 298 },
  { id: 'h5', name: '敦煌山庄', type: '住宿', lng: 94.7023, lat: 40.0512, rating: 4.9, price: 680 },
  { id: 'r1', name: '沙洲夜市', type: '餐饮', lng: 94.6647, lat: 40.1389, rating: 4.5, price: 60 },
  { id: 'r2', name: '敦煌特色驴肉黄面', type: '餐饮', lng: 94.6601, lat: 40.1367, rating: 4.7, price: 45 },
  { id: 'r3', name: '月牙泉山庄餐厅', type: '餐饮', lng: 94.6679, lat: 40.0843, rating: 4.4, price: 88 },
  { id: 'r4', name: '丝路驼铃餐厅', type: '餐饮', lng: 94.6703, lat: 40.1309, rating: 4.6, price: 72 },
  { id: 'r5', name: '党河风情线美食街', type: '餐饮', lng: 94.6562, lat: 40.1341, rating: 4.3, price: 40 },
  { id: 'r6', name: '莫高窟游客中心餐厅', type: '餐饮', lng: 94.8021, lat: 40.0345, rating: 4.2, price: 55 },
]

/**
 * 路网节点：敦煌城区棋盘路网 + 通往各景区的干线（GCJ-02 近似）
 * 结构参考真实敦煌道路格局：城区以沙洲夜市/党河为轴，向西出城通阳关、
 * 向东沿宕泉河至莫高窟，向南至鸣沙山月牙泉，构成 30 节点 / 43 边网络。
 */
export const roadNodes = [
  { id: 'n0', name: '敦煌城区', lng: 94.6620, lat: 40.1400 },
  { id: 'n1', name: '沙洲夜市', lng: 94.6647, lat: 40.1389 },
  { id: 'n2', name: '党河桥', lng: 94.6720, lat: 40.1250 },
  { id: 'n3', name: '敦煌博物馆', lng: 94.6602, lat: 40.1415 },
  { id: 'n4', name: '西关路口', lng: 94.6500, lat: 40.1350 },
  { id: 'n5', name: '东关路口', lng: 94.6800, lat: 40.1400 },
  { id: 'n6', name: '南关路口', lng: 94.6650, lat: 40.1250 },
  { id: 'n7', name: '北关路口', lng: 94.6620, lat: 40.1500 },
  { id: 'n8', name: '鸣沙山口', lng: 94.6690, lat: 40.0950 },
  { id: 'n9', name: '月牙泉', lng: 94.6682, lat: 40.0836 },
  { id: 'n10', name: '鸣沙山景区', lng: 94.6750, lat: 40.0880 },
  // 敦煌城区→莫高窟沿 S314 省道/莫高窟连接线东南向，节点贴合真实道路走向
  { id: 'n11', name: '三危山口', lng: 94.7180, lat: 40.0720 },
  { id: 'n30', name: '宕泉河大桥', lng: 94.7480, lat: 40.0560 },
  { id: 'n12', name: '莫高窟岔口', lng: 94.7820, lat: 40.0460 },
  { id: 'n13', name: '莫高窟', lng: 94.8042, lat: 40.0379 },
  { id: 'n14', name: '数字展示中心', lng: 94.6712, lat: 40.1289 },
  { id: 'n15', name: '敦煌机场', lng: 94.6920, lat: 40.1600 },
  { id: 'n16', name: '西千佛洞路口', lng: 94.4500, lat: 40.0300 },
  { id: 'n17', name: '西千佛洞', lng: 94.3712, lat: 40.0238 },
  { id: 'n18', name: '阳关路口', lng: 94.1029, lat: 39.9958 },
  { id: 'n19', name: '阳关遗址', lng: 94.0850, lat: 39.9920 },
  { id: 'n20', name: '玉门关岔口', lng: 93.9500, lat: 40.2600 },
  { id: 'n21', name: '玉门关', lng: 93.8635, lat: 40.3587 },
  { id: 'n22', name: '河仓城', lng: 93.8956, lat: 40.3321 },
  { id: 'n23', name: '汉长城', lng: 93.9102, lat: 40.3456 },
  { id: 'n24', name: '雅丹路口', lng: 93.4000, lat: 40.4500 },
  { id: 'n25', name: '雅丹魔鬼城', lng: 93.1728, lat: 40.5206 },
  { id: 'n26', name: '党河水库', lng: 94.3821, lat: 39.9872 },
  { id: 'n27', name: '肃北路口', lng: 94.7450, lat: 39.9600 },
  { id: 'n28', name: '榆林窟岔口', lng: 95.9000, lat: 40.1500 },
  { id: 'n29', name: '榆林窟', lng: 96.2156, lat: 40.1502 },
]
// [起点, 终点, 里程km] —— 城区路段短、景区干线长
export const roadEdges = [
  ['n0','n1',0.4],['n0','n3',0.5],['n0','n2',1.6],['n0','n4',1.2],['n0','n5',1.5],
  ['n0','n7',1.0],['n1','n2',1.4],['n1','n4',1.5],['n2','n6',0.6],['n3','n4',1.0],
  ['n3','n7',0.9],['n5','n7',1.6],['n5','n14',1.4],['n5','n15',2.6],['n6','n8',3.2],
  ['n6','n14',0.7],['n8','n9',1.5],['n8','n10',1.1],['n9','n10',1.2],['n2','n14',1.0],
  ['n5','n11',6.8],['n11','n30',3.4],['n30','n12',3.6],['n12','n13',2.6],['n14','n11',5.2],['n8','n11',5.8],
  ['n0','n16',22],['n16','n17',7.5],['n16','n18',24],['n18','n19',1.8],['n16','n26',8.0],
  ['n11','n20',18],['n20','n21',11],['n20','n22',6.5],['n22','n23',2.0],['n21','n23',3.1],
  ['n20','n24',32],['n24','n25',17],['n0','n27',9.5],['n27','n28',26],['n28','n29',28],
  ['n12','n27',12],['n6','n16',21],['n10','n14',2.4],
]

function haversine(lng1, lat1, lng2, lat2) {
  const R = 6371000, rad = Math.PI / 180
  const dLat = (lat2 - lat1) * rad, dLng = (lng2 - lng1) * rad
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(a))
}

/** 生成 1500+ 条游客访问记录：月份 × 小时 × 景点 × 客源 */
export const visits = []
export const VISIT_MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
// 敦煌旅游季节性：5-10 月旺季，冬春淡季。按权重抽取月份，让"何时去"有真实意义。
const monthWeights = [0.30, 0.35, 0.60, 0.85, 1.25, 1.45, 1.70, 1.60, 1.20, 0.95, 0.45, 0.30]
const monthWSum = monthWeights.reduce((a, b) => a + b, 0)
const N = 1560
const spotWeightSum = scenicSpots.reduce((a, s) => a + s.weight, 0)
for (let i = 0; i < N; i++) {
  let r = rnd(), spot = scenicSpots[0], acc = 0
  for (const s of scenicSpots) { acc += s.weight; if (r <= acc / spotWeightSum) { spot = s; break } }
  const hour = rnd() < 0.5 ? Math.floor(between(9, 12)) : Math.floor(between(14, 17))
  // 按季节权重抽月份
  let mr = rnd() * monthWSum, month = 12, macc = 0
  for (let m = 0; m < 12; m++) { macc += monthWeights[m]; if (mr <= macc) { month = m + 1; break } }
  const day = `2026-${String(month).padStart(2, '0')}-${String(1 + Math.floor(rnd() * 28)).padStart(2, '0')}`
  const city = pick(originCities)
  const lng = spot.lng + between(-0.012, 0.012)
  const lat = spot.lat + between(-0.010, 0.010)
  visits.push({
    id: i + 1,
    spot: spot.name, spotId: spot.id,
    city: city.name,
    month, day, hour,
    lng: +lng.toFixed(5), lat: +lat.toFixed(5),
    stay: Math.round(between(30, 240)),
  })
}

/**
 * 航线 OD：客源城市 → 敦煌景点，覆盖 6 个年份
 * 每条航线带 year 与 passengers（年度客流人气），用于按人气加粗航线。
 * 城市数 × 景点数 × 年份抽样 → 数千条，构成有分析价值的数据集。
 */
export const flightYears = [2020, 2021, 2022, 2023, 2024, 2025]
export const flights = []
let flightId = 0
for (const city of originCities) {
  for (const spot of scenicSpots) {
    // 并非所有城市都飞所有景点：按人气概率保留组合，越热门越全
    const keepProb = 0.35 + 0.5 * spot.weight * city.pop
    if (rnd() > keepProb) continue
    const distKm = Math.round(haversine(city.lng, city.lat, spot.lng, spot.lat) / 1000)
    for (const year of flightYears) {
      // 客流：城市规模 × 景点热度 × 年份增长（疫情后恢复）+ 随机波动
      const yearFactor = year === 2020 || year === 2021 ? 0.45 : (year === 2022 ? 0.7 : (year - 2021) * 0.32)
      const base = 260 * city.pop * (0.5 + spot.weight) * yearFactor
      const passengers = Math.max(12, Math.round(base * between(0.7, 1.35)))
      flights.push({
        id: ++flightId,
        from: city.name, fromLng: city.lng, fromLat: city.lat,
        to: spot.name, toId: spot.id, toLng: spot.lng, toLat: spot.lat,
        distKm,
        durationMin: Math.round(distKm / 12 + 55),
        year, passengers,
      })
    }
  }
}

/** 按日/小时聚合访问量（供图表与热力图） */
export function aggregate({ month = 'all', hour = 'all' } = {}) {
  let rows = visits
  if (month !== 'all') rows = rows.filter((v) => v.month === Number(month))
  if (hour !== 'all') rows = rows.filter((v) => v.hour === Number(hour))
  const bySpot = {}
  const byHour = {}
  const byMonth = {}
  VISIT_MONTHS.forEach((m) => { byMonth[m] = 0 })
  visits.forEach((v) => { byMonth[v.month] = (byMonth[v.month] || 0) + 1 })
  rows.forEach((v) => {
    bySpot[v.spot] = (bySpot[v.spot] || 0) + 1
    byHour[v.hour] = (byHour[v.hour] || 0) + 1
  })
  const stayMax = Math.max(1, ...rows.map((v) => v.stay))
  // 交叉表：全年「景点 × 月份」人次矩阵（不受当前切片筛选影响，便于看每月哪景点最热）。
  // 数据口径固定为 2026 年全年（visits.day 均为 2026-xx-xx），共 1,560 条。
  const cross = {}
  visits.forEach((v) => {
    if (!cross[v.spot]) cross[v.spot] = {}
    cross[v.spot][v.month] = (cross[v.spot][v.month] || 0) + 1
  })
  const spotTotalAll = {}
  visits.forEach((v) => { spotTotalAll[v.spot] = (spotTotalAll[v.spot] || 0) + 1 })
  const spotRankAll = Object.entries(spotTotalAll).sort((a, b) => b[1] - a[1]).map(([name]) => name)
  return {
    total: rows.length,
    year: 2026,
    datasetTotal: visits.length,
    cross,
    spotRankAll,
    // 每位游客一条：[lng, lat, 停留权重, 景点, 客源城市, 时段]
    points: rows.map((v) => [v.lng, v.lat, +(0.3 + v.stay / stayMax * 0.7).toFixed(3), v.spot, v.city, v.hour]),
    // 景点级聚合（带坐标），供地图三维柱状使用
    spots: Object.entries(bySpot).map(([name, cnt]) => {
      const s = scenicSpots.find((x) => x.name === name)
      return { name, cnt, lng: s ? s.lng : 94.7, lat: s ? s.lat : 40.1 }
    }).sort((a, b) => b.cnt - a.cnt),
    bySpot: Object.entries(bySpot).map(([name, cnt]) => ({ name, cnt })).sort((a, b) => b.cnt - a.cnt),
    byHour: Object.entries(byHour).map(([h, cnt]) => ({ hour: Number(h), cnt })).sort((a, b) => a.hour - b.hour),
    byMonth: VISIT_MONTHS.map((m) => ({ month: m, cnt: byMonth[m] || 0 })),
  }
}

/** Dijkstra 最短路（节点索引） */
export function shortestPath(fromId, toId) {
  const idx = Object.fromEntries(roadNodes.map((n, i) => [n.id, i]))
  const s = idx[fromId], t = idx[toId]
  if (s === undefined || t === undefined) return null
  const dist = roadNodes.map(() => Infinity)
  const prev = roadNodes.map(() => -1)
  const visited = roadNodes.map(() => false)
  dist[s] = 0
  for (let k = 0; k < roadNodes.length; k++) {
    let u = -1, best = Infinity
    for (let i = 0; i < dist.length; i++) if (!visited[i] && dist[i] < best) { best = dist[i]; u = i }
    if (u === -1) break
    visited[u] = true
    for (const [a, b, w] of roadEdges) {
      const ia = idx[a], ib = idx[b]
      if (ia === u && dist[ib] > dist[u] + w) { dist[ib] = dist[u] + w; prev[ib] = u }
      if (ib === u && dist[ia] > dist[u] + w) { dist[ia] = dist[u] + w; prev[ia] = u }
    }
  }
  const path = []
  for (let at = t; at !== -1; at = prev[at]) path.unshift(roadNodes[at])
  return { distanceKm: +dist[t].toFixed(1), path: path.map((n) => ({ name: n.name, lng: n.lng, lat: n.lat })) }
}

/** 服务区选址：在候选点中按评分(评分/价格/到景区距离)选最优 */
export function bestService(type, targetSpotId) {
  const target = scenicSpots.find((s) => s.id === targetSpotId) || scenicSpots[0]
  return servicePoi
    .filter((p) => p.type === type)
    .map((p) => {
      const d = haversine(p.lng, p.lat, target.lng, target.lat) / 1000
      return { ...p, distKm: +d.toFixed(1), score: +(p.rating * 20 - p.price / 30 - d * 2).toFixed(1) }
    })
    .sort((a, b) => b.score - a.score)
}
