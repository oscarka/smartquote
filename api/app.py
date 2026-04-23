import sys
from flask import Flask, request, jsonify, send_from_directory
from flask_cors import CORS
from flask_sqlalchemy import SQLAlchemy
from datetime import datetime
import json
import os
from dotenv import load_dotenv

# 加载环境变量
load_dotenv()

# 导入认证模块（延迟导入，因为需要先加载环境变量）
from auth import require_auth, get_current_user, is_admin

# Determine path to static asset folder
# Priority: app/dist > smartquote/dist > static (in Docker)
if getattr(sys, 'frozen', False):
    static_folder = os.path.join(sys._MEIPASS, 'smartquote', 'dist')
else:
    # Try app/dist first, then smartquote/dist, then static
    app_dist = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', 'app', 'dist'))
    smartquote_dist = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', 'smartquote', 'dist'))
    docker_static = os.path.abspath(os.path.join(os.path.dirname(__file__), 'static'))
    
    if os.path.exists(app_dist):
        static_folder = app_dist
    elif os.path.exists(smartquote_dist):
        static_folder = smartquote_dist
    elif os.path.exists(docker_static):
        static_folder = docker_static
    else:
        static_folder = None

app = Flask(__name__, static_folder=static_folder, static_url_path='')
# CORS配置：生产环境允许所有来源，或通过环境变量配置
# 注意：生产环境应该限制允许的来源域名
CORS(app, resources={
    r"/api/*": {
        "origins": "*",  # 生产环境应该改为具体的前端域名
        "methods": ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
        "allow_headers": ["Content-Type", "Authorization"]
    }
})

@app.route('/')
def serve_frontend():
    if app.static_folder and os.path.exists(os.path.join(app.static_folder, 'index.html')):
        return send_from_directory(app.static_folder, 'index.html')
    return "Frontend not built. Please build app/dist or smartquote/dist first."



# ==================== Paths & Configuration ====================
db_url = os.getenv('DATABASE_URL')

if db_url:
    # 生产环境/Supabase：使用 PostgreSQL
    app.config['SQLALCHEMY_DATABASE_URI'] = db_url
    # 使用独立的 schema 隔离数据
    from sqlalchemy import MetaData
    metadata = MetaData(schema="smartquote")
    db = SQLAlchemy(app, metadata=metadata)
    sys.stdout.write("Using PostgreSQL with schema 'smartquote'\n")
else:
    # 回退到 SQLite
    if os.getenv('K_SERVICE'):
        DATA_DIR = '/tmp'
    else:
        DATA_DIR = os.path.join(os.path.expanduser('~'), 'Documents', 'SmartQuote')
        if not os.path.exists(DATA_DIR):
            try:
                os.makedirs(DATA_DIR)
            except Exception as e:
                print(f"Error creating data dir: {e}")

    db_path = os.path.join(DATA_DIR, 'pricing.db')
    
    # SQLite 自动恢复逻辑 (仅在没有 DATABASE_URL 时生效)
    if os.getenv('K_SERVICE'):
        import shutil
        seed_db = os.path.join(os.path.dirname(__file__), 'pricing.db')
        if os.path.exists(seed_db):
            try:
                shutil.copy2(seed_db, db_path)
                sys.stdout.write("SQLite database seeded from bundle.\n")
            except Exception as e:
                sys.stdout.write(f"Error seeding SQLite: {e}\n")
    
    app.config['SQLALCHEMY_DATABASE_URI'] = f'sqlite:///{db_path}'
    db = SQLAlchemy(app)
    sys.stdout.write(f"Using SQLite at {db_path}\n")

app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
sys.stdout.flush()

# ==================== Models ====================

class ServiceElement(db.Model):
    __tablename__ = 'service_elements'
    __table_args__ = {'schema': 'smartquote'}
    id = db.Column(db.BigInteger, primary_key=True)
    name = db.Column(db.String(200), nullable=False)
    category = db.Column(db.String(100))
    base_price = db.Column(db.Float, default=0)
    description = db.Column(db.Text)
    status = db.Column(db.String(50), default='pending_activation')
    occurrence_rate = db.Column(db.Float, default=1.0)
    sort_order = db.Column(db.Integer, default=0)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    def to_dict(self):
        return {
            'id': self.id,
            'name': self.name,
            'category': self.category,
            'base_price': self.base_price,
            'description': self.description,
            'status': self.status,
            'occurrenceRate': self.occurrence_rate,
            'sortOrder': self.sort_order,
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None
        }

class StandardProduct(db.Model):
    __tablename__ = 'standard_products'
    __table_args__ = {'schema': 'smartquote'}
    id = db.Column(db.BigInteger, primary_key=True)
    name = db.Column(db.String(200), nullable=False)
    category = db.Column(db.String(100))
    description = db.Column(db.Text)
    pricing_mode = db.Column(db.String(50))  # rental, sales, service, fixed, channel_diff
    strategy = db.Column(db.String(100)) # 战略
    project_type = db.Column(db.String(100)) # 项目类型
    business_type = db.Column(db.String(50)) # 业务类型
    product_function = db.Column(db.String(50)) # 产品功能
    product_attribute = db.Column(db.String(100)) # 产品属性
    pricing_rules = db.Column(db.Text)  # JSON string
    status = db.Column(db.String(50), default='pending_activation')
    occurrence_rate = db.Column(db.Float, default=1.0)
    sort_order = db.Column(db.Integer, default=0)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    def to_dict(self):
        return {
            'id': self.id,
            'name': self.name,
            'category': self.category,
            'description': self.description,
            'pricing_mode': self.pricing_mode,
            'strategy': self.strategy,
            'project_type': self.project_type,
            'business_type': self.business_type,
            'product_function': self.product_function,
            'product_attribute': self.product_attribute,
            'pricing_rules': json.loads(self.pricing_rules) if self.pricing_rules else None,
            'status': self.status,
            'occurrenceRate': self.occurrence_rate,
            'sortOrder': self.sort_order,
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None
        }

class Coefficient(db.Model):
    __tablename__ = 'coefficients'
    __table_args__ = {'schema': 'smartquote'}
    id = db.Column(db.BigInteger, primary_key=True)
    coef_type = db.Column(db.String(50), nullable=False)  # age, scale, channel, duration
    label = db.Column(db.String(100), nullable=False)
    value = db.Column(db.Float, nullable=False)
    sort_order = db.Column(db.Integer, default=0)

    def to_dict(self):
        return {
            'id': self.id,
            'type': self.coef_type,
            'label': self.label,
            'value': self.value,
            'sort_order': self.sort_order
        }

class ChangeLog(db.Model):
    __tablename__ = 'change_logs'
    __table_args__ = {'schema': 'smartquote'}
    id = db.Column(db.BigInteger, primary_key=True)
    table_name = db.Column(db.String(100))
    record_id = db.Column(db.BigInteger)
    action = db.Column(db.String(20))  # create, update, delete
    old_value = db.Column(db.Text)
    new_value = db.Column(db.Text)
    timestamp = db.Column(db.DateTime, default=datetime.utcnow)
    user = db.Column(db.String(100), default='system')

    def to_dict(self):
        return {
            'id': self.id,
            'table_name': self.table_name,
            'record_id': self.record_id,
            'action': self.action,
            'old_value': json.loads(self.old_value) if self.old_value else None,
            'new_value': json.loads(self.new_value) if self.new_value else None,
            'timestamp': self.timestamp.isoformat() if self.timestamp else None,
            'user': self.user
        }

def log_change(table_name, record_id, action, old_value=None, new_value=None):
    # 尝试从认证 token 获取用户信息
    user_id = 'system'
    try:
        from auth import get_current_user
        user = get_current_user(request)
        if user:
            user_id = user.get('email', 'system')
    except Exception as e:
        # 如果获取用户信息失败，使用默认值
        pass
    
    log = ChangeLog(
        table_name=table_name,
        record_id=record_id,
        action=action,
        old_value=json.dumps(old_value, ensure_ascii=False) if old_value else None,
        new_value=json.dumps(new_value, ensure_ascii=False) if new_value else None,
        user=user_id
    )
    db.session.add(log)
    db.session.commit()

# ==================== Service Element Endpoints ====================

@app.route('/api/service-elements', methods=['GET'])
def get_service_elements():
    category = request.args.get('category')
    status = request.args.get('status')
    query = ServiceElement.query.order_by(ServiceElement.sort_order.desc(), ServiceElement.id.asc())
    if category:
        query = query.filter_by(category=category)
    if status:
        query = query.filter_by(status=status)
    elements = query.all()
    return jsonify([e.to_dict() for e in elements])

@app.route('/api/service-elements/<int:id>', methods=['GET'])
def get_service_element(id):
    element = ServiceElement.query.get_or_404(id)
    return jsonify(element.to_dict())

@app.route('/api/service-elements', methods=['POST'])
@require_auth
def create_service_element():
    data = request.json
    element = ServiceElement(
        name=data['name'],
        category=data.get('category'),
        base_price=data.get('base_price', 0),
        description=data.get('description'),
        occurrence_rate=data.get('occurrenceRate', 1.0),
        sort_order=data.get('sortOrder', 0),
        status='active' if data.get('base_price') else 'pending_activation'
    )
    db.session.add(element)
    db.session.commit()
    log_change('service_elements', element.id, 'create', new_value=element.to_dict())
    return jsonify(element.to_dict()), 201

@app.route('/api/service-elements/<int:id>', methods=['PUT'])
@require_auth
def update_service_element(id):
    element = ServiceElement.query.get_or_404(id)
    old_value = element.to_dict()
    data = request.json
    element.name = data.get('name', element.name)
    element.category = data.get('category', element.category)
    element.base_price = data.get('base_price', element.base_price)
    element.description = data.get('description', element.description)
    element.occurrence_rate = data.get('occurrenceRate', element.occurrence_rate)
    element.sort_order = data.get('sortOrder', element.sort_order)
    element.status = data.get('status', element.status)
    db.session.commit()
    log_change('service_elements', element.id, 'update', old_value=old_value, new_value=element.to_dict())
    return jsonify(element.to_dict())

@app.route('/api/service-elements/<int:id>', methods=['DELETE'])
@require_auth
def delete_service_element(id):
    element = ServiceElement.query.get_or_404(id)
    old_value = element.to_dict()
    db.session.delete(element)
    db.session.commit()
    log_change('service_elements', id, 'delete', old_value=old_value)
    return '', 204

# ==================== Standard Product Endpoints ====================

@app.route('/api/standard-products', methods=['GET'])
def get_standard_products():
    category = request.args.get('category')
    status = request.args.get('status')
    query = StandardProduct.query.order_by(StandardProduct.sort_order.desc(), StandardProduct.id.asc())
    if category:
        query = query.filter_by(category=category)
    if status:
        query = query.filter_by(status=status)
    products = query.all()
    return jsonify([p.to_dict() for p in products])

@app.route('/api/standard-products/<int:id>', methods=['GET'])
def get_standard_product(id):
    product = StandardProduct.query.get_or_404(id)
    return jsonify(product.to_dict())

@app.route('/api/standard-products', methods=['POST'])
@require_auth
def create_standard_product():
    data = request.json
    product = StandardProduct(
        name=data['name'],
        category=data.get('category'),
        description=data.get('description'),
        pricing_mode=data.get('pricing_mode'),
        strategy=data.get('strategy'),
        project_type=data.get('project_type'),
        business_type=data.get('business_type'),
        product_function=data.get('product_function'),
        product_attribute=data.get('product_attribute'),
        pricing_rules=json.dumps(data.get('pricing_rules'), ensure_ascii=False) if data.get('pricing_rules') else None,
        occurrence_rate=data.get('occurrenceRate', 1.0),
        sort_order=data.get('sortOrder', 0),
        status=data.get('status', 'pending_activation')
    )
    db.session.add(product)
    db.session.commit()
    log_change('standard_products', product.id, 'create', new_value=product.to_dict())
    return jsonify(product.to_dict()), 201

@app.route('/api/standard-products/<int:id>', methods=['PUT'])
@require_auth
def update_standard_product(id):
    product = StandardProduct.query.get_or_404(id)
    old_value = product.to_dict()
    data = request.json
    product.name = data.get('name', product.name)
    product.category = data.get('category', product.category)
    product.description = data.get('description', product.description)
    product.pricing_mode = data.get('pricing_mode', product.pricing_mode)
    product.strategy = data.get('strategy', product.strategy)
    product.project_type = data.get('project_type', product.project_type)
    product.business_type = data.get('business_type', product.business_type)
    product.product_function = data.get('product_function', product.product_function)
    product.product_attribute = data.get('product_attribute', product.product_attribute)
    if 'pricing_rules' in data:
        product.pricing_rules = json.dumps(data['pricing_rules'], ensure_ascii=False)
    product.occurrence_rate = data.get('occurrenceRate', product.occurrence_rate)
    product.sort_order = data.get('sortOrder', product.sort_order)
    product.status = data.get('status', product.status)
    db.session.commit()
    log_change('standard_products', product.id, 'update', old_value=old_value, new_value=product.to_dict())
    return jsonify(product.to_dict())

@app.route('/api/standard-products/<int:id>', methods=['DELETE'])
@require_auth
def delete_standard_product(id):
    product = StandardProduct.query.get_or_404(id)
    old_value = product.to_dict()
    db.session.delete(product)
    db.session.commit()
    log_change('standard_products', id, 'delete', old_value=old_value)
    return '', 204

# ==================== Coefficient Endpoints ====================

@app.route('/api/coefficients/<coef_type>', methods=['GET'])
def get_coefficients(coef_type):
    coefs = Coefficient.query.filter_by(coef_type=coef_type).order_by(Coefficient.sort_order).all()
    return jsonify([c.to_dict() for c in coefs])

@app.route('/api/coefficients', methods=['GET'])
def get_all_coefficients():
    coefs = Coefficient.query.order_by(Coefficient.coef_type, Coefficient.sort_order).all()
    result = {}
    for c in coefs:
        if c.coef_type not in result:
            result[c.coef_type] = []
        result[c.coef_type].append(c.to_dict())
    return jsonify(result)

@app.route('/api/coefficients', methods=['POST'])
@require_auth
def create_coefficient():
    data = request.json
    coef = Coefficient(
        coef_type=data['type'],
        label=data['label'],
        value=data['value'],
        sort_order=data.get('sort_order', 0)
    )
    db.session.add(coef)
    db.session.commit()
    log_change('coefficients', coef.id, 'create', new_value=coef.to_dict())
    return jsonify(coef.to_dict()), 201

@app.route('/api/coefficients/<int:id>', methods=['PUT'])
@require_auth
def update_coefficient(id):
    coef = Coefficient.query.get_or_404(id)
    old_value = coef.to_dict()
    data = request.json
    coef.label = data.get('label', coef.label)
    coef.value = data.get('value', coef.value)
    coef.sort_order = data.get('sort_order', coef.sort_order)
    db.session.commit()
    log_change('coefficients', coef.id, 'update', old_value=old_value, new_value=coef.to_dict())
    return jsonify(coef.to_dict())

@app.route('/api/coefficients/<int:id>', methods=['DELETE'])
@require_auth
def delete_coefficient(id):
    coef = Coefficient.query.get_or_404(id)
    old_value = coef.to_dict()
    db.session.delete(coef)
    db.session.commit()
    log_change('coefficients', id, 'delete', old_value=old_value)
    return '', 204

# ==================== Change Log Endpoints ====================

@app.route('/api/changelog', methods=['GET'])
@require_auth
def get_changelog():
    table = request.args.get('table')
    limit = request.args.get('limit', 100, type=int)
    query = ChangeLog.query.order_by(ChangeLog.timestamp.desc())
    if table:
        query = query.filter_by(table_name=table)
    logs = query.limit(limit).all()
    return jsonify([log.to_dict() for log in logs])

# ==================== Local File Sync Endpoints ====================

# 使用Cloud Storage存储JSON（如果可用），否则使用本地文件
USE_CLOUD_STORAGE = os.getenv('USE_CLOUD_STORAGE', 'false').lower() == 'true'
STORAGE_BUCKET = os.getenv('STORAGE_BUCKET', '')
STORAGE_FILE = 'master_data.json'

def get_master_data():
    """获取master_data，直接从数据库实时聚合数据"""
    try:
        service_elements = ServiceElement.query.all()
        standard_products = StandardProduct.query.all()
        coefficients = Coefficient.query.all()
        
        # 组装格式，注意：前端预期 coefficients 是一个扁平数组
        data = {
            'service_elements': [e.to_dict() for e in service_elements],
            'standard_products': [p.to_dict() for p in standard_products],
            'coefficients': [c.to_dict() for c in coefficients]
        }
        
        return data
    except Exception as e:
        sys.stdout.write(f"Error aggregating master data from DB: {e}\n")
        sys.stdout.flush()
        # 作为最后的回退方案，尝试从本地加载
        local_file = os.path.join(DATA_DIR, 'master_data.json')
        if os.path.exists(local_file):
            with open(local_file, 'r', encoding='utf-8') as f:
                return json.load(f)
        return None

def save_master_data(data):
    """保存master_data，同时同步到数据库、Cloud Storage和本地文件"""
    sys.stdout.write(f"Received save_master_data request. Elements count: {len(data.get('service_elements', []))}\n")
    sys.stdout.flush()
    # 1. 同步到数据库
    try:
        # 同步服务元素 - 优化：批量查询
        if 'service_elements' in data:
            current_elements = {e.id: e for e in ServiceElement.query.all()}
            for item in data['service_elements']:
                item_id = int(item['id'])
                if item_id in current_elements:
                    element = current_elements[item_id]
                    element.name = item.get('name', element.name)
                    element.category = item.get('category', element.category)
                    element.base_price = item.get('base_price', element.base_price)
                    element.description = item.get('description', element.description)
                    element.status = item.get('status', element.status)
                else:
                    new_elem = ServiceElement(
                        id=item_id,
                        name=item['name'],
                        category=item.get('category'),
                        base_price=item.get('base_price', 0),
                        description=item.get('description'),
                        status=item.get('status', 'active')
                    )
                    db.session.add(new_elem)
        
        # 同步标准产品 - 优化：批量查询
        if 'standard_products' in data:
            current_prods = {p.id: p for p in StandardProduct.query.all()}
            for item in data['standard_products']:
                item_id = int(item['id'])
                if item_id in current_prods:
                    product = current_prods[item_id]
                    product.name = item.get('name', product.name)
                    product.category = item.get('category', product.category)
                    product.status = item.get('status', product.status)
                else:
                    new_prod = StandardProduct(
                        id=item_id,
                        name=item['name'],
                        category=item.get('category'),
                        status=item.get('status', 'active')
                    )
                    db.session.add(new_prod)

        # 同步系数 - 优化：批量查询
        if 'coefficients' in data:
            coef_list = data['coefficients']
            if isinstance(coef_list, list):
                current_coefs = {c.id: c for c in Coefficient.query.all()}
                for item in coef_list:
                    item_id = int(item['id'])
                    if item_id in current_coefs:
                        coef = current_coefs[item_id]
                        coef.coef_type = item.get('type', coef.coef_type)
                        coef.label = item.get('label', coef.label)
                        coef.value = item.get('value', coef.value)
                        coef.sort_order = item.get('sort_order', coef.sort_order)
                    else:
                        new_coef = Coefficient(
                            id=item_id,
                            coef_type=item.get('type', 'age'),
                            label=item.get('label', ''),
                            value=item.get('value', 1.0),
                            sort_order=item.get('sort_order', 0)
                        )
                        db.session.add(new_coef)

        db.session.commit()
        sys.stdout.write("Database sync completed successfully.\n")
        sys.stdout.flush()
    except Exception as e:
        db.session.rollback()
        sys.stdout.write(f"Database sync error: {e}\n")
        sys.stdout.flush()

    # 2. 保存到Cloud Storage
    if USE_CLOUD_STORAGE and STORAGE_BUCKET:
        try:
            from google.cloud import storage
            storage_client = storage.Client()
            bucket = storage_client.bucket(STORAGE_BUCKET)
            blob = bucket.blob('master_data.json')
            blob.upload_from_string(
                json.dumps(data, ensure_ascii=False, indent=2),
                content_type='application/json'
            )
        except Exception as e:
            sys.stdout.write(f"Cloud Storage save error: {e}\n")
            sys.stdout.flush()
    
    # 3. 保存到本地文件
    try:
        data_dir = os.path.dirname(os.path.abspath(__file__))
        local_file = os.path.join(data_dir, 'master_data.json')
        with open(local_file, 'w', encoding='utf-8') as f:
            json.dump(data, f, ensure_ascii=False, indent=2)
    except Exception as e:
        sys.stdout.write(f"Local file save error: {e}\n")
        sys.stdout.flush()

@app.route('/api/custom-master-data', methods=['GET'])
def get_custom_master_data():
    try:
        data = get_master_data()
        if data is not None:
            return jsonify(data)
        return jsonify(None)
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/custom-master-data', methods=['POST'])
@require_auth
def save_custom_master_data():
    try:
        save_master_data(request.json)
        return jsonify({'status': 'success'})
    except Exception as e:
        return jsonify({'error': str(e)}), 500

# ==================== Authentication Endpoints ====================

from auth import (
    register_user, login_user, logout_user, refresh_token
)

@app.route('/api/auth/register', methods=['POST'])
def auth_register():
    """用户注册（注册后需要管理员审核）"""
    try:
        data = request.json
        email = data.get('email')
        password = data.get('password')
        
        if not email or not password:
            return jsonify({'error': '邮箱和密码不能为空'}), 400
        
        result = register_user(email, password)
        
        if result.get('success'):
            return jsonify({
                'success': True,
                'pending_approval': True,
                'message': '注册成功，等待管理员审核',
                'user': result.get('user')
            }), 200
        else:
            error_msg = result.get('error', '注册失败')
            print(f'注册失败: {error_msg}')  # 记录到日志
            return jsonify({'error': error_msg}), 400
    except Exception as e:
        return jsonify({'error': f'注册失败: {str(e)}'}), 500

@app.route('/api/auth/login', methods=['POST'])
def auth_login():
    """用户登录"""
    try:
        data = request.json
        email = data.get('email')
        password = data.get('password')
        
        if not email or not password:
            return jsonify({'error': '邮箱和密码不能为空'}), 400
        
        result = login_user(email, password)
        
        if result.get('success'):
            user = result.get('user', {})
            # 确保用户信息包含角色
            app_metadata = user.get('app_metadata', {})
            role = app_metadata.get('role', 'user')
            user_with_role = {
                **user,
                'role': role,
                'isAdmin': role == 'admin'
            }
            
            return jsonify({
                'token': result.get('token'),
                'refresh_token': result.get('refresh_token'),
                'user': user_with_role
            }), 200
        else:
            return jsonify({'error': result.get('error', '登录失败')}), 401
    except Exception as e:
        return jsonify({'error': f'登录失败: {str(e)}'}), 500

@app.route('/api/auth/logout', methods=['POST'])
@require_auth
def auth_logout():
    """用户登出"""
    try:
        auth_header = request.headers.get('Authorization')
        token = auth_header.split('Bearer ')[1] if auth_header else None
        
        if not token:
            return jsonify({'error': 'Token缺失'}), 400
        
        result = logout_user(token)
        
        if result.get('success'):
            return jsonify({'message': '登出成功'}), 200
        else:
            return jsonify({'error': result.get('error', '登出失败')}), 400
    except Exception as e:
        return jsonify({'error': f'登出失败: {str(e)}'}), 500

@app.route('/api/auth/refresh', methods=['POST'])
def auth_refresh():
    """刷新 Token"""
    try:
        data = request.json
        refresh_token_value = data.get('refresh_token')
        
        if not refresh_token_value:
            return jsonify({'error': 'Refresh token缺失'}), 400
        
        result = refresh_token(refresh_token_value)
        
        if result.get('success'):
            return jsonify({
                'token': result.get('token'),
                'refresh_token': result.get('refresh_token')
            }), 200
        else:
            return jsonify({'error': result.get('error', 'Token刷新失败')}), 401
    except Exception as e:
        return jsonify({'error': f'Token刷新失败: {str(e)}'}), 500

@app.route('/api/auth/me', methods=['GET'])
@require_auth
def auth_me():
    """获取当前用户信息（包括角色）"""
    try:
        user = get_current_user(request)
        if user:
            app_metadata = user.get('app_metadata', {})
            role = app_metadata.get('role', 'user')
            
            return jsonify({
                'id': user.get('sub'),
                'email': user.get('email'),
                'role': role,
                'isAdmin': role == 'admin'
            }), 200
        else:
            return jsonify({'error': '无法获取用户信息'}), 401
    except Exception as e:
        return jsonify({'error': f'获取用户信息失败: {str(e)}'}), 500

# ==================== 管理员审核端点 ====================

@app.route('/api/admin/pending-users', methods=['GET'])
@require_auth
def get_pending_users():
    """获取待审核用户列表（需要管理员权限）"""
    try:
        from auth import list_pending_users, get_current_user, is_admin
        current_user = get_current_user(request)
        
        # 检查是否是管理员
        if not is_admin(current_user):
            return jsonify({'error': '需要管理员权限'}), 403
        
        pending_users = list_pending_users()
        return jsonify({'users': pending_users}), 200
    except Exception as e:
        return jsonify({'error': f'获取待审核用户失败: {str(e)}'}), 500

@app.route('/api/admin/approve-user/<user_id>', methods=['POST'])
@require_auth
def approve_user_endpoint(user_id):
    """审核通过用户（需要管理员权限）"""
    try:
        from auth import approve_user, get_current_user, is_admin
        approver = get_current_user(request)
        
        # 检查是否是管理员
        if not is_admin(approver):
            return jsonify({'error': '需要管理员权限'}), 403
        
        approver_email = approver.get('email', 'unknown') if approver else 'unknown'
        
        result = approve_user(user_id, approver_email)
        
        if result.get('success'):
            return jsonify({'message': '用户审核通过'}), 200
        else:
            return jsonify({'error': result.get('error', '审核失败')}), 400
    except Exception as e:
        return jsonify({'error': f'审核失败: {str(e)}'}), 500

@app.route('/api/admin/reject-user/<user_id>', methods=['POST'])
@require_auth
def reject_user_endpoint(user_id):
    """拒绝用户（删除账号，需要管理员权限）"""
    try:
        from auth import reject_user, get_current_user, is_admin
        rejecter = get_current_user(request)
        
        # 检查是否是管理员
        if not is_admin(rejecter):
            return jsonify({'error': '需要管理员权限'}), 403
        
        rejecter_email = rejecter.get('email', 'unknown') if rejecter else 'unknown'
        
        result = reject_user(user_id, rejecter_email)
        
        if result.get('success'):
            return jsonify({'message': '用户已拒绝'}), 200
        else:
            return jsonify({'error': result.get('error', '拒绝失败')}), 400
    except Exception as e:
        return jsonify({'error': f'拒绝失败: {str(e)}'}), 500

# ==================== Initialize ====================

with app.app_context():
    db.create_all()

if __name__ == '__main__':
    # Cloud Run会通过PORT环境变量设置端口
    port = int(os.environ.get('PORT', 5001))
    app.run(debug=False, host='0.0.0.0', port=port)
