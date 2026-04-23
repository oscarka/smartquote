# SmartQuote Actuarial Platform (智能报价系统)

这是一个前后端分离的精算报价平台。前端使用 React (Vite) 构建，后端使用 Python (Flask) 驱动，数据库已全面迁移至 Supabase PostgreSQL 以实现云端数据同步。

---

## 📂 项目结构

- **`api/`** (后端引擎): 处理报价逻辑、身份验证以及 Supabase 数据库交互。
- **`smartquote/`** (前端门面): 响应式单页应用，包含管理员数据管理界面和报价测算工具。

---

## 🚀 快速开始 (本地开发)

### 1. 后端启动 (API)
```bash
cd api
# 创建并激活虚拟环境
python3 -m venv venv
source venv/bin/activate  # Windows: venv\Scripts\activate
# 安装依赖
pip install -r requirements.txt
# 启动服务 (默认端口 5001)
python app.py
```

### 2. 前端启动 (UI)
```bash
cd smartquote
# 安装依赖
npm install
# 启动开发服务器 (默认端口 5173)
npm run dev
```

---

## ☁️ 生产环境部署 (Google Cloud Run)

本项目已针对 Google Cloud Run 优化，支持容器化一键部署。

### 1. 部署后端 (smartquote-api)
在 `api` 目录下执行：
```bash
gcloud run deploy smartquote-api \
  --source . \
  --region asia-east1 \
  --set-env-vars "DATABASE_URL=你的Postgres连接串" \
  --set-env-vars "SUPABASE_URL=你的Supabase地址" \
  --set-env-vars "SUPABASE_SERVICE_ROLE_KEY=你的Key"
```

### 2. 部署前端 (smartquote-hl)
在 `smartquote` 目录下执行：
```bash
gcloud run deploy smartquote-hl \
  --source . \
  --region asia-east1 \
  --set-env-vars "API_UPSTREAM_URL=smartquote-api的线上地址"
```

---

## 🛠 核心功能与注意事项

1. **数据同步**: 系统已深度整合 Supabase。在管理员后台（数据源管理）进行的任何修改，都会通过 `save_master_data` 逻辑实时同步到 PostgreSQL 数据库中。
2. **Nginx 代理**: 前端镜像内置了 Nginx，会将所有 `/api` 请求转发至后端。部署时务必设置正确的 `API_UPSTREAM_URL`。
3. **安全鉴权**: 核心接口均受 `@require_auth` 保护，前端通过 `localStorage` 维护 JWT Token。

---

## 📦 依赖项清单
- **后端**: Flask, Flask-SQLAlchemy, psycopg2-binary, PyJWT, google-cloud-storage
- **前端**: React, Vite, TailwindCSS (基于项目配置), Lucide-React
