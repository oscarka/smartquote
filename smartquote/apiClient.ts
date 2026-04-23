/**
 * API Client for SmartQuote Backend
 * Connects to Flask API running on port 5001 (dev) or Cloud Run (prod)
 */

// 支持环境变量配置
// 优先级：VITE_API_BASE > 相对路径 /api > localhost
const getApiBase = () => {
  // 1. 构建时环境变量（Vite）
  if (import.meta.env.VITE_API_BASE) {
    return import.meta.env.VITE_API_BASE;
  }
  
  // 2. 生产环境：使用相对路径（如果前后端在同一域名，或通过nginx代理）
  if (import.meta.env.PROD) {
    return '/api';
  }
  
  // 3. 开发环境：使用localhost
  return 'http://localhost:5001/api';
};

const API_BASE = getApiBase();

export interface ApiResponse<T> {
    data: T | null;
    error: string | null;
    loading: boolean;
}

/**
 * Generic fetch wrapper with error handling
 * 自动添加 Authorization header（如果存在 token）
 */
async function fetchAPI<T>(endpoint: string, options?: RequestInit): Promise<T> {
    // 从 localStorage 获取 token
    const token = localStorage.getItem('smartquote_token');
    
    const headers: HeadersInit = {
        'Content-Type': 'application/json',
        ...options?.headers,
    };
    
    // 如果存在 token，添加 Authorization header
    if (token) {
        headers['Authorization'] = `Bearer ${token}`;
    }
    
    const response = await fetch(`${API_BASE}${endpoint}`, {
        ...options,
        headers,
    });

    // 如果返回 401，尝试刷新 token
    if (response.status === 401 && token) {
        const refreshToken = localStorage.getItem('smartquote_refresh_token');
        if (refreshToken) {
            try {
                // 动态导入避免循环依赖
                const { refreshToken: refresh } = await import('./authClient');
                const result = await refresh(refreshToken);
                
                if (result.token) {
                    localStorage.setItem('smartquote_token', result.token);
                    if (result.refresh_token) {
                        localStorage.setItem('smartquote_refresh_token', result.refresh_token);
                    }
                    
                    // 重试原始请求
                    headers['Authorization'] = `Bearer ${result.token}`;
                    const retryResponse = await fetch(`${API_BASE}${endpoint}`, {
                        ...options,
                        headers,
                    });
                    
                    if (!retryResponse.ok) {
                        throw new Error(`API Error: ${retryResponse.statusText}`);
                    }
                    return retryResponse.json();
                }
            } catch (error) {
                // 刷新失败，清除认证信息
                localStorage.removeItem('smartquote_token');
                localStorage.removeItem('smartquote_refresh_token');
                localStorage.removeItem('smartquote_user');
                // 重定向到登录页（由前端组件处理）
                window.location.href = '/';
            }
        }
    }

    if (!response.ok) {
        throw new Error(`API Error: ${response.statusText}`);
    }

    return response.json();
}

/**
 * Service Elements API
 */
export const serviceElementsAPI = {
    getAll: (params?: { category?: string; status?: string }) => {
        const queryString = params
            ? '?' + new URLSearchParams(params as any).toString()
            : '';
        return fetchAPI<any[]>(`/service-elements${queryString}`);
    },

    getById: (id: number) => fetchAPI<any>(`/service-elements/${id}`),

    create: (data: any) => fetchAPI<any>('/service-elements', {
        method: 'POST',
        body: JSON.stringify(data),
    }),

    update: (id: number, data: any) => fetchAPI<any>(`/service-elements/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
    }),

    delete: (id: number) => fetchAPI<void>(`/service-elements/${id}`, {
        method: 'DELETE',
    }),
};

/**
 * Standard Products API
 */
export const standardProductsAPI = {
    getAll: (params?: { category?: string; status?: string }) => {
        const queryString = params
            ? '?' + new URLSearchParams(params as any).toString()
            : '';
        return fetchAPI<any[]>(`/standard-products${queryString}`);
    },

    getById: (id: number) => fetchAPI<any>(`/standard-products/${id}`),

    create: (data: any) => fetchAPI<any>('/standard-products', {
        method: 'POST',
        body: JSON.stringify(data),
    }),

    update: (id: number, data: any) => fetchAPI<any>(`/standard-products/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
    }),

    delete: (id: number) => fetchAPI<void>(`/standard-products/${id}`, {
        method: 'DELETE',
    }),
};

/**
 * Coefficients API
 */
export const coefficientsAPI = {
    getAll: () => fetchAPI<Record<string, any[]>>('/coefficients'),

    getByType: (type: string) => fetchAPI<any[]>(`/coefficients/${type}`),

    create: (data: any) => fetchAPI<any>('/coefficients', {
        method: 'POST',
        body: JSON.stringify(data),
    }),

    update: (id: number, data: any) => fetchAPI<any>(`/coefficients/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
    }),

    delete: (id: number) => fetchAPI<void>(`/coefficients/${id}`, {
        method: 'DELETE',
    }),
};

/**
 * Change Log API
 */
export const changeLogAPI = {
    getAll: (params?: { table?: string; limit?: number }) => {
        const queryString = params
            ? '?' + new URLSearchParams(params as any).toString()
            : '';
        return fetchAPI<any[]>(`/changelog${queryString}`);
    },
};
/**
 * Custom Master Data API (Local File Sync)
 */
export const masterDataAPI = {
    load: () => fetchAPI<any>('/custom-master-data'),
    save: (data: any) => fetchAPI<any>('/custom-master-data', {
        method: 'POST',
        body: JSON.stringify(data),
    }),
};
