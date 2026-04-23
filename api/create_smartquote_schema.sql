-- ============================================
-- SmartQuote Schema 创建脚本
-- 用于在共用 Supabase 项目中创建独立 schema
-- ============================================

-- 创建 smartquote schema
CREATE SCHEMA IF NOT EXISTS smartquote;

-- 授予权限给 authenticated 用户（登录用户）
-- 这些用户可以通过 Supabase Auth 登录后访问自己的数据
GRANT USAGE ON SCHEMA smartquote TO authenticated;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA smartquote TO authenticated;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA smartquote TO authenticated;

-- 设置默认权限（新创建的表自动有权限）
ALTER DEFAULT PRIVILEGES IN SCHEMA smartquote 
  GRANT ALL ON TABLES TO authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA smartquote 
  GRANT ALL ON SEQUENCES TO authenticated;

-- 授予 service_role 完整权限（后端服务使用）
-- service_role 有完整权限，可以绕过 Row Level Security (RLS)
GRANT ALL ON SCHEMA smartquote TO service_role;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA smartquote TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA smartquote 
  GRANT ALL ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA smartquote 
  GRANT ALL ON SEQUENCES TO service_role;

-- 验证 schema 创建成功
-- 执行后应该看到 smartquote schema
SELECT schema_name 
FROM information_schema.schemata 
WHERE schema_name = 'smartquote';

-- ============================================
-- 使用说明：
-- 1. 在 Supabase Dashboard → SQL Editor 中执行此脚本
-- 2. 确认输出显示 smartquote schema 已创建
-- 3. 后续所有表都会在此 schema 下创建
-- ============================================
