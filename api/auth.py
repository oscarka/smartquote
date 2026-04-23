"""
Supabase 认证模块
提供 JWT Token 验证和 Supabase Auth API 代理功能
"""
import os
import requests
from functools import wraps
from flask import request, jsonify
from datetime import datetime
from typing import Optional, Union

# Supabase 配置
SUPABASE_URL = os.getenv('SUPABASE_URL', '')
SUPABASE_SERVICE_ROLE_KEY = os.getenv('SUPABASE_SERVICE_ROLE_KEY', '')
# 可选：如果提供了 anon key，也可以使用（但 service_role 更安全）
SUPABASE_ANON_KEY = os.getenv('SUPABASE_ANON_KEY', '')

def verify_token(token: str) -> Optional[dict]:
    """
    通过 Supabase API 验证 JWT Token（不需要 JWT_SECRET）
    
    Args:
        token: JWT Token 字符串
        
    Returns:
        如果验证成功，返回用户信息 (dict)
        如果验证失败，返回 None
    """
    if not token:
        return None
    
    if not SUPABASE_URL or not SUPABASE_SERVICE_ROLE_KEY:
        return None
    
    try:
        # 通过 Supabase API 验证 token
        # 使用 /auth/v1/user 端点来验证 token 并获取用户信息
        url = f"{SUPABASE_URL}/auth/v1/user"
        headers = {
            'apikey': SUPABASE_SERVICE_ROLE_KEY,
            'Authorization': f'Bearer {token}',
            'Content-Type': 'application/json'
        }
        
        response = requests.get(url, headers=headers, timeout=10)
        
        if response.status_code == 200:
            user = response.json()
            # 返回用户信息，包含必要的字段
            return {
                'sub': user.get('id'),
                'email': user.get('email'),
                'app_metadata': user.get('app_metadata', {}),
                'user_metadata': user.get('user_metadata', {})
            }
        else:
            return None
    except Exception as e:
        print(f"Token verification error: {e}")
        return None

def get_current_user(request) -> Optional[dict]:
    """
    从请求头中提取并验证用户信息
    
    Args:
        request: Flask request 对象
        
    Returns:
        如果验证成功，返回用户信息 (dict)
        如果验证失败，返回 None
    """
    auth_header = request.headers.get('Authorization')
    if not auth_header:
        return None
    
    # 提取 Bearer token
    try:
        token = auth_header.split('Bearer ')[1]
    except IndexError:
        return None
    
    payload = verify_token(token)
    return payload

def is_admin(user: Optional[dict]) -> bool:
    """
    检查用户是否是管理员
    
    Args:
        user: 用户信息字典（从 get_current_user 获取）
        
    Returns:
        如果是管理员返回 True，否则返回 False
    """
    if not user:
        return False
    
    app_metadata = user.get('app_metadata', {})
    role = app_metadata.get('role')
    return role == 'admin'

def require_auth(f):
    """
    认证装饰器：保护需要登录的 API 端点
    
    使用方法:
        @app.route('/api/protected')
        @require_auth
        def protected_route():
            user = get_current_user(request)
            return jsonify({'user_id': user['sub']})
    """
    @wraps(f)
    def decorated_function(*args, **kwargs):
        user = get_current_user(request)
        if not user:
            return jsonify({'error': 'Unauthorized', 'message': 'Token无效或已过期'}), 401
        return f(*args, **kwargs)
    return decorated_function

# ==================== Supabase Auth API 代理函数 ====================

def register_user(email: str, password: str) -> dict:
    """
    使用 Supabase Admin API 创建用户（不发送确认邮件，避免限流）。
    新用户 app_metadata.approved=False，必须经管理员审核后才能登录。
    
    Args:
        email: 用户邮箱
        password: 用户密码
        
    Returns:
        {
            'success': bool,
            'user': Optional[dict],
            'error': Optional[str],
            'pending_approval': bool  # 是否待审核
        }
    """
    if not SUPABASE_URL or not SUPABASE_SERVICE_ROLE_KEY:
        return {
            'success': False,
            'error': 'Supabase配置未完成'
        }
    
    try:
        # 使用 Admin API 创建用户：不触发确认邮件，且直接写入审核状态
        url = f"{SUPABASE_URL}/auth/v1/admin/users"
        headers = {
            'apikey': SUPABASE_SERVICE_ROLE_KEY,
            'Authorization': f'Bearer {SUPABASE_SERVICE_ROLE_KEY}',
            'Content-Type': 'application/json'
        }
        data = {
            'email': email,
            'password': password,
            'email_confirm': True,  # 不发邮件；能否登录仍由本项目的 app_metadata.approved 控制
            'app_metadata': {
                'status': 'pending_approval',
                'approved': False,
                'approved_at': None,
                'approved_by': None
            }
        }
        
        response = requests.post(url, json=data, headers=headers, timeout=10)
        
        if response.status_code != 200:
            try:
                error_data = response.json()
                print(f"Supabase Admin 创建用户失败: {error_data}")
                error_msg = error_data.get('msg') or error_data.get('message') or error_data.get('error_description') or '注册失败'
                error_code = error_data.get('error_code', '')
                if error_code:
                    error_msg = f'{error_msg} (错误代码: {error_code})'
                return {
                    'success': False,
                    'error': error_msg
                }
            except Exception as e:
                print(f"Supabase Admin 创建用户失败: HTTP {response.status_code}, {response.text}, 异常: {e}")
                return {
                    'success': False,
                    'error': f'注册失败 (HTTP {response.status_code})'
                }
        
        result = response.json()
        # Admin API 返回用户对象，可能在 result 或 result.user
        user = result if isinstance(result, dict) and result.get('id') else result.get('user', {})
        if not user and isinstance(result, dict):
            user = result
        return {
            'success': True,
            'pending_approval': True,
            'user': user,
            'message': '注册成功，等待管理员审核'
        }
    except Exception as e:
        return {
            'success': False,
            'error': f'注册请求失败: {str(e)}'
        }

def login_user(email: str, password: str) -> dict:
    """
    代理用户登录请求到 Supabase
    检查用户是否已通过审核
    
    Args:
        email: 用户邮箱
        password: 用户密码
        
    Returns:
        {
            'success': bool,
            'token': Optional[str],
            'refresh_token': Optional[str],
            'user': Optional[dict],
            'error': Optional[str],
            'pending_approval': bool  # 是否待审核
        }
    """
    if not SUPABASE_URL or not SUPABASE_SERVICE_ROLE_KEY:
        return {
            'success': False,
            'error': 'Supabase配置未完成'
        }
    
    try:
        url = f"{SUPABASE_URL}/auth/v1/token?grant_type=password"
        headers = {
            'apikey': SUPABASE_SERVICE_ROLE_KEY,
            'Content-Type': 'application/json'
        }
        data = {
            'email': email,
            'password': password
        }
        
        response = requests.post(url, json=data, headers=headers, timeout=10)
        
        if response.status_code == 200:
            result = response.json()
            user = result.get('user', {})
            
            # 检查用户审核状态
            app_metadata = user.get('app_metadata', {})
            approved = app_metadata.get('approved', False)
            status = app_metadata.get('status', 'pending_approval')
            
            # 如果用户未通过审核，不允许登录
            if not approved or status == 'pending_approval':
                return {
                    'success': False,
                    'error': '您的账号正在等待管理员审核，请稍后再试',
                    'pending_approval': True
                }
            
            # 提取用户角色信息
            app_metadata = user.get('app_metadata', {})
            role = app_metadata.get('role', 'user')
            
            return {
                'success': True,
                'token': result.get('access_token'),
                'refresh_token': result.get('refresh_token'),
                'user': {
                    **user,
                    'role': role,
                    'isAdmin': role == 'admin'
                }
            }
        else:
            error_data = response.json()
            error_code = error_data.get('error_code', '')
            error_msg = error_data.get('msg', error_data.get('error_description', '登录失败'))
            
            # 如果邮箱未确认，可能是待审核用户
            if error_code == 'email_not_confirmed':
                # 尝试获取用户信息检查审核状态
                try:
                    # 通过 admin API 获取用户信息
                    user_id = None
                    # 先尝试通过邮箱查找用户（需要列出所有用户）
                    admin_url = f"{SUPABASE_URL}/auth/v1/admin/users"
                    admin_headers = {
                        'apikey': SUPABASE_SERVICE_ROLE_KEY,
                        'Authorization': f'Bearer {SUPABASE_SERVICE_ROLE_KEY}',
                        'Content-Type': 'application/json'
                    }
                    admin_response = requests.get(admin_url, headers=admin_headers, timeout=10)
                    if admin_response.status_code == 200:
                        users = admin_response.json().get('users', [])
                        for u in users:
                            if u.get('email') == email:
                                user_id = u.get('id')
                                app_metadata = u.get('app_metadata', {})
                                approved = app_metadata.get('approved', False)
                                if not approved:
                                    return {
                                        'success': False,
                                        'error': '您的账号正在等待管理员审核，请稍后再试',
                                        'pending_approval': True
                                    }
                                break
                except:
                    pass
            
            return {
                'success': False,
                'error': error_msg
            }
    except Exception as e:
        return {
            'success': False,
            'error': f'登录请求失败: {str(e)}'
        }

def logout_user(token: str) -> dict:
    """
    代理用户登出请求到 Supabase
    
    Args:
        token: JWT Token
        
    Returns:
        {
            'success': bool,
            'error': Optional[str]
        }
    """
    if not SUPABASE_URL or not SUPABASE_SERVICE_ROLE_KEY:
        return {
            'success': False,
            'error': 'Supabase配置未完成'
        }
    
    try:
        url = f"{SUPABASE_URL}/auth/v1/logout"
        headers = {
            'apikey': SUPABASE_SERVICE_ROLE_KEY,
            'Authorization': f'Bearer {token}',
            'Content-Type': 'application/json'
        }
        
        response = requests.post(url, headers=headers, timeout=10)
        
        if response.status_code == 204 or response.status_code == 200:
            return {'success': True}
        else:
            return {
                'success': False,
                'error': '登出失败'
            }
    except Exception as e:
        return {
            'success': False,
            'error': f'登出请求失败: {str(e)}'
        }

def get_user_by_id(user_id: str) -> Optional[dict]:
    """
    通过用户 ID 获取用户信息（包括审核状态）
    
    Args:
        user_id: 用户 ID
        
    Returns:
        用户信息字典，如果不存在返回 None
    """
    if not SUPABASE_URL or not SUPABASE_SERVICE_ROLE_KEY:
        return None
    
    try:
        url = f"{SUPABASE_URL}/auth/v1/admin/users/{user_id}"
        headers = {
            'apikey': SUPABASE_SERVICE_ROLE_KEY,
            'Authorization': f'Bearer {SUPABASE_SERVICE_ROLE_KEY}',
            'Content-Type': 'application/json'
        }
        
        response = requests.get(url, headers=headers, timeout=10)
        
        if response.status_code == 200:
            return response.json()
        else:
            return None
    except Exception as e:
        print(f"Get user error: {e}")
        return None

def list_pending_users() -> list:
    """
    获取所有待审核用户列表
    
    Returns:
        待审核用户列表
    """
    if not SUPABASE_URL or not SUPABASE_SERVICE_ROLE_KEY:
        return []
    
    try:
        url = f"{SUPABASE_URL}/auth/v1/admin/users"
        headers = {
            'apikey': SUPABASE_SERVICE_ROLE_KEY,
            'Authorization': f'Bearer {SUPABASE_SERVICE_ROLE_KEY}',
            'Content-Type': 'application/json'
        }
        
        response = requests.get(url, headers=headers, timeout=10)
        
        if response.status_code == 200:
            users = response.json().get('users', [])
            # 过滤出待审核的用户
            pending_users = []
            for user in users:
                app_metadata = user.get('app_metadata', {})
                if not app_metadata.get('approved', False):
                    pending_users.append({
                        'id': user.get('id'),
                        'email': user.get('email'),
                        'created_at': user.get('created_at'),
                        'status': app_metadata.get('status', 'pending_approval'),
                        'approved': app_metadata.get('approved', False)
                    })
            return pending_users
        else:
            return []
    except Exception as e:
        print(f"List pending users error: {e}")
        return []

def approve_user(user_id: str, approved_by: str) -> dict:
    """
    审核通过用户
    
    Args:
        user_id: 用户 ID
        approved_by: 审核人邮箱
        
    Returns:
        {
            'success': bool,
            'error': Optional[str]
        }
    """
    if not SUPABASE_URL or not SUPABASE_SERVICE_ROLE_KEY:
        return {
            'success': False,
            'error': 'Supabase配置未完成'
        }
    
    try:
        url = f"{SUPABASE_URL}/auth/v1/admin/users/{user_id}"
        headers = {
            'apikey': SUPABASE_SERVICE_ROLE_KEY,
            'Authorization': f'Bearer {SUPABASE_SERVICE_ROLE_KEY}',
            'Content-Type': 'application/json'
        }
        data = {
            'app_metadata': {
                'status': 'approved',
                'approved': True,
                'approved_at': datetime.utcnow().isoformat(),
                'approved_by': approved_by
            },
            'email_confirm': True  # 确认邮箱，允许用户登录
        }
        
        response = requests.put(url, json=data, headers=headers, timeout=10)
        
        if response.status_code == 200:
            return {'success': True}
        else:
            return {
                'success': False,
                'error': '审核失败'
            }
    except Exception as e:
        return {
            'success': False,
            'error': f'审核请求失败: {str(e)}'
        }

def reject_user(user_id: str, rejected_by: str) -> dict:
    """
    拒绝用户（删除账号）
    
    Args:
        user_id: 用户 ID
        rejected_by: 拒绝人邮箱
        
    Returns:
        {
            'success': bool,
            'error': Optional[str]
        }
    """
    if not SUPABASE_URL or not SUPABASE_SERVICE_ROLE_KEY:
        return {
            'success': False,
            'error': 'Supabase配置未完成'
        }
    
    try:
        url = f"{SUPABASE_URL}/auth/v1/admin/users/{user_id}"
        headers = {
            'apikey': SUPABASE_SERVICE_ROLE_KEY,
            'Authorization': f'Bearer {SUPABASE_SERVICE_ROLE_KEY}',
            'Content-Type': 'application/json'
        }
        
        response = requests.delete(url, headers=headers, timeout=10)
        
        if response.status_code == 200 or response.status_code == 204:
            return {'success': True}
        else:
            return {
                'success': False,
                'error': '拒绝失败'
            }
    except Exception as e:
        return {
            'success': False,
            'error': f'拒绝请求失败: {str(e)}'
        }

def refresh_token(refresh_token: str) -> dict:
    """
    代理 Token 刷新请求到 Supabase
    
    Args:
        refresh_token: Refresh Token
        
    Returns:
        {
            'success': bool,
            'token': Optional[str],
            'refresh_token': Optional[str],
            'error': Optional[str]
        }
    """
    if not SUPABASE_URL or not SUPABASE_SERVICE_ROLE_KEY:
        return {
            'success': False,
            'error': 'Supabase配置未完成'
        }
    
    try:
        url = f"{SUPABASE_URL}/auth/v1/token?grant_type=refresh_token"
        headers = {
            'apikey': SUPABASE_SERVICE_ROLE_KEY,
            'Content-Type': 'application/json'
        }
        data = {
            'refresh_token': refresh_token
        }
        
        response = requests.post(url, json=data, headers=headers, timeout=10)
        
        if response.status_code == 200:
            result = response.json()
            return {
                'success': True,
                'token': result.get('access_token'),
                'refresh_token': result.get('refresh_token')
            }
        else:
            return {
                'success': False,
                'error': 'Token刷新失败'
            }
    except Exception as e:
        return {
            'success': False,
            'error': f'Token刷新请求失败: {str(e)}'
        }
