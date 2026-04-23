#!/bin/sh
# Cloud Run启动脚本 - 动态设置nginx端口

# 获取PORT环境变量（Cloud Run会自动设置，默认为8080）
PORT=${PORT:-8080}

# 后端API URL（用于nginx代理）
API_UPSTREAM_URL=${API_UPSTREAM_URL:-smartquote-api-yo5337ccva-de.a.run.app}

# 生成nginx配置
cat > /etc/nginx/conf.d/default.conf <<EOF
server {
    listen ${PORT} default_server;
    listen [::]:${PORT} default_server;
    server_name _;
    root /usr/share/nginx/html;
    index index.html;
    
    resolver 8.8.8.8;
    
    location / {
        try_files \$uri \$uri/ /index.html;
    }
    
    location /api {
        proxy_pass https://${API_UPSTREAM_URL}/api;
        proxy_set_header Host ${API_UPSTREAM_URL};
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_ssl_server_name on;
        proxy_connect_timeout 30s;
        proxy_read_timeout 30s;
    }
}
EOF

# 如果设置了API_BASE_URL，更新index.html中的配置（如果需要）
# 注意：smartquote使用apiClient.ts，需要在构建时设置VITE_API_BASE

# 启动nginx
exec nginx -g "daemon off;"
