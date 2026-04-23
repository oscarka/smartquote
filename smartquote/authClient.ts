/**
 * 认证 API 客户端
 * 所有认证请求都通过后端 API，不直接请求 Supabase
 */

const getApiBase = () => {
  if (import.meta.env.VITE_API_BASE) {
    return import.meta.env.VITE_API_BASE;
  }
  if (import.meta.env.PROD) {
    return '/api';
  }
  return 'http://localhost:5001/api';
};

const API_BASE = getApiBase();

export interface AuthResponse {
  token?: string;
  refresh_token?: string;
  user?: {
    id: string;
    email: string;
  };
  error?: string;
  pending_approval?: boolean;
  message?: string;
}

export interface UserInfo {
  id: string;
  email: string;
  role?: string;
  isAdmin?: boolean;
}

/**
 * 用户注册
 */
export async function register(email: string, password: string): Promise<AuthResponse> {
  try {
    const response = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email, password }),
    });

    const data = await response.json();

    if (!response.ok) {
      return { error: data.error || '注册失败' };
    }

    // 处理待审核状态
    if (data.pending_approval) {
      return {
        pending_approval: true,
        message: data.message || '注册成功，等待管理员审核',
        user: data.user,
      };
    }

    return {
      token: data.token,
      refresh_token: data.refresh_token,
      user: data.user,
    };
  } catch (error) {
    return { error: error instanceof Error ? error.message : '注册请求失败' };
  }
}

/**
 * 用户登录
 */
export async function login(email: string, password: string): Promise<AuthResponse> {
  try {
    const response = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email, password }),
    });

    const data = await response.json();

    if (!response.ok) {
      return { error: data.error || '登录失败' };
    }

    return {
      token: data.token,
      refresh_token: data.refresh_token,
      user: data.user,
    };
  } catch (error) {
    return { error: error instanceof Error ? error.message : '登录请求失败' };
  }
}

/**
 * 用户登出
 */
export async function logout(token: string): Promise<{ success: boolean; error?: string }> {
  try {
    const response = await fetch(`${API_BASE}/auth/logout`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
    });

    if (!response.ok) {
      const data = await response.json();
      return { success: false, error: data.error || '登出失败' };
    }

    return { success: true };
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : '登出请求失败' };
  }
}

/**
 * 刷新 Token
 */
export async function refreshToken(refresh_token: string): Promise<AuthResponse> {
  try {
    const response = await fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ refresh_token }),
    });

    const data = await response.json();

    if (!response.ok) {
      return { error: data.error || 'Token刷新失败' };
    }

    return {
      token: data.token,
      refresh_token: data.refresh_token,
    };
  } catch (error) {
    return { error: error instanceof Error ? error.message : 'Token刷新请求失败' };
  }
}

/**
 * 获取当前用户信息
 */
export async function getCurrentUser(token: string): Promise<UserInfo | null> {
  try {
    const response = await fetch(`${API_BASE}/auth/me`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`,
      },
    });

    if (!response.ok) {
      return null;
    }

    const data = await response.json();
    return {
      id: data.id,
      email: data.email,
      role: data.role,
      isAdmin: data.isAdmin === true || data.role === 'admin',
    };
  } catch (error) {
    return null;
  }
}
