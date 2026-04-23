import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import * as authClient from '../authClient';

interface User {
  id: string;
  email: string;
  role?: string;
  isAdmin?: boolean;
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<{ success: boolean; error?: string }>;
  register: (email: string, password: string) => Promise<{ success: boolean; error?: string; pending_approval?: boolean; message?: string }>;
  logout: () => Promise<void>;
  isAuthenticated: boolean;
  isAdmin: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const TOKEN_KEY = 'smartquote_token';
const REFRESH_TOKEN_KEY = 'smartquote_refresh_token';
const USER_KEY = 'smartquote_user';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  // 从 localStorage 恢复用户状态
  useEffect(() => {
    const initAuth = async () => {
      try {
        const token = localStorage.getItem(TOKEN_KEY);
        const userStr = localStorage.getItem(USER_KEY);

        if (token) {
          // 总是从服务器获取最新用户信息（包括角色），而不是使用缓存的
          const userInfo = await authClient.getCurrentUser(token);
          if (userInfo) {
            setUser(userInfo);
            // 更新 localStorage 中的用户信息
            localStorage.setItem(USER_KEY, JSON.stringify(userInfo));
          } else {
            // Token 无效，尝试刷新
            const refreshToken = localStorage.getItem(REFRESH_TOKEN_KEY);
            if (refreshToken) {
              const result = await authClient.refreshToken(refreshToken);
              if (result.token) {
                localStorage.setItem(TOKEN_KEY, result.token);
                if (result.refresh_token) {
                  localStorage.setItem(REFRESH_TOKEN_KEY, result.refresh_token);
                }
                const userInfo = await authClient.getCurrentUser(result.token);
                if (userInfo) {
                  setUser(userInfo);
                  localStorage.setItem(USER_KEY, JSON.stringify(userInfo));
                }
              } else {
                // 刷新失败，清除所有认证信息
                clearAuth();
              }
            } else {
              clearAuth();
            }
          }
        }
      } catch (error) {
        console.error('Auth initialization error:', error);
        clearAuth();
      } finally {
        setLoading(false);
      }
    };

    initAuth();
  }, []);

  const clearAuth = () => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(REFRESH_TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    setUser(null);
  };

  const login = async (email: string, password: string) => {
    try {
      const result = await authClient.login(email, password);
      if (result.token && result.user) {
        localStorage.setItem(TOKEN_KEY, result.token);
        if (result.refresh_token) {
          localStorage.setItem(REFRESH_TOKEN_KEY, result.refresh_token);
        }
        localStorage.setItem(USER_KEY, JSON.stringify(result.user));
        setUser(result.user);
        return { success: true };
      } else {
        return { success: false, error: result.error || '登录失败' };
      }
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : '登录失败' };
    }
  };

  const register = async (email: string, password: string) => {
    try {
      const result = await authClient.register(email, password);
      // 注册成功但需要审核，不设置 token 和 user
      if (result.pending_approval) {
        return { 
          success: true, 
          pending_approval: true,
          message: result.message || '注册成功，等待管理员审核'
        };
      }
      // 如果审核通过（理论上不应该发生），正常登录
      if (result.token && result.user) {
        localStorage.setItem(TOKEN_KEY, result.token);
        if (result.refresh_token) {
          localStorage.setItem(REFRESH_TOKEN_KEY, result.refresh_token);
        }
        localStorage.setItem(USER_KEY, JSON.stringify(result.user));
        setUser(result.user);
        return { success: true };
      } else {
        return { success: false, error: result.error || '注册失败' };
      }
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : '注册失败' };
    }
  };

  const logout = async () => {
    try {
      const token = localStorage.getItem(TOKEN_KEY);
      if (token) {
        await authClient.logout(token);
      }
    } catch (error) {
      console.error('Logout error:', error);
    } finally {
      clearAuth();
    }
  };

  const value: AuthContextType = {
    user,
    loading,
    login,
    register,
    logout,
    isAuthenticated: !!user,
    isAdmin: user?.isAdmin === true || user?.role === 'admin',
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
