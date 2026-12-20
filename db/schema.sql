-- ============================================================
-- 数字敦煌 · PostgreSQL + PostGIS 空间数据库
-- 用法：psql -U postgres -d dunhuang -f db/schema.sql
-- 说明：项目默认零依赖运行；此脚本为生产级数据库建模，
--       覆盖「用户登录 / 行为统计 / 空间分析」三大真实业务。
-- ============================================================

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pgcrypto;   -- gen_random_uuid / 密码哈希

-- ------------------------------------------------------------
-- 1. 游客账户表（登录系统）
--    登录方式 login_method: 'sms'(短信验证码) / 'password'
--    密码以 pgcrypto 的 crypt() 加盐存储，绝不明文
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS visitors (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phone         VARCHAR(20) UNIQUE,
  nickname      VARCHAR(50) NOT NULL,
  password_hash TEXT,
  login_method  VARCHAR(10) NOT NULL DEFAULT 'sms' CHECK (login_method IN ('sms','password')),
  avatar_seed   INT DEFAULT 0,
  created_at    TIMESTAMPTZ DEFAULT now(),
  last_login_at TIMESTAMPTZ
);

-- 短信验证码表（演示环境验证码直接回显，生产应接入短信网关）
CREATE TABLE IF NOT EXISTS sms_codes (
  phone      VARCHAR(20) PRIMARY KEY,
  code       VARCHAR(6) NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- ------------------------------------------------------------
-- 2. 用户行为日志表（前后端联动：前端上报 → 后端入库 → 统计返回）
--    action: login / view_chapter / click_poi / hotspot / pointcloud / analyze
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS visitor_actions (
  id         BIGSERIAL PRIMARY KEY,
  visitor_id UUID REFERENCES visitors(id) ON DELETE SET NULL,
  session_id VARCHAR(64),
  action     VARCHAR(30) NOT NULL,
  target     VARCHAR(120),
  detail     JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_actions_action ON visitor_actions(action);
CREATE INDEX IF NOT EXISTS idx_actions_time   ON visitor_actions(created_at DESC);

-- ------------------------------------------------------------
-- 3. 空间数据表（PostGIS）
-- ------------------------------------------------------------
-- 3.1 遗产点位（点要素）
CREATE TABLE IF NOT EXISTS heritage_sites (
  id       VARCHAR(40) PRIMARY KEY,
  name     VARCHAR(100) NOT NULL,
  category VARCHAR(20) NOT NULL,
  rating   NUMERIC(2,1),
  geom     GEOMETRY(POINT, 4326) NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sites_geom ON heritage_sites USING GIST (geom);

-- 3.2 保护区范围（面要素，用于叠加分析）
CREATE TABLE IF NOT EXISTS protected_zones (
  id     SERIAL PRIMARY KEY,
  name   VARCHAR(100) NOT NULL,
  level  VARCHAR(30),
  geom   GEOMETRY(POLYGON, 4326) NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_zones_geom ON protected_zones USING GIST (geom);

-- 3.3 丝路古道（线要素，用于拓扑关系）
CREATE TABLE IF NOT EXISTS silk_routes (
  id     SERIAL PRIMARY KEY,
  name   VARCHAR(100),
  geom   GEOMETRY(LINESTRING, 4326) NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_routes_geom ON silk_routes USING GIST (geom);

-- ------------------------------------------------------------
-- 4. 空间分析函数
-- ------------------------------------------------------------
-- 4.1 缓冲区分析：以某遗产点为中心生成 radius 米缓冲区
CREATE OR REPLACE FUNCTION site_buffer(p_id VARCHAR, p_radius NUMERIC)
RETURNS GEOMETRY AS $$
  SELECT ST_Buffer(geom::geography, p_radius)::geometry
  FROM heritage_sites WHERE id = p_id;
$$ LANGUAGE SQL;

-- 4.2 邻域查询：radius 米内的遗产点及其实距（ST_DWithin）
CREATE OR REPLACE FUNCTION sites_within(p_lng NUMERIC, p_lat NUMERIC, p_radius NUMERIC)
RETURNS TABLE (id VARCHAR, name VARCHAR, distance_m NUMERIC) AS $$
  SELECT s.id, s.name,
         ST_Distance(s.geom::geography, ST_SetSRID(ST_MakePoint(p_lng,p_lat),4326)::geography) AS distance_m
  FROM heritage_sites s
  WHERE ST_DWithin(s.geom::geography,
                   ST_SetSRID(ST_MakePoint(p_lng,p_lat),4326)::geography, p_radius)
  ORDER BY distance_m;
$$ LANGUAGE SQL;

-- 4.3 叠加分析：缓冲区与保护区相交，返回相交面积占比（ST_Intersection）
CREATE OR REPLACE FUNCTION buffer_zone_overlay(p_id VARCHAR, p_radius NUMERIC)
RETURNS TABLE (zone_name VARCHAR, overlap_km2 NUMERIC, coverage_pct NUMERIC) AS $$
  SELECT z.name,
         ST_Area(ST_Intersection(site_buffer(p_id,p_radius), z.geom)::geography)/1e6 AS overlap_km2,
         ROUND(100 * ST_Area(ST_Intersection(site_buffer(p_id,p_radius), z.geom)::geography)
               / NULLIF(ST_Area(z.geom::geography),0), 1) AS coverage_pct
  FROM protected_zones z
  WHERE ST_Intersects(site_buffer(p_id,p_radius), z.geom);
$$ LANGUAGE SQL;

-- 4.4 拓扑关系：遗产点与保护区/古道的空间关系（DE-9IM 语义）
CREATE OR REPLACE FUNCTION site_topology(p_id VARCHAR)
RETURNS TABLE (feature_name VARCHAR, feature_type VARCHAR, relation VARCHAR) AS $$
  SELECT z.name, '保护区',
         CASE WHEN ST_Within(s.geom, z.geom) THEN '包含于 within'
              WHEN ST_Intersects(s.geom, z.geom) THEN '相交 intersects'
              ELSE '相离 disjoint' END
  FROM heritage_sites s CROSS JOIN protected_zones z WHERE s.id = p_id
  UNION ALL
  SELECT r.name, '古道',
         CASE WHEN ST_Intersects(s.geom, r.geom) THEN '相交 intersects'
              WHEN ST_DWithin(s.geom::geography, r.geom::geography, 2000) THEN '邻近 within 2km'
              ELSE '相离 disjoint' END
  FROM heritage_sites s CROSS JOIN silk_routes r WHERE s.id = p_id;
$$ LANGUAGE SQL;

-- 4.5 游客行为统计（前端渲染用的聚合结果）
CREATE OR REPLACE FUNCTION action_summary()
RETURNS TABLE (action VARCHAR, cnt BIGINT, users BIGINT) AS $$
  SELECT a.action, COUNT(*) AS cnt, COUNT(DISTINCT a.visitor_id) AS users
  FROM visitor_actions a GROUP BY a.action ORDER BY cnt DESC;
$$ LANGUAGE SQL;

CREATE OR REPLACE FUNCTION popular_targets()
RETURNS TABLE (target VARCHAR, cnt BIGINT) AS $$
  SELECT a.target, COUNT(*) AS cnt
  FROM visitor_actions a
  WHERE a.target IS NOT NULL AND a.target <> ''
  GROUP BY a.target ORDER BY cnt DESC LIMIT 8;
$$ LANGUAGE SQL;

-- ------------------------------------------------------------
-- 5. 示例空间数据（莫高窟周边，GCJ-02 近似坐标）
-- ------------------------------------------------------------
INSERT INTO heritage_sites (id, name, category, rating, geom) VALUES
  ('mogao',   '莫高窟',       '石窟', 4.9, ST_SetSRID(ST_MakePoint(94.8042,40.0379),4326)),
  'crescent', '鸣沙山月牙泉', '自然', 4.8, ST_SetSRID(ST_MakePoint(94.6682,40.0836),4326));
INSERT INTO heritage_sites (id, name, category, rating, geom) VALUES
  ('yangguan','阳关遗址',     '古迹', 4.5, ST_SetSRID(ST_MakePoint(94.1029,39.9958),4326)),
  ('yumen',   '玉门关遗址',   '古迹', 4.6, ST_SetSRID(ST_MakePoint(93.8635,40.3587),4326)),
  ('museum',  '敦煌博物馆',   '人文', 4.6, ST_SetSRID(ST_MakePoint(94.6602,40.1415),4326)),
  ('xiqianfo','西千佛洞',     '石窟', 4.4, ST_SetSRID(ST_MakePoint(94.3712,40.0238),4326)),
  ('sanwei',  '三危山',       '自然', 4.3, ST_SetSRID(ST_MakePoint(94.7234,40.0489),4326))
ON CONFLICT (id) DO NOTHING;

INSERT INTO protected_zones (name, level, geom) VALUES
  ('莫高窟核心保护区','世界文化遗产核心区',
   ST_SetSRID(ST_GeomFromText('POLYGON((94.78 40.02,94.83 40.02,94.83 40.06,94.78 40.06,94.78 40.02))'),4326)),
  ('鸣沙山月牙泉景区','国家级风景名胜区',
   ST_SetSRID(ST_GeomFromText('POLYGON((94.63 40.06,94.71 40.06,94.71 40.11,94.63 40.11,94.63 40.06))'),4326))
ON CONFLICT DO NOTHING;

INSERT INTO silk_routes (name, geom) VALUES
  ('丝路北道·玉门关',
   ST_SetSRID(ST_GeomFromText('LINESTRING(94.80 40.04,94.66 40.14,93.91 40.35,93.86 40.36)'),4326)),
  ('丝路南道·阳关',
   ST_SetSRID(ST_GeomFromText('LINESTRING(94.80 40.04,94.37 40.02,94.10 40.00)'),4326))
ON CONFLICT DO NOTHING;

-- ------------------------------------------------------------
-- 6. 验证查询
-- ------------------------------------------------------------
-- SELECT * FROM sites_within(94.8042, 40.0379, 10000);
-- SELECT * FROM site_buffer('mogao', 3000);
-- SELECT * FROM buffer_zone_overlay('mogao', 3000);
-- SELECT * FROM site_topology('mogao');
-- SELECT * FROM action_summary();
