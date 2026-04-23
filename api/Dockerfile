# 使用Python官方镜像
FROM python:3.9-slim

# 设置工作目录
WORKDIR /app

# 安装系统依赖
RUN apt-get update && apt-get install -y \
    gcc \
    && rm -rf /var/lib/apt/lists/*

# 复制requirements文件并安装Python依赖
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# 复制应用代码
COPY . .

# 复制前端构建文件（如果存在）
# 如果前端单独部署，可以注释掉这部分
# 注意：如果从 api/ 目录构建，需要确保前端已构建
# COPY ../app/dist ./static

# 暴露端口（Cloud Run会通过PORT环境变量设置）
ENV PORT=8080
ENV CLOUD_RUN=1
EXPOSE 8080

# 运行应用
CMD exec gunicorn --bind :$PORT --workers 1 --threads 8 --timeout 0 app:app
