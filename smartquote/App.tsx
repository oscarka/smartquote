
import React, { useState, useMemo, useEffect } from 'react';
import {
  Calculator,
  Settings,
  Database,
  Zap,
  Layers,
  Package,
  Search,
  CheckCircle2,
  AlertCircle,
  BrainCircuit,
  Trash2,
  FileText,
  Printer,
  Download,
  X,
  ChevronRight,
  Info,
  Plus,
  Edit3,
  Save,
  Type
} from 'lucide-react';
import {
  PricingState,
  MasterData,
  CustomCalculationBreakdown,
  StandardProductBreakdown,
  ItemStatus,
  ServiceElement,
  Coefficient,
  StandardProduct
} from './types';
import { getSmartAnalysis } from './geminiService';
import { serviceElementsAPI, standardProductsAPI, coefficientsAPI, masterDataAPI } from './apiClient';
import { INITIAL_MASTER_DATA } from './constants';
import { useAuth } from './contexts/AuthContext';
import { LoginForm } from './components/LoginForm';
import { RegisterForm } from './components/RegisterForm';
import { UserApproval } from './components/UserApproval';

const App: React.FC = () => {
  const { isAuthenticated, loading: authLoading, user, logout, isAdmin } = useAuth();
  const [showRegister, setShowRegister] = React.useState(false);
  
  useEffect(() => {
    console.log("[SmartQuote] Deploy Sync: 2026-04-01 - Actuarial Fix v1.0.1");
  }, []);
  
  // 所有 hooks 必须在条件返回之前声明
  const [activeTab, setActiveTab] = useState<'custom' | 'standard' | 'admin'>('custom');
  const [masterData, setMasterData] = useState<MasterData>({
    service_elements: [],
    standard_products: [],
    coefficients: []
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [standardSearchQuery, setStandardSearchQuery] = useState('');
  const [standardCategoryFilter, setStandardCategoryFilter] = useState<string>('all');
  const [standardStrategyFilter, setStandardStrategyFilter] = useState<string>('all');
  const [standardProjectTypeFilter, setStandardProjectTypeFilter] = useState<string>('all');
  const [standardBusinessFilter, setStandardBusinessFilter] = useState<string>('all');
  const [standardFunctionFilter, setStandardFunctionFilter] = useState<string>('all');
  const [standardAttributeFilter, setStandardAttributeFilter] = useState<string>('all');
  const [showReport, setShowReport] = useState(false);
  const [projectName, setProjectName] = useState('未命名健康管理项目');

  // State for Editing in Admin
  const [editingService, setEditingService] = useState<ServiceElement | null>(null);
  const [editingProduct, setEditingProduct] = useState<StandardProduct | null>(null);
  const [editingCoeff, setEditingCoeff] = useState<Coefficient | null>(null);
  const [adminSubTab, setAdminSubTab] = useState<'services' | 'products' | 'coeffs' | 'config' | 'approval'>('services');

  useEffect(() => {
    if (!isAdmin) {
      if (activeTab === 'admin') setActiveTab('custom');
      if (adminSubTab === 'config') setAdminSubTab('services');
    }
  }, [isAdmin, activeTab, adminSubTab]);

  // --- Search State for Admin Tables ---
  const [adminServiceSearch, setAdminServiceSearch] = useState('');
  const [adminProductSearch, setAdminProductSearch] = useState('');

  // 格式化数字，避免科学计数法
  const formatNum = (val: any) => {
    if (val === undefined || val === null || val === '') return '';
    if (typeof val === 'string') return val;
    const s = val.toString();
    return s.includes('e') ? val.toFixed(10).replace(/\.?0+$/, '') : s;
  };

  // --- Helper Functions for Data Completeness ---
  const isServiceComplete = (item: ServiceElement) => {
    return !!item.name && item.base_price > 0;
  };

  const isProductComplete = (product: StandardProduct) => {
    return !!product.name &&
      product.pricing_rules &&
      product.pricing_rules.options &&
      product.pricing_rules.options.length > 0 &&
      product.pricing_rules.options.some(opt => opt.price > 0);
  };


  // Pricing State
  const [pricing, setPricing] = useState<PricingState>({
    customSelected: [],
    customItemOptions: {},
    standardSelected: {},
    params: {
      ageCoeff: 1.0,
      scaleCoeff: 1.0,
      channelCoeff: 1.0,
      durationCoeff: 1.0,
      experienceCoeff: 1.0,
      margin: 0.5,
      activationRate: 1.0
    }
  });

  // Report Draft State (Allows manual override in the calculator)
  const [reportItems, setReportItems] = useState<(CustomCalculationBreakdown | StandardProductBreakdown)[]>([]);

  const [aiAnalysis, setAiAnalysis] = useState<string>('');
  const [isAiLoading, setIsAiLoading] = useState(false);

  // --- Load data from backend API ---
  // --- Load data from backend API (Disabled to ensure data stability from syncd constants) ---
  useEffect(() => {
    const loadData = async () => {
      try {
        setLoading(true);
        setError(null);

        // 1. Try to load from Local JSON File (via API) - Priority for manual edits
        let loadedData = null;
        try {
          const apiData = await masterDataAPI.load();
          if (apiData && apiData.service_elements) {
            loadedData = apiData;
            console.log('Loaded from local file (API)');
          }
        } catch (e) {
          console.warn('Local file API load failed, falling back to local storage', e);
        }

        // 2. Fallback to LocalStorage if API file failed or empty
        if (!loadedData) {
          const savedData = localStorage.getItem('smartquote_master_data_v1');
          loadedData = savedData ? JSON.parse(savedData) : null;
        }

        // 3. Fallback to Constants
        const data = loadedData || INITIAL_MASTER_DATA;
        setMasterData(data);

        // Set initial coefficient values from first available option
        const coefficientsArray = data.coefficients;
        if (coefficientsArray && coefficientsArray.length > 0) {
          const ageCoef = coefficientsArray.find((c: any) => c.type === 'age');
          const scaleCoef = coefficientsArray.find((c: any) => c.type === 'scale');
          const channelCoef = coefficientsArray.find((c: any) => c.type === 'channel');

          setPricing(prev => ({
            ...prev,
            params: {
              ...prev.params,
              ageCoeff: ageCoef?.value || 1.0,
              scaleCoeff: scaleCoef?.value || 1.0,
              channelCoeff: channelCoef?.value || 1.0,
              durationCoeff: coefficientsArray.find((c: any) => c.type === 'duration')?.value || 1.0
            }
          }));
        }
      } catch (err) {
        console.error('Failed to load data:', err);
        setError(err instanceof Error ? err.message : 'Failed to load data');
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, []);

  // Auto-save Master Data to LocalStorage and Local File
  useEffect(() => {
    if (masterData && masterData.service_elements && masterData.service_elements.length > 0) {
      // 1. Save to LocalStorage (Fast, immediate)
      localStorage.setItem('smartquote_master_data_v1', JSON.stringify(masterData));

      // 2. Save to Local File (via API) - Debounced ideally, but direct for now
      masterDataAPI.save(masterData).catch(err => console.error('Failed to auto-save to file:', err));
    }
  }, [masterData]);

  // Report Draft State (loaded earlier)

  // --- Initial Calculations (Before manual override) ---
  const initialCustomBreakdown = useMemo((): CustomCalculationBreakdown[] => {
    const { customSelected, params } = pricing;
    return masterData.service_elements
      .filter(item => customSelected.includes(item.id))
      .map(item => {
        const freq = pricing.customItemOptions[item.id]?.frequency || 1;
        // Base price calculation before occurrence rate
        const baseCalc = (item.base_price * freq * params.ageCoeff * params.durationCoeff * params.activationRate) / (1 - params.margin);
        const finalWithoutRate = baseCalc * params.scaleCoeff * params.channelCoeff * params.experienceCoeff;
        
        const occurrence = item.occurrenceRate || 1.0;
        const rate = typeof occurrence === 'string' ? (occurrence === '' ? 1.0 : Number(occurrence)) : occurrence;
        
        // Final total for this item including the occurrence rate
        const finalWithRate = finalWithoutRate * rate;
        
        return {
          id: item.id,
          name: item.name,
          base: item.base_price,
          age: params.ageCoeff,
          activation: params.activationRate,
          margin: params.margin,
          scale: params.scaleCoeff,
          channel: params.channelCoeff,
          freq: freq,
          duration: params.durationCoeff,
          final: Number(finalWithRate.toFixed(2)),
          quantity: freq,
          // unitPrice should be the price at 100% occurrence to be consistent with updateReportItem logic
          unitPrice: Number((finalWithoutRate / freq).toFixed(2)),
          occurrenceRate: occurrence,
          subtotal: Number(finalWithRate.toFixed(2))
        };
      });
  }, [pricing, masterData.service_elements]);

  const initialStandardBreakdown = useMemo((): StandardProductBreakdown[] => {
    const { standardSelected } = pricing;
    return (Object.entries(standardSelected) as [string, { selectedOptionIndex: number; quantity: number }][]).map(([id, config]) => {
      const product = masterData.standard_products.find(p => p.id === Number(id));
      const option = product?.pricing_rules?.options[config.selectedOptionIndex];
      const occurrence = product?.occurrenceRate || 1.0;
      const rate = typeof occurrence === 'string' ? (occurrence === '' ? 1.0 : Number(occurrence)) : occurrence;
      const subtotal = (option?.price || 0) * config.quantity * rate;

      return {
        id: Number(id),
        name: product?.name || '未知产品',
        variant: option?.variant || option?.channel || option?.quantity || '标准规格',
        unitPrice: option?.price || 0,
        quantity: config.quantity,
        occurrenceRate: occurrence,
        subtotal: Number(subtotal.toFixed(2))
      };
    });
  }, [pricing.standardSelected, masterData.standard_products]);

  // Sync report draft when opening report modal
  useEffect(() => {
    if (showReport) {
      const items = activeTab === 'custom' ? [...initialCustomBreakdown] : [...initialStandardBreakdown];
      setReportItems(items);
    }
  }, [showReport, activeTab, initialCustomBreakdown, initialStandardBreakdown]);

  // Calculate report total
  const reportTotal = useMemo(() => {
    return reportItems.reduce((sum, item) => {
      if ('final' in item) return sum + (item.final || 0);
      if ('subtotal' in item) return sum + (item.subtotal || 0);
      return sum;
    }, 0).toFixed(2);
  }, [reportItems]);

  const customTotal = initialCustomBreakdown.reduce((sum, item) => sum + item.final, 0).toFixed(2);
  const standardTotal = initialStandardBreakdown.reduce((sum, item) => sum + item.subtotal, 0).toFixed(2);

  // 如果正在加载认证状态，显示加载中
  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-gray-600">加载中...</p>
        </div>
      </div>
    );
  }

  // 如果未登录，显示登录/注册界面
  if (!isAuthenticated) {
    return showRegister ? (
      <RegisterForm onSwitchToLogin={() => setShowRegister(false)} />
    ) : (
      <LoginForm onSwitchToRegister={() => setShowRegister(true)} />
    );
  }

  // --- Handlers ---
  const toggleCustomItem = (id: number) => {
    setPricing(prev => ({
      ...prev,
      customSelected: prev.customSelected.includes(id)
        ? prev.customSelected.filter(i => i !== id)
        : [...prev.customSelected, id]
    }));
  };

  const updateParam = (key: keyof PricingState['params'], value: number) => {
    setPricing(prev => ({
      ...prev,
      params: { ...prev.params, [key]: value }
    }));
  };

  const handleSmartAnalysis = async () => {
    setIsAiLoading(true);
    const quoteData = {
      type: activeTab === 'custom' ? '定制化测算' : '标准化报价',
      items: activeTab === 'custom' ? initialCustomBreakdown.map(i => i.name) : initialStandardBreakdown.map(i => i.name),
      params: pricing.params,
      total: activeTab === 'custom' ? customTotal : standardTotal
    };
    const result = await getSmartAnalysis(quoteData);
    setAiAnalysis(result || "分析失败");
    setIsAiLoading(false);
  };

  const updateReportItem = (id: number, field: string, value: any) => {
    setReportItems(prev => prev.map(item => {
      if (item.id !== id) return item;
      const updated = { ...item, [field]: value };

      // Auto recalculate based on the edited fields
      if ('subtotal' in updated && (field === 'unitPrice' || field === 'quantity' || field === 'occurrenceRate')) {
        const u = updated.unitPrice === '' ? 0 : Number(updated.unitPrice);
        const q = updated.quantity === '' ? 0 : Number(updated.quantity);
        const r = updated.occurrenceRate === '' ? 0 : Number(updated.occurrenceRate);
        updated.subtotal = u * q * (updated.occurrenceRate === undefined ? 1 : r);

        if ('final' in updated) {
          updated.final = updated.subtotal;
        }
      }
      return updated;
    }));
  };

  const filteredElements = masterData.service_elements
    .filter(e => e.status === 'active')
    .filter(e =>
      e.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      e.category.toLowerCase().includes(searchQuery.toLowerCase())
    );

  // CSV Export Helper
  const exportToCSV = (data: any[], filename: string) => {
    if (!data.length) return;

    // Get headers from first object keys
    const headers = Object.keys(data[0]);

    // Create CSV content with BOM for Excel UTF-8 support
    const csvContent = '\uFEFF' +
      [
        headers.join(','),
        ...data.map(row => headers.map(header => {
          const val = row[header];
          // Handle objects/arrays (like pricing_rules) and escape quotes
          const str = typeof val === 'object' ? JSON.stringify(val).replace(/"/g, '""') : String(val ?? '').replace(/"/g, '""');
          return `"${str}"`;
        }).join(','))
      ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${filename}_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  /** 报价明细单导出为 CSV（Excel 可直接打开）。行序：项目名 → 类型 → 分隔 → 表头 → 明细 → 总计 */
  const exportQuotationReport = () => {
    const escapeCsvCell = (v: string | number) => {
      const s = String(v ?? '');
      return `"${s.replace(/"/g, '""')}"`;
    };
    const specLine = (item: (typeof reportItems)[number]) => {
      if ('age' in item) {
        return isAdmin ? `A:${item.age} | S:${item.scale} | C:${item.channel}` : '/';
      }
      if ('variant' in item && item.variant) return String(item.variant);
      return '标准产品规格';
    };
    const totalFormatted = `¥ ${Number(reportTotal).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

    const header = ['项目名称', '规格或推演详情', '数量或单位'];
    if (isAdmin) header.push('发生率');
    header.push('执行金额 (CNY)');

    const rows: string[][] = [
      ['【报价项目名】', projectName, '', '', ''],
      ['【报价类型】', activeTab === 'custom' ? '定制化测算' : '标准化报价', '', '', ''],
      ['---', '---', '---', '---', '---'],
      header,
    ];

    if (reportItems.length) {
      reportItems.forEach(item => {
        const rowData = [item.name, specLine(item), String(item.quantity)];
        if (isAdmin) rowData.push(String(item.occurrenceRate));
        rowData.push(Number(item.subtotal).toFixed(2));
        rows.push(rowData);
      });
    } else {
      rows.push(['（无明细行）', '', '', '']);
    }
    rows.push(['【应付总计 CNY】', totalFormatted, '', '']);

    const csvContent = '\uFEFF' + rows.map(r => r.map(escapeCsvCell).join(',')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `quotation_${activeTab}_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // CRUD Functions for Admin
  const saveServiceElement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingService) return;
    const cleanedService = {
      ...editingService,
      occurrenceRate: editingService.occurrenceRate === '' ? 0 : Number(editingService.occurrenceRate)
    };
    setMasterData(prev => ({
      ...prev,
      service_elements: prev.service_elements.some(s => s.id === cleanedService.id)
        ? prev.service_elements.map(s => s.id === cleanedService.id ? cleanedService : s)
        : [...prev.service_elements, { ...cleanedService, id: Date.now() }]
    }));
    setEditingService(null);
  };

  const handleSafeDelete = (val: string, listKey: keyof MasterData['classifications'], fieldName: keyof StandardProduct) => {
    // Check usage in Standard Products
    const affectedProducts = masterData.standard_products.filter(p => p[fieldName] === val);
    const count = affectedProducts.length;

    if (window.confirm(`确认删除配置项 "${val}" 吗？\n\n警告：当前有 ${count} 个服务/产品使用了该属性。\n如果继续，这些产品的对应属性将被重置为空 (None)。`)) {
      setMasterData(prev => ({
        ...prev,
        // Update products: reset the field to undefined/null for affected items
        standard_products: prev.standard_products.map(p =>
          p[fieldName] === val ? { ...p, [fieldName]: undefined } : p
        ),
        // Remove from classification list
        classifications: {
          ...prev.classifications,
          [listKey]: (prev.classifications[listKey] || []).filter(i => i !== val)
        }
      }));
    }
  };

  const deleteServiceElement = (id: number) => {
    if (window.confirm('确认删除该服务元素？此操作将影响相关报价。')) {
      setMasterData(prev => ({
        ...prev,
        service_elements: prev.service_elements.filter(s => s.id !== id)
      }));
    }
  };

  const saveStandardProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    const cleanedProduct = {
      ...editingProduct,
      occurrenceRate: editingProduct.occurrenceRate === '' ? 0 : Number(editingProduct.occurrenceRate)
    };
    setMasterData(prev => ({
      ...prev,
      standard_products: prev.standard_products.some(p => p.id === cleanedProduct.id)
        ? prev.standard_products.map(p => p.id === cleanedProduct.id ? cleanedProduct : p)
        : [...prev.standard_products, { ...cleanedProduct, id: Date.now() }]
    }));
    setEditingProduct(null);
  };

  const deleteStandardProduct = (id: number) => {
    if (window.confirm('确认删除该标准产品？此操作将影响相关报价。')) {
      setMasterData(prev => ({
        ...prev,
        standard_products: prev.standard_products.filter(p => p.id !== id)
      }));
    }
  };

  const saveCoefficient = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCoeff) return;
    setMasterData(prev => ({
      ...prev,
      coefficients: prev.coefficients.some(c => c.id === editingCoeff.id)
        ? prev.coefficients.map(c => c.id === editingCoeff.id ? editingCoeff : c)
        : [...prev.coefficients, { ...editingCoeff, id: Date.now() }]
    }));
    setEditingCoeff(null);
  };

  return (
    <div className="flex h-screen overflow-hidden bg-[#020617]">
      {/* Sidebar */}
      <aside className="w-64 glass-panel border-r border-white/5 flex flex-col z-20">
        <div className="p-6 flex items-center gap-3">
          <div className="w-10 h-10 bg-indigo-600 rounded-xl flex items-center justify-center shadow-lg shadow-indigo-500/20">
            <Layers className="text-white w-6 h-6" />
          </div>
          <div>
            <h1 className="font-bold text-lg tracking-tight text-white">SmartQuote</h1>
            <p className="text-[10px] text-indigo-400 font-bold uppercase tracking-widest">Actuarial Platform</p>
          </div>
        </div>

        <nav className="flex-1 px-4 py-4 space-y-1">
          <NavItem active={activeTab === 'custom'} icon={<Calculator size={20} />} label="定制化测算" onClick={() => setActiveTab('custom')} />
          <NavItem active={activeTab === 'standard'} icon={<Zap size={20} />} label="标准化报价" onClick={() => setActiveTab('standard')} />
          {isAdmin && (
            <NavItem active={activeTab === 'admin'} icon={<Database size={20} />} label="数据源管理" onClick={() => setActiveTab('admin')} />
          )}
        </nav>

        <div className="p-6 mt-auto">
          <div className="p-4 rounded-xl bg-indigo-500/5 border border-indigo-500/10 text-[10px] text-indigo-300">
            <p className="flex justify-between"><span>服务元素</span> <span className="text-white">{masterData.service_elements.length}</span></p>
            <p className="flex justify-between mt-1"><span>标准SKU</span> <span className="text-white">{masterData.standard_products.length}</span></p>
            <p className="mt-4 text-slate-500 font-mono text-[8px] opacity-40">Ver: 1.0.1-actuarial-fix</p>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 relative overflow-y-auto p-8">
        <header className="flex justify-between items-start mb-10">
          <div>
            <div className="flex items-center gap-2 text-indigo-400 text-xs font-bold uppercase mb-2">
              <div className="w-2 h-2 rounded-full bg-indigo-500 animate-pulse" />
              工作台 / {activeTab === 'custom' ? '定制方案' : activeTab === 'standard' ? '标准 SKU' : '数据管理'}
            </div>
            <h2 className="text-4xl font-extrabold tracking-tight text-white">
              {activeTab === 'custom' && "方案精算模拟"}
              {activeTab === 'standard' && "产品选型目录"}
              {activeTab === 'admin' && "系数矩阵维护"}
            </h2>
          </div>
          <div className="flex items-center gap-4">
            <span className="text-sm text-gray-400">{user?.email}</span>
            <button
              onClick={logout}
              className="px-4 py-2 bg-red-600/20 text-red-400 rounded-lg hover:bg-red-600/30 transition-colors text-sm font-medium"
            >
              登出
            </button>
          </div>

          <div className="flex gap-3">
            {activeTab !== 'admin' && (
              <>
                <button
                  onClick={handleSmartAnalysis}
                  disabled={isAiLoading}
                  className="px-5 py-2.5 bg-indigo-600/10 hover:bg-indigo-600/20 text-indigo-300 border border-indigo-500/20 rounded-xl font-semibold flex items-center gap-2 transition-all disabled:opacity-50"
                >
                  {isAiLoading ? <BrainCircuit className="animate-spin" size={18} /> : <BrainCircuit size={18} />}
                  AI 逻辑审查
                </button>
                <button
                  onClick={() => setShowReport(true)}
                  className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-semibold flex items-center gap-2 shadow-lg shadow-indigo-600/30 transition-all"
                >
                  <FileText size={18} />
                  生成报价明细单
                </button>
              </>
            )}
            {activeTab === 'admin' && (
              <button onClick={() => alert('已全局同步至分布式数据库。')} className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-semibold flex items-center gap-2 shadow-lg shadow-indigo-600/30 transition-all">
                <Save size={18} />
                发布全局更新
              </button>
            )}
          </div>
        </header>

        {/* Loading State */}
        {loading && (
          <div className="flex flex-col items-center justify-center h-96">
            <div className="w-16 h-16 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mb-6"></div>
            <p className="text-white text-lg font-bold">Loading data from backend...</p>
            <p className="text-gray-500 text-sm mt-2">Please wait while we fetch the latest pricing configuration</p>
          </div>
        )}

        {/* Error State */}
        {error && !loading && (
          <div className="glass-panel rounded-3xl p-10 border-red-500/30 text-center">
            <AlertCircle className="w-16 h-16 text-red-400 mx-auto mb-4" />
            <h3 className="text-2xl font-bold text-white mb-2">Failed to Load Data</h3>
            <p className="text-gray-400 mb-6">{error}</p>
            <div className="space-y-3">
              <button
                onClick={() => window.location.reload()}
                className="px-8 py-3 bg-indigo-600 text-white rounded-xl font-bold hover:bg-indigo-500 transition-all"
              >
                Retry Loading
              </button>
              <p className="text-xs text-gray-500">Make sure Flask API is running on http://localhost:5001</p>
            </div>
          </div>
        )}

        {/* Main Content (only show when loaded) */}
        {!loading && !error && (
          <>

            {activeTab === 'custom' && (
              <div className="grid grid-cols-12 gap-8">
                <div className="col-span-8 space-y-6">
                  <div className="glass-panel rounded-3xl p-6 border-white/5 shadow-2xl">
                    <div className="flex items-center justify-between mb-8">
                      <div className="relative w-full max-w-md">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500" size={18} />
                        <input
                          type="text"
                          placeholder="搜索服务名称、分类或代码..."
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          className="w-full bg-black/40 border border-white/10 rounded-2xl pl-12 pr-4 py-3 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/50 transition-all"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4 max-h-[600px] overflow-y-auto pr-2 custom-scrollbar">
                      {filteredElements.map(item => {
                        const isSelected = pricing.customSelected.includes(item.id);
                        return (
                          <div
                            key={item.id}
                            onClick={() => toggleCustomItem(item.id)}
                            className={`group relative cursor-pointer p-5 rounded-2xl border transition-all duration-300 ${isSelected
                              ? 'bg-indigo-600/20 border-indigo-500/50 shadow-lg shadow-indigo-500/10'
                              : 'bg-white/5 border-white/5 hover:border-white/20'
                              }`}
                          >
                            <div className="flex justify-between items-start mb-3">
                              <span className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-widest ${item.category === '紧急救援' ? 'bg-red-500/20 text-red-400' : 'bg-emerald-500/20 text-emerald-400'
                                }`}>
                                {item.category}
                              </span>
                              {isSelected && <CheckCircle2 className="text-indigo-400" size={20} />}
                            </div>
                            <h4 className="font-bold text-base mb-1 text-white group-hover:text-indigo-300 transition-colors">{item.name}</h4>
                            <div className="flex items-center justify-between mt-4">
                              {isAdmin ? (
                                <p className="text-xs text-gray-500">原子成本: <span className="text-gray-300 font-mono">¥{item.base_price}</span></p>
                              ) : (
                                <p className="text-xs text-gray-600">已纳入精算模型</p>
                              )}
                              {isSelected && (
                                <div className="flex items-center gap-2" onClick={e => e.stopPropagation()}>
                                  <select
                                    value={pricing.customItemOptions[item.id]?.frequency || 1}
                                    onChange={(e) => {
                                      const val = Number(e.target.value);
                                      setPricing(prev => ({
                                        ...prev,
                                        customItemOptions: {
                                          ...prev.customItemOptions,
                                          [item.id]: { frequency: val }
                                        }
                                      }));
                                    }}
                                    className="bg-indigo-500/10 border border-indigo-500/30 rounded text-xs text-indigo-300 py-1 px-1 focus:outline-none focus:ring-1 focus:ring-indigo-500 font-bold"
                                  >
                                    {[1, 2, 3, 4, 5, 6, 10, 12, 24, 50, 100, 365].map(n => (
                                      <option key={n} value={n} className="bg-slate-900">{n} 次/年</option>
                                    ))}
                                  </select>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Real-time Calculation Breakdown Panel */}
                  {initialCustomBreakdown.length > 0 && isAdmin && (
                    <div className="glass-panel rounded-3xl p-6 border-white/5">
                      <h3 className="text-lg font-bold mb-6 flex items-center gap-2 text-white">
                        <Calculator className="text-indigo-400" size={20} />
                        分项推演明细 (每人每年)
                      </h3>
                      <div className="space-y-3">
                        {initialCustomBreakdown.map(item => (
                          <div key={item.id} className="flex items-center justify-between p-4 bg-white/5 rounded-2xl border border-white/5 hover:border-indigo-500/30 transition-all">
                            <div className="flex-1">
                              <p className="font-semibold text-sm text-white">{item.name}</p>
                              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 mt-1.5 text-[10px] text-gray-500 font-mono select-none">
                                {isAdmin && (
                                  <>
                                    <span className="flex items-baseline gap-0.5" title="原子成本">
                                      <span className="text-gray-300">¥{item.base}</span><span className="text-[8px] opacity-50 uppercase">成本</span>
                                    </span>
                                    <span>×</span>
                                  </>
                                )}
                                <span className="flex items-baseline gap-0.5" title="年度频次">
                                  <span className="text-purple-400">{item.freq || 1}</span><span className="text-[8px] opacity-50 uppercase">年次</span>
                                </span>
                                <span>×</span>
                                <span className="flex items-baseline gap-0.5" title="年龄系数">
                                  <span className="text-emerald-400">{item.age}</span><span className="text-[8px] opacity-50 uppercase">年龄</span>
                                </span>
                                <span>×</span>
                                <span className="flex items-baseline gap-0.5" title="服务期限">
                                  <span className="text-blue-400">{item.duration || 1}</span><span className="text-[8px] opacity-50 uppercase">服务期限</span>
                                </span>
                                <span>×</span>
                                <span className="flex items-baseline gap-0.5" title="激活率">
                                  <span className="text-amber-400">{item.activation}</span><span className="text-[8px] opacity-50 uppercase">激活率</span>
                                </span>
                                <span className="text-gray-600">÷</span>
                                <span className="flex items-baseline gap-0.5" title="毛利率调整 (1-Margin)">
                                  <span className="text-gray-300">{(1 - item.margin).toFixed(2)}</span><span className="text-[8px] opacity-50 uppercase">毛利率</span>
                                </span>
                                <span>×</span>
                                <span className="flex items-baseline gap-0.5" title="规模系数">
                                  <span className="text-indigo-400">{item.scale}</span><span className="text-[8px] opacity-50 uppercase">规模</span>
                                </span>
                                <span>×</span>
                                <span className="flex items-baseline gap-0.5" title="渠道系数">
                                  <span className="text-pink-400">{item.channel}</span><span className="text-[8px] opacity-50 uppercase">渠道</span>
                                </span>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Controls */}
                <div className="col-span-4 space-y-6">
                  <div className="glass-panel rounded-3xl p-8 sticky top-8 border-white/5 shadow-2xl overflow-hidden">
                    <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-600/10 blur-3xl -mr-16 -mt-16" />
                    <h3 className="text-xl font-bold mb-8 flex items-center gap-3 text-white">
                      <Settings className="text-indigo-400" size={24} />
                      核心精算系数
                    </h3>

                    <div className="space-y-8 relative">
                      <ParamSelect
                        label="年龄段系数 (Age)"
                        isAdmin={isAdmin}
                        options={masterData.coefficients.filter(c => c.type === 'age')}
                        onChange={(v) => updateParam('ageCoeff', v)}
                      />
                      <ParamSelect
                        label="覆盖规模加权 (Scale)"
                        isAdmin={isAdmin}
                        options={masterData.coefficients.filter(c => c.type === 'scale')}
                        onChange={(v) => updateParam('scaleCoeff', v)}
                      />
                      <ParamSelect
                        label="渠道溢价矩阵 (Channel)"
                        isAdmin={isAdmin}
                        options={masterData.coefficients.filter(c => c.type === 'channel')}
                        onChange={(v) => updateParam('channelCoeff', v)}
                      />

                      {masterData.coefficients.filter(c => c.type === 'duration').length > 0 && (
                        <ParamSelect
                          label="服务期限系数 (Duration)"
                          isAdmin={isAdmin}
                          options={masterData.coefficients.filter(c => c.type === 'duration')}
                          onChange={(v) => updateParam('durationCoeff', v)}
                        />
                      )}

                      <div className="pt-4 space-y-6">
                        <ParamSlider
                          label="经验系数 (Experience)"
                          value={pricing.params.experienceCoeff}
                          onChange={(v) => updateParam('experienceCoeff', v)}
                          min={0.1} max={2.0} step={0.1}
                          suffix="x"
                          showRawValue
                        />
                        <ParamSlider
                          label="预定毛利率 (Margin)"
                          value={pricing.params.margin}
                          onChange={(v) => updateParam('margin', v)}
                          min={0.2} max={0.8} step={0.01}
                          suffix="%"
                        />
                        <ParamSlider
                          label="预期服务激活率 (Usage)"
                          value={pricing.params.activationRate}
                          onChange={(v) => updateParam('activationRate', v)}
                          min={0.01} max={1} step={0.01}
                          suffix="%"
                        />
                      </div>
                    </div>

                    <div className="mt-10 pt-8 border-t border-white/10">
                      <div className="flex items-end justify-between">
                        <div>
                          <span className="text-gray-400 text-[10px] font-bold uppercase tracking-wider block mb-1">汇总预估 (人/年)</span>
                          <span className="text-sm text-gray-500 leading-relaxed">金额不在此展示，请以「生成报价明细单」底部总计为准</span>
                        </div>
                        <div className="text-right">
                          <p className="text-[10px] text-indigo-400 font-bold uppercase">已选 {pricing.customSelected.length} 项</p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'standard' && (
              <div className="space-y-6 pb-32">
                {/* Search and Filter Bar */}
                <div className="glass-panel rounded-2xl p-6 border-white/5 space-y-4">
                  {/* Row 1: Search and Clear */}
                  <div className="flex gap-4 items-center">
                    <div className="relative flex-1">
                      <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500" size={18} />
                      <input
                        type="text"
                        placeholder="搜索产品名称、分类、关键词..."
                        value={standardSearchQuery}
                        onChange={(e) => setStandardSearchQuery(e.target.value)}
                        className="w-full bg-black/40 border border-white/10 rounded-2xl pl-12 pr-4 py-3 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/50 transition-all"
                      />
                      {standardSearchQuery && (
                        <button
                          onClick={() => setStandardSearchQuery('')}
                          className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-500 hover:text-white transition-colors"
                        >
                          <X size={16} />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Row 2: Filters */}
                  <div className="grid grid-cols-6 gap-4">
                    <select
                      value={standardCategoryFilter}
                      onChange={(e) => setStandardCategoryFilter(e.target.value)}
                      className="bg-black/40 border border-white/10 rounded-2xl px-4 py-3 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
                    >
                      <option value="all">全部分类</option>
                      {Array.from(new Set(masterData.standard_products.map(p => p.category).filter(Boolean))).map(cat => (
                        <option key={cat} value={cat}>{cat}</option>
                      ))}
                    </select>

                    <select
                      value={standardStrategyFilter}
                      onChange={(e) => setStandardStrategyFilter(e.target.value)}
                      className="bg-black/40 border border-white/10 rounded-2xl px-4 py-3 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
                    >
                      <option value="all">全部战略</option>
                      {(masterData.classifications?.strategies?.length > 0
                        ? masterData.classifications.strategies
                        : Array.from(new Set(masterData.standard_products.map(p => p.strategy).filter(Boolean)))
                      ).map(str => (
                        <option key={str} value={str}>{str}</option>
                      ))}
                    </select>

                    <select
                      value={standardProjectTypeFilter}
                      onChange={(e) => setStandardProjectTypeFilter(e.target.value)}
                      className="bg-black/40 border border-white/10 rounded-2xl px-4 py-3 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
                    >
                      <option value="all">项目类型</option>
                      {(masterData.classifications?.projectTypes?.length > 0
                        ? masterData.classifications.projectTypes
                        : Array.from(new Set(masterData.standard_products.map(p => p.project_type).filter(Boolean)))
                      ).map(pt => (
                        <option key={pt} value={pt}>{pt}</option>
                      ))}
                    </select>

                    <select
                      value={standardBusinessFilter}
                      onChange={(e) => setStandardBusinessFilter(e.target.value)}
                      className="bg-black/40 border border-white/10 rounded-2xl px-4 py-3 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
                    >
                      <option value="all">业务类型</option>
                      {(masterData.classifications?.businessTypes?.length > 0
                        ? masterData.classifications.businessTypes
                        : Array.from(new Set(masterData.standard_products.map(p => p.business_type).filter(Boolean)))
                      ).map(bt => (
                        <option key={bt} value={bt}>{bt}</option>
                      ))}
                    </select>

                    <select
                      value={standardFunctionFilter}
                      onChange={(e) => setStandardFunctionFilter(e.target.value)}
                      className="bg-black/40 border border-white/10 rounded-2xl px-4 py-3 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
                    >
                      <option value="all">产品功能</option>
                      {(masterData.classifications?.productFunctions?.length > 0
                        ? masterData.classifications.productFunctions
                        : Array.from(new Set(masterData.standard_products.map(p => p.product_function).filter(Boolean)))
                      ).map(pf => (
                        <option key={pf} value={pf}>{pf}</option>
                      ))}
                    </select>

                    <select
                      value={standardAttributeFilter}
                      onChange={(e) => setStandardAttributeFilter(e.target.value)}
                      className="bg-black/40 border border-white/10 rounded-2xl px-4 py-3 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
                    >
                      <option value="all">产品属性</option>
                      {(masterData.classifications?.productAttributes?.length > 0
                        ? masterData.classifications.productAttributes
                        : Array.from(new Set(masterData.standard_products.map(p => p.product_attribute).filter(Boolean)))
                      ).map(attr => (
                        <option key={attr} value={attr}>{attr}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Product Grid - 4 columns, compact */}
                <div className="grid grid-cols-4 gap-4">
                  {masterData.standard_products
                    .filter(product => {
                      // Filter inactive products for User View
                      if (product.status !== 'active') return false;

                      const matchesSearch = !standardSearchQuery ||
                        product.name.toLowerCase().includes(standardSearchQuery.toLowerCase()) ||
                        product.category?.toLowerCase().includes(standardSearchQuery.toLowerCase()) ||
                        product.description?.toLowerCase().includes(standardSearchQuery.toLowerCase());
                      const matchesCategory = standardCategoryFilter === 'all' || product.category === standardCategoryFilter;
                      const matchesStrategy = standardStrategyFilter === 'all' || product.strategy === standardStrategyFilter;
                      const matchesProjectType = standardProjectTypeFilter === 'all' || product.project_type === standardProjectTypeFilter;
                      const matchesBusiness = standardBusinessFilter === 'all' || product.business_type === standardBusinessFilter;
                      const matchesFunction = standardFunctionFilter === 'all' || product.product_function === standardFunctionFilter;
                      const matchesAttribute = standardAttributeFilter === 'all' || product.product_attribute === standardAttributeFilter;

                      return matchesSearch && matchesCategory && matchesStrategy && matchesProjectType && matchesBusiness && matchesFunction && matchesAttribute;
                    })
                    .map(product => {
                      const isSelected = !!pricing.standardSelected[product.id];
                      return (
                        <div key={product.id} className={`glass-panel rounded-2xl p-4 border transition-all duration-300 flex flex-col h-full relative ${isSelected ? 'border-indigo-500/50 bg-indigo-500/5' : 'border-white/5 hover:border-white/20'}`}>
                          <div className="flex justify-between items-start mb-3">
                            <div className={`w-10 h-10 rounded-xl flex items-center justify-center shadow-inner ${isSelected ? 'bg-indigo-600 text-white' : 'bg-white/5 text-indigo-400'}`}>
                              <Zap size={20} />
                            </div>
                            <div className="flex flex-col items-end gap-1">
                              <span className="px-2 py-1 rounded text-[8px] font-bold uppercase bg-purple-500/10 text-purple-400 border border-purple-500/20">
                                标准化
                              </span>
                              <span className="text-[9px] font-bold text-gray-400 px-2 py-0.5 rounded-full bg-white/5 border border-white/5 uppercase">{product.pricing_mode}</span>
                            </div>
                          </div>
                          <h4 className="font-bold text-sm mb-2 text-white line-clamp-2" title={product.name}>{product.name}</h4>
                          {product.category && (
                            <span className="text-[9px] text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded mb-2 inline-block w-fit">{product.category}</span>
                          )}
                          <p className="text-xs text-gray-400 leading-relaxed mb-3 flex-1 line-clamp-2" title={product.description || ''}>{product.description || '暂无描述'}</p>

                          <div className="space-y-3 mt-auto">
                            <div>
                              <label className="text-[9px] font-bold text-indigo-400 uppercase block mb-1.5">规格</label>
                              <select
                                className="w-full bg-black/40 border border-white/10 rounded-lg p-2 text-xs text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                value={pricing.standardSelected[product.id]?.selectedOptionIndex || 0}
                                onChange={(e) => {
                                  const val = Number(e.target.value);
                                  setPricing(prev => ({
                                    ...prev,
                                    standardSelected: {
                                      ...prev.standardSelected,
                                      [product.id]: {
                                        selectedOptionIndex: val,
                                        quantity: prev.standardSelected[product.id]?.quantity || 1
                                      }
                                    }
                                  }));
                                }}
                              >
                                {product.pricing_rules?.options.map((opt, idx) => (
                                  <option key={idx} value={idx}>
                                    {opt.variant || opt.channel || opt.quantity || '标准'}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="flex items-end gap-2">
                              <div className="flex-1">
                                <label className="text-[9px] font-bold text-gray-500 uppercase block mb-1.5">数量</label>
                                <input
                                  type="number"
                                  min="1"
                                  value={pricing.standardSelected[product.id]?.quantity || 1}
                                  onChange={(e) => {
                                    const qty = Math.max(1, Number(e.target.value));
                                    setPricing(prev => ({
                                      ...prev,
                                      standardSelected: {
                                        ...prev.standardSelected,
                                        [product.id]: {
                                          ...prev.standardSelected[product.id],
                                          quantity: qty
                                        }
                                      }
                                    }));
                                  }}
                                  className="w-full bg-black/40 border border-white/10 rounded-lg p-2 text-xs text-white focus:outline-none"
                                />
                              </div>
                              <div>
                                {isSelected ? (
                                  <button
                                    onClick={() => {
                                      setPricing(prev => {
                                        const next = { ...prev.standardSelected };
                                        delete next[product.id];
                                        return { ...prev, standardSelected: next };
                                      });
                                    }}
                                    className="p-2 bg-red-500/10 text-red-400 hover:bg-red-500/20 rounded-lg transition-all"
                                  >
                                    <Trash2 size={16} />
                                  </button>
                                ) : (
                                  <button
                                    onClick={() => {
                                      setPricing(prev => ({
                                        ...prev,
                                        standardSelected: {
                                          ...prev.standardSelected,
                                          [product.id]: { selectedOptionIndex: 0, quantity: 1 }
                                        }
                                      }));
                                    }}
                                    className="p-2 bg-indigo-600 text-white rounded-lg shadow-lg shadow-indigo-600/20"
                                  >
                                    <CheckCircle2 size={16} />
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                </div>

                {/* Bottom Sticky Action Bar */}
                <div className="fixed bottom-10 left-[300px] right-10 glass-panel rounded-3xl p-8 shadow-2xl border-indigo-500/20 flex items-center justify-between z-30 animate-in slide-in-from-bottom-10 duration-500">
                  <div className="flex items-center gap-10 text-white">
                    <div className="flex flex-col">
                      <span className="text-[10px] text-gray-400 font-bold uppercase tracking-widest mb-1">已选产品</span>
                      <span className="text-2xl font-black">{Object.keys(pricing.standardSelected).length} SKU</span>
                    </div>
                    <div className="w-px h-12 bg-white/10" />
                    <div className="flex flex-col max-w-xs">
                      <span className="text-[10px] text-indigo-400 font-bold uppercase tracking-widest mb-1">报价预估总额</span>
                      <span className="text-sm text-gray-400 leading-snug">金额不在此展示，请点击「生成报价清单」在明细单底部查看总计</span>
                    </div>
                  </div>
                  <div className="flex gap-4">
                    <button onClick={() => setPricing(prev => ({ ...prev, standardSelected: {} }))} className="px-6 py-4 bg-white/5 hover:bg-white/10 text-gray-400 rounded-2xl font-bold">
                      清空已选
                    </button>
                    <button onClick={() => setShowReport(true)} className="px-12 py-4 bg-indigo-600 hover:bg-indigo-500 text-white rounded-2xl font-black text-lg shadow-xl shadow-indigo-600/40 transform active:scale-95 transition-all">
                      生成报价清单
                    </button>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'admin' && (
              <div className="space-y-8 pb-20">
                {/* Admin Sub-tabs Navigation */}
                <div className="flex p-1 bg-white/5 rounded-2xl w-fit">
                  <button
                    onClick={() => setAdminSubTab('services')}
                    className={`px-6 py-2.5 rounded-xl text-sm font-bold transition-all ${adminSubTab === 'services' ? 'bg-indigo-600 text-white shadow-lg' : 'text-gray-400 hover:text-white'
                      }`}
                  >
                    服务原子库
                  </button>
                  <button
                    onClick={() => setAdminSubTab('products')}
                    className={`px-6 py-2.5 rounded-xl text-sm font-bold transition-all ${adminSubTab === 'products' ? 'bg-purple-600 text-white shadow-lg' : 'text-gray-400 hover:text-white'
                      }`}
                  >
                    标准产品库
                  </button>
                  <button
                    onClick={() => setAdminSubTab('coeffs')}
                    className={`px-6 py-2.5 rounded-xl text-sm font-bold transition-all ${adminSubTab === 'coeffs' ? 'bg-emerald-600 text-white shadow-lg' : 'text-gray-400 hover:text-white'
                      }`}
                  >
                    精算参数矩阵
                  </button>
                  {isAdmin && (
                    <button
                      onClick={() => setAdminSubTab('config')}
                      className={`px-6 py-2.5 rounded-xl text-sm font-bold transition-all ${adminSubTab === 'config' ? 'bg-orange-600 text-white shadow-lg' : 'text-gray-400 hover:text-white'
                        }`}
                    >
                      分类配置维护
                    </button>
                  )}
                  {isAdmin && (
                    <button
                      onClick={() => setAdminSubTab('approval')}
                      className={`px-6 py-2.5 rounded-xl text-sm font-bold transition-all ${adminSubTab === 'approval' ? 'bg-cyan-600 text-white shadow-lg' : 'text-gray-400 hover:text-white'
                        }`}
                    >
                      用户审核
                    </button>
                  )}
                </div>

                {/* Service Elements Master Table */}
                {adminSubTab === 'services' && (
                  <section className="glass-panel rounded-3xl p-8 border-white/5 shadow-2xl animate-in fade-in slide-in-from-bottom-4 duration-500">
                    <div className="flex justify-between items-center mb-8">
                      <div>
                        <h3 className="text-2xl font-black flex items-center gap-3 tracking-tight text-white">
                          <Layers className="text-indigo-400" size={24} />
                          服务原子库管理
                        </h3>
                        <p className="text-gray-500 text-xs font-bold uppercase tracking-widest mt-1">Master Service Repository</p>
                      </div>
                      <div className="flex gap-4">
                        <button
                          onClick={() => setEditingService({ id: 0, name: '', category: '紧急救援', base_price: 0, status: ItemStatus.ACTIVE })}
                          className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold flex items-center gap-2"
                        >
                          <Plus size={14} /> 新增服务元素
                        </button>
                        <button
                          onClick={() => exportToCSV(masterData.service_elements.map(s => ({
                            id: s.id,
                            name: s.name,
                            category: s.category,
                            base_price: s.base_price,
                            occurrence_rate: formatNum(s.occurrenceRate || 1.0),
                            status: s.status,
                            description: s.description || ''
                          })), 'service_elements')}
                          className="px-4 py-2 bg-white/5 hover:bg-white/10 text-gray-300 rounded-xl text-xs font-bold flex items-center gap-2 border border-white/10"
                        >
                          <Download size={14} /> 导出全量
                        </button>
                      </div>
                    </div>

                    <div className="mb-6 relative">
                      <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500" size={16} />
                      <input
                        type="text"
                        placeholder="搜索服务名称或ID..."
                        value={adminServiceSearch}
                        onChange={e => setAdminServiceSearch(e.target.value)}
                        className="w-full bg-white/5 border border-white/10 rounded-xl py-3 pl-12 pr-4 text-white text-sm focus:outline-none focus:ring-1 focus:ring-indigo-500"
                      />
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-white/5 text-[10px] font-black uppercase tracking-widest text-gray-500">
                            <th className="py-4 px-2">ID</th>
                            <th className="py-4 px-2">服务名称</th>
                            <th className="py-4 px-2">类型</th>
                            <th className="py-4 px-2">分类</th>
                            <th className="py-4 px-2 text-center">基础成本 (CNY)</th>
                            <th className="py-4 px-2 text-center">默认发生率</th>
                            <th className="py-4 px-2">状态</th>
                            <th className="py-4 px-2 text-right">管理操作</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5 text-white">
                          {masterData.service_elements
                            .slice()
                            .sort((a, b) => (Number(b.sortOrder) || 0) - (Number(a.sortOrder) || 0))
                            .filter(item => {
                              const statusText = item.status === 'active' ? '已激活' : '待激活';
                              return item.name.includes(adminServiceSearch) ||
                                item.id.toString().includes(adminServiceSearch) ||
                                statusText.includes(adminServiceSearch); // Add status search
                            })
                            .map(item => {
                              const isComplete = isServiceComplete(item);
                              const effectiveStatus = isComplete ? item.status : 'pending_activation';
                              const statusColor = effectiveStatus === 'active' ? 'bg-green-500/10 text-green-400' : 'bg-gray-500/10 text-gray-400';

                              return (
                                <tr key={item.id} className="text-sm hover:bg-white/[0.02] transition-colors group">
                                  <td className="py-4 px-2 font-mono text-gray-600">{item.id}</td>
                                  <td className="py-4 px-2 font-bold">{item.name}</td>
                                  <td className="py-4 px-2">
                                    <span className="px-2 py-1 rounded text-[9px] font-bold uppercase bg-blue-500/10 text-blue-400 border border-blue-500/20">
                                      定制化
                                    </span>
                                  </td>
                                  <td className="py-4 px-2">
                                    <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${item.category === '紧急救援' ? 'bg-red-500/10 text-red-400' : 'bg-emerald-500/10 text-emerald-400'
                                      }`}>
                                      {item.category}
                                    </span>
                                  </td>
                                  <td className="py-4 px-2 font-mono text-center">¥{item.base_price.toFixed(2)}</td>
                                  <td className="py-4 px-2 font-mono text-center text-indigo-400">{formatNum(item.occurrenceRate || 1.0)}</td>
                                  <td className="py-4 px-2">
                                    <span className={`px-2 py-1 rounded text-[10px] font-bold uppercase ${statusColor}`}>
                                      {effectiveStatus === 'active' ? '已激活' : '待激活'}
                                    </span>
                                  </td>
                                  <td className="py-4 px-2 text-right">
                                    <div className="flex justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                      <button
                                        onClick={() => setEditingService(item)}
                                        className="p-2 text-gray-400 hover:text-white bg-white/5 rounded-lg"
                                      >
                                        <Edit3 size={14} />
                                      </button>
                                      <button
                                        onClick={() => deleteServiceElement(item.id)}
                                        className="p-2 text-red-400 hover:bg-red-500/10 rounded-lg"
                                      >
                                        <Trash2 size={14} />
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              )
                            })}
                        </tbody>
                      </table>
                    </div>
                  </section>
                )}

                {/* Standard Products Management Table */}
                {adminSubTab === 'products' && (
                  <section className="glass-panel rounded-3xl p-8 border-white/5 shadow-2xl animate-in fade-in slide-in-from-bottom-4 duration-500">
                    <div className="flex justify-between items-center mb-8">
                      <div>
                        <h3 className="text-2xl font-black flex items-center gap-3 tracking-tight text-white">
                          <Package className="text-purple-400" size={24} />
                          标准产品库管理
                        </h3>
                        <p className="text-gray-500 text-xs font-bold uppercase tracking-widest mt-1">Standard Products Repository</p>
                      </div>
                      <div className="flex gap-4">
                        <button
                          onClick={() => setEditingProduct({ id: 0, name: '', category: '', pricing_mode: 'fixed', pricing_rules: { options: [] }, status: ItemStatus.PENDING })}
                          className="px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-xs font-bold flex items-center gap-2"
                        >
                          <Plus size={14} /> 新增标准产品
                        </button>
                        <button
                          onClick={() => exportToCSV(masterData.standard_products.map(p => ({
                            id: p.id,
                            name: p.name,
                            category: p.category,
                            strategy: p.strategy,
                            project_type: p.project_type,
                            business_type: p.business_type,
                            product_function: p.product_function,
                            product_attribute: p.product_attribute,
                            pricing_mode: p.pricing_mode,
                            occurrence_rate: formatNum(p.occurrenceRate || 1.0),
                            status: p.status,
                            description: p.description,
                            price_details: p.pricing_rules?.options?.map(o => `[${o.variant || o.channel || 'Standard'}]: ¥${o.price}`).join(' | ') || 'N/A'
                          })), 'standard_products')}
                          className="px-4 py-2 bg-white/5 hover:bg-white/10 text-gray-300 rounded-xl text-xs font-bold flex items-center gap-2 border border-white/10"
                        >
                          <Download size={14} /> 导出全量
                        </button>
                      </div>
                    </div>

                    <div className="mb-6 relative">
                      <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500" size={16} />
                      <input
                        type="text"
                        placeholder="搜索标准产品名称或ID..."
                        value={adminProductSearch}
                        onChange={e => setAdminProductSearch(e.target.value)}
                        className="w-full bg-white/5 border border-white/10 rounded-xl py-3 pl-12 pr-4 text-white text-sm focus:outline-none focus:ring-1 focus:ring-purple-500"
                      />
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-white/5 text-[10px] font-black uppercase tracking-widest text-gray-500">
                            <th className="py-4 px-2">ID</th>
                            <th className="py-4 px-2">产品名称</th>
                            <th className="py-4 px-2">类型</th>
                            <th className="py-4 px-2">分类</th>
                            <th className="py-4 px-2">定价模式</th>
                            <th className="py-4 px-2 text-center">默认发生率</th>
                            <th className="py-4 px-2">状态</th>
                            <th className="py-4 px-2 text-right">管理操作</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5 text-white">
                          {masterData.standard_products
                            .slice()
                            .sort((a, b) => (Number(b.sortOrder) || 0) - (Number(a.sortOrder) || 0))
                            .filter(product => {
                              const statusText = product.status === 'active' ? '已激活' : '待激活';
                              return product.name.includes(adminProductSearch) ||
                                product.id.toString().includes(adminProductSearch) ||
                                statusText.includes(adminProductSearch);
                            })
                            .map(product => {
                              const isComplete = isProductComplete(product);
                              const effectiveStatus = isComplete ? product.status : 'pending_activation';
                              const statusColor = effectiveStatus === 'active' ? 'bg-green-500/10 text-green-400' : 'bg-gray-500/10 text-gray-400';

                              return (
                                <tr key={product.id} className="text-sm hover:bg-white/[0.02] transition-colors group">
                                  <td className="py-4 px-2 font-mono text-gray-600">{product.id}</td>
                                  <td className="py-4 px-2 font-bold">{product.name}</td>
                                  <td className="py-4 px-2">
                                    <span className="px-2 py-1 rounded text-[9px] font-bold uppercase bg-purple-500/10 text-purple-400 border border-purple-500/20">
                                      标准化
                                    </span>
                                  </td>
                                  <td className="py-4 px-2">
                                    {product.category && (
                                      <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase bg-emerald-500/10 text-emerald-400">
                                        {product.category}
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-4 px-2">
                                    <span className={`px-2 py-1 rounded text-[9px] font-bold uppercase ${product.pricing_mode === 'rental' ? 'bg-blue-500/10 text-blue-400' :
                                      product.pricing_mode === 'sales' ? 'bg-green-500/10 text-green-400' :
                                        product.pricing_mode === 'service' ? 'bg-yellow-500/10 text-yellow-400' :
                                          'bg-gray-500/10 text-gray-400'
                                      }`}>
                                      {product.pricing_mode}
                                    </span>
                                  </td>
                                  <td className="py-4 px-2 font-mono text-center text-purple-400">{(product.occurrenceRate || 1.0).toFixed(4)}</td>
                                  <td className="py-4 px-2">
                                    <span className={`px-2 py-1 rounded text-[9px] font-bold uppercase ${statusColor}`}>
                                      {effectiveStatus === 'active' ? '已激活' : '待激活'}
                                    </span>
                                  </td>
                                  <td className="py-4 px-2 text-right">
                                    <div className="flex justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                      <button
                                        onClick={() => setEditingProduct(product)}
                                        className="p-2 text-gray-400 hover:text-white bg-white/5 rounded-lg"
                                      >
                                        <Edit3 size={14} />
                                      </button>
                                      <button
                                        onClick={() => deleteStandardProduct(product.id)}
                                        className="p-2 text-red-400 hover:bg-red-500/10 rounded-lg"
                                      >
                                        <Trash2 size={14} />
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              )
                            })}
                        </tbody>
                      </table>
                    </div>
                  </section>
                )}

                {/* Actuarial Coefficients Grid */}
                {/* Actuarial Coefficients Grid */}
                {adminSubTab === 'coeffs' && (
                  <section className="grid grid-cols-3 gap-6 animate-in fade-in slide-in-from-bottom-4 duration-500 pb-20 mt-4">
                    {['age', 'scale', 'channel', 'duration'].map(type => (
                      <div key={type} className="glass-panel p-6 shadow-2xl border-white/5 flex flex-col h-[600px] relative overflow-hidden group/panel rounded-3xl">
                        {/* Decorative gradient blob */}
                        <div className={`absolute -top-10 -right-10 w-32 h-32 rounded-full blur-3xl transition-all duration-700 pointer-events-none ${type === 'age' ? 'bg-emerald-500/10 group-hover/panel:bg-emerald-500/20' : type === 'scale' ? 'bg-blue-500/10 group-hover/panel:bg-blue-500/20' : 'bg-purple-500/10 group-hover/panel:bg-purple-500/20'}`} />

                        <div className="flex justify-between items-center mb-6 relative z-10">
                          <h3 className="text-xl font-black text-white flex items-center gap-3">
                            <div className={`p-2 rounded-lg ${type === 'age' ? 'bg-emerald-500/20 text-emerald-400' : type === 'scale' ? 'bg-blue-500/20 text-blue-400' : 'bg-purple-500/20 text-purple-400'}`}>
                              <Settings size={20} />
                            </div>
                            {type === 'age' ? '年龄系数' : type === 'scale' ? '规模系数' : type === 'channel' ? '渠道系数' : '服务期限系数'}
                          </h3>
                          <button
                            onClick={() => setEditingCoeff({ id: 0, type: type as any, label: '', value: 1.0, sort_order: 0 })}
                            className="px-3 py-1.5 bg-white/5 hover:bg-white/10 rounded-lg text-xs font-bold text-gray-400 hover:text-white flex items-center gap-1 transition-all"
                          >
                            <Plus size={12} /> 添加
                          </button>
                        </div>

                        <div className="flex-1 overflow-y-auto custom-scrollbar space-y-3 relative z-10 pr-2">
                          {masterData.coefficients.filter(c => c.type === type).sort((a, b) => a.sort_order - b.sort_order).map(c => (
                            <div key={c.id} className="flex justify-between items-center p-4 bg-black/20 hover:bg-white/5 rounded-xl border border-white/5 group transition-all duration-300">
                              <span className="font-bold text-gray-300 group-hover:text-white">{c.label}</span>
                              <div className="flex items-center gap-3">
                                <span className={`font-mono px-3 py-1 rounded-lg text-sm font-bold ${type === 'age' ? 'text-emerald-400 bg-emerald-400/10' : type === 'scale' ? 'text-blue-400 bg-blue-400/10' : 'text-purple-400 bg-purple-400/10'}`}>
                                  x{c.value}
                                </span>
                                <button
                                  onClick={() => setEditingCoeff(c)}
                                  className="p-2 text-gray-500 hover:text-white bg-white/5 hover:bg-white/10 rounded-lg opacity-0 group-hover:opacity-100 transition-all scale-90 group-hover:scale-100"
                                >
                                  <Edit3 size={14} />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </section>
                )}

                {/* User Approval Panel - Only for admins */}
                {adminSubTab === 'approval' && isAdmin && (
                  <UserApproval />
                )}
                {adminSubTab === 'approval' && !isAdmin && (
                  <div className="p-6 text-center text-gray-400">
                    <AlertCircle className="w-12 h-12 mx-auto mb-4 opacity-50" />
                    <p>您没有权限访问此页面</p>
                  </div>
                )}

                {/* Classification Config Panel */}
                {adminSubTab === 'config' && (
                  <div className="grid grid-cols-3 gap-6 animate-in fade-in slide-in-from-bottom-4 pt-4 pb-20">
                    <ConfigColumn
                      title="战略 (Strategy)"
                      items={masterData.classifications?.strategies || []}
                      onAdd={(val) => setMasterData(prev => ({ ...prev, classifications: { ...prev.classifications, strategies: [...(prev.classifications.strategies || []), val].sort() } }))}
                      onDelete={(val) => handleSafeDelete(val, 'strategies', 'strategy')}
                    />
                    <ConfigColumn
                      title="项目类型 (Project)"
                      items={masterData.classifications?.projectTypes || []}
                      onAdd={(val) => setMasterData(prev => ({ ...prev, classifications: { ...prev.classifications, projectTypes: [...(prev.classifications.projectTypes || []), val].sort() } }))}
                      onDelete={(val) => handleSafeDelete(val, 'projectTypes', 'project_type')}
                    />
                    <ConfigColumn
                      title="业务类型 (Business)"
                      items={masterData.classifications?.businessTypes || []}
                      onAdd={(val) => setMasterData(prev => ({ ...prev, classifications: { ...prev.classifications, businessTypes: [...(prev.classifications.businessTypes || []), val].sort() } }))}
                      onDelete={(val) => handleSafeDelete(val, 'businessTypes', 'business_type')}
                    />
                    <ConfigColumn
                      title="产品功能 (Function)"
                      items={masterData.classifications?.productFunctions || []}
                      onAdd={(val) => setMasterData(prev => ({ ...prev, classifications: { ...prev.classifications, productFunctions: [...(prev.classifications.productFunctions || []), val].sort() } }))}
                      onDelete={(val) => handleSafeDelete(val, 'productFunctions', 'product_function')}
                    />
                    <ConfigColumn
                      title="产品属性 (Attribute)"
                      items={masterData.classifications?.productAttributes || []}
                      onAdd={(val) => setMasterData(prev => ({ ...prev, classifications: { ...prev.classifications, productAttributes: [...(prev.classifications.productAttributes || []), val].sort() } }))}
                      onDelete={(val) => handleSafeDelete(val, 'productAttributes', 'product_attribute')}
                    />
                  </div>
                )}
              </div>
            )}

            {/* --- Quotation Report Modal (Interactive Calculator) --- */}
            {showReport && (
              <div className="fixed inset-0 z-50 flex items-center justify-center p-8 bg-black/95 backdrop-blur-2xl animate-in fade-in">
                <div className="bg-white text-slate-900 w-full max-w-6xl rounded-none shadow-2xl flex flex-col max-h-[90vh] overflow-hidden relative border-[12px] border-white">
                  {/* Report Header */}
                  <div className="p-10 border-b-2 border-slate-100 flex justify-between items-start no-print">
                    <div className="flex-1 mr-10">
                      <div className="flex items-center gap-3 mb-6">
                        <div className="w-12 h-12 bg-indigo-600 rounded flex items-center justify-center text-white">
                          <Layers size={30} />
                        </div>
                        <h1 className="text-3xl font-black tracking-tighter uppercase text-slate-900">Quotation System</h1>
                      </div>
                      <div className="relative group">
                        <label className="text-[10px] font-black text-indigo-600 uppercase tracking-widest block mb-2">项目名称 (点击编辑)</label>
                        <input
                          type="text"
                          value={projectName}
                          onChange={(e) => setProjectName(e.target.value)}
                          className="text-2xl font-black w-full border-b-2 border-transparent hover:border-slate-200 focus:border-indigo-500 focus:outline-none bg-transparent py-1 transition-all"
                        />
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-1">报价单号</div>
                      <div className="text-xl font-mono font-bold tracking-tight">QT-{Date.now().toString().slice(-8)}</div>
                      <div className="mt-2 text-xs text-slate-500">{new Date().toLocaleString()}</div>
                    </div>
                  </div>

                  {/* Print Only Header (Simplified) */}
                  <div className="hidden print:block p-10 border-b-2 border-slate-200">
                    <div className="flex justify-between items-end">
                      <div>
                        <h1 className="text-2xl font-black uppercase">{projectName}</h1>
                        <p className="text-slate-500 text-xs mt-1">报价编号: QT-{Date.now().toString().slice(-8)}</p>
                      </div>
                      <p className="text-slate-400 text-xs">{new Date().toLocaleDateString()}</p>
                    </div>
                  </div>

                  {/* Report Body / Table Editor */}
                  <div className="flex-1 overflow-y-auto p-10 custom-scrollbar-light">
                    <div className="mb-10">
                      <div className="flex items-center justify-between mb-8 border-b-2 border-indigo-600 pb-2">
                        <h3 className="text-sm font-black text-indigo-600 uppercase tracking-widest flex items-center gap-2">
                          <FileText size={16} /> 报价明细
                        </h3>
                        {isAdmin && (
                          <span className="text-[10px] font-bold text-slate-400 italic no-print">* 可调整数量/单位与发生率；金额以底部总计为准</span>
                        )}
                        {!isAdmin && (
                          <span className="text-[10px] font-bold text-slate-400 italic no-print">* 可调整数量/单位；金额以底部总计为准</span>
                        )}
                      </div>

                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b-2 border-slate-200 text-[10px] font-black uppercase text-slate-400">
                            <th className="py-4 text-left">项目名称与描述</th>
                            <th className="py-4 text-center">规格/推演详情</th>
                            <th className="py-4 text-center w-24">数量/单位</th>
                            {isAdmin && <th className="py-4 text-center w-32">发生率</th>}
                            <th className="py-4 text-right w-32">单项执行额</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {reportItems.map((item) => (
                            <tr key={item.id} className="group hover:bg-slate-50/50 transition-colors">
                              <td className="py-6">
                                <div className="font-bold text-slate-800 text-base">{item.name}</div>
                                {'variant' in item && <div className="text-[10px] text-slate-500 mt-1 uppercase font-bold tracking-wider">{item.variant}</div>}
                              </td>
                              <td className="py-6 text-center">
                                {'age' in item ? (
                                  isAdmin ? (
                                    <div className="text-[10px] text-slate-500 font-mono bg-slate-100 py-1 px-2 rounded inline-block">
                                      A:{item.age} | S:{item.scale} | C:{item.channel}
                                    </div>
                                  ) : (
                                    <span className="text-sm text-slate-400 font-bold">/</span>
                                  )
                                ) : 'variant' in item && item.variant ? (
                                  <div className="text-[10px] text-slate-600 font-mono bg-slate-100 py-1 px-2 rounded inline-block max-w-[min(100%,280px)] text-center">
                                    {String(item.variant)}
                                  </div>
                                ) : (
                                  <span className="text-xs text-slate-400">标准产品规格</span>
                                )}
                              </td>
                              <td className="py-6 text-center">
                                <input
                                  type="number"
                                  className="w-full text-center bg-transparent border-b border-transparent group-hover:border-slate-300 focus:border-indigo-500 focus:outline-none font-bold text-slate-600 p-1 no-print"
                                  value={item.quantity}
                                  onChange={(e) => updateReportItem(item.id, 'quantity', e.target.value)}
                                />
                                <span className="hidden print:inline font-bold">{item.quantity}</span>
                              </td>
                              {isAdmin && (
                                <td className="py-6 text-center">
                                  <input
                                    type="number"
                                    step="0.0001"
                                    className="w-full text-center bg-transparent border-b border-transparent group-hover:border-slate-300 focus:border-indigo-500 focus:outline-none font-bold text-slate-600 p-1 no-print"
                                    value={item.occurrenceRate}
                                    onChange={(e) => updateReportItem(item.id, 'occurrenceRate', e.target.value)}
                                  />
                                  <span className="hidden print:inline font-bold">{item.occurrenceRate}</span>
                                </td>
                              )}
                              <td className="py-6 text-right font-mono font-bold text-slate-900">
                                ¥{Number(item.subtotal).toFixed(2)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div className="grid grid-cols-2 gap-12 border-t-4 border-slate-900 pt-10">
                      <div>
                        <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-4">精算备注 Actuarial Note</h4>
                        <p className="text-xs text-slate-500 leading-relaxed italic border-l-4 border-slate-100 pl-4">
                          1. 本报价基于交互式计算模型生成。已选项目包含{'custom' === activeTab ? '定制化精算推演' : '标准化产品SKU'}。<br />
                          2. 可对数量/发生率等进行调整；明细不展示分项金额，应付总计以本页底部为准，最终结算以合同签署为准。<br />
                          3. 本单据有效期：{new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toLocaleDateString()}
                        </p>
                      </div>
                      <div className="bg-slate-50 p-10 rounded-xl flex flex-col items-end shadow-inner">
                        <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 tracking-tighter">应付总计 Total Due (CNY)</span>
                        <span className="text-4xl font-black text-slate-900 tracking-tighter">¥{reportTotal}</span>
                        <div className="mt-6 flex gap-3">
                          <span className="px-3 py-1.5 bg-indigo-600 text-white text-[10px] font-black rounded uppercase tracking-widest">Verified Logic</span>
                          <span className="px-3 py-1.5 bg-slate-900 text-white text-[10px] font-black rounded uppercase tracking-widest">Digital Sign</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Action Bar Overlay */}
                  <div className="p-8 bg-slate-50 border-t border-slate-100 flex justify-between items-center no-print">
                    <button
                      onClick={() => setShowReport(false)}
                      className="flex items-center gap-2 text-slate-400 hover:text-slate-900 font-bold text-sm transition-colors"
                    >
                      <X size={20} /> 放弃并返回
                    </button>
                    <div className="flex gap-4">
                      <button
                        type="button"
                        onClick={exportQuotationReport}
                        className="px-6 py-4 bg-slate-200 text-slate-700 rounded-2xl font-bold flex items-center gap-2 hover:bg-slate-300 transition-all"
                      >
                        <Download size={18} /> 导出为 EXCEL
                      </button>
                      <button
                        onClick={() => window.print()}
                        className="px-12 py-4 bg-indigo-600 text-white rounded-2xl font-black flex items-center gap-2 hover:bg-indigo-700 shadow-2xl shadow-indigo-600/30 transition-all transform active:scale-95"
                      >
                        <Printer size={20} /> 立即打印报价单
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* --- AI Analysis Modal --- */}
            {aiAnalysis && (
              <div className="fixed inset-0 z-[60] flex items-center justify-center p-8 bg-black/80 backdrop-blur-md animate-in zoom-in-95 duration-300">
                <div className="glass-panel w-full max-w-2xl rounded-3xl p-10 relative border-indigo-500/30 shadow-[0_0_100px_rgba(79,70,229,0.2)]">
                  <button onClick={() => setAiAnalysis('')} className="absolute right-6 top-6 p-2 text-gray-400 hover:bg-white/5 rounded-xl transition-all">
                    <X size={24} />
                  </button>

                  <div className="flex items-center gap-4 mb-8">
                    <div className="w-16 h-16 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-2xl flex items-center justify-center shadow-2xl">
                      <BrainCircuit className="text-white" size={32} />
                    </div>
                    <div>
                      <h3 className="text-3xl font-black tracking-tight text-white">AI 洞察分析</h3>
                      <p className="text-indigo-400 text-xs font-bold uppercase tracking-widest">System generated logic verification</p>
                    </div>
                  </div>

                  <div className="bg-white/5 border border-white/5 rounded-2xl p-6 mb-8 text-gray-200 leading-relaxed whitespace-pre-wrap max-h-[400px] overflow-y-auto custom-scrollbar">
                    {aiAnalysis}
                  </div>

                  <div className="flex justify-end">
                    <button
                      onClick={() => setAiAnalysis('')}
                      className="px-10 py-4 bg-indigo-600 text-white font-black rounded-2xl hover:bg-indigo-500 transition-all shadow-xl shadow-indigo-600/30"
                    >
                      完成审查
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Admin Modals remain the same but use state from main scope */}
            {editingService && (
              <div className="fixed inset-0 z-[100] flex items-center justify-center p-8 bg-black/80 backdrop-blur-md animate-in fade-in zoom-in-95">
                <div className="glass-panel w-full max-w-lg rounded-3xl p-8 border-indigo-500/30 shadow-2xl">
                  <h3 className="text-2xl font-black mb-6 flex items-center gap-3 text-white">
                    <Layers className="text-indigo-400" size={24} />
                    {editingService.id === 0 ? '新增服务原子' : '编辑服务原子'}
                  </h3>
                  <form onSubmit={saveServiceElement} className="space-y-5">
                    <div>
                      <label className="text-xs font-bold text-gray-500 uppercase tracking-widest block mb-2">服务名称</label>
                      <input
                        type="text"
                        required
                        value={editingService.name}
                        onChange={e => setEditingService({ ...editingService, name: e.target.value })}
                        className="w-full bg-black/40 border border-white/10 rounded-xl p-3 text-white text-sm outline-none focus:ring-1 focus:ring-indigo-500"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-bold text-gray-500 uppercase tracking-widest block mb-2">描述（可选）</label>
                      <textarea
                        value={editingService.description || ''}
                        onChange={e => setEditingService({ ...editingService, description: e.target.value })}
                        rows={3}
                        className="w-full bg-black/40 border border-white/10 rounded-xl p-3 text-white text-sm outline-none focus:ring-1 focus:ring-indigo-500"
                        placeholder="简要描述该服务的内容和适用范围..."
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="text-xs font-bold text-gray-500 uppercase tracking-widest block mb-2">分类</label>
                        <select
                          value={editingService.category}
                          onChange={e => setEditingService({ ...editingService, category: e.target.value })}
                          className="w-full bg-black/40 border border-white/10 rounded-xl p-3 text-white text-sm outline-none"
                        >
                          <option value="紧急救援">紧急救援</option>
                          <option value="健康管理">健康管理</option>
                          <option value="健康咨询">健康咨询</option>
                        </select>
                      </div>
                      <div>
                        <label className="text-xs font-bold text-gray-500 uppercase tracking-widest block mb-2">基础成本</label>
                        <input
                          type="number"
                          required
                          value={editingService.base_price}
                          onChange={e => setEditingService({ ...editingService, base_price: Number(e.target.value) })}
                          className="w-full bg-black/40 border border-white/10 rounded-xl p-3 text-white text-sm outline-none focus:ring-1 focus:ring-indigo-500"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-bold text-gray-500 uppercase tracking-widest block mb-2">默认发生率</label>
                        <input
                          type="text"
                          required
                          value={formatNum(editingService.occurrenceRate)}
                          placeholder="1.0"
                          onChange={e => {
                            const val = e.target.value;
                            if (val === '' || /^[0-9]*\.?[0-9]*$/.test(val)) {
                              setEditingService({ ...editingService, occurrenceRate: val });
                            }
                          }}
                          className="w-full bg-black/40 border border-white/10 rounded-xl p-3 text-white text-sm outline-none focus:ring-1 focus:ring-indigo-500"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-bold text-gray-500 uppercase tracking-widest block mb-2">排序权重</label>
                        <input
                          type="number"
                          value={editingService.sortOrder ?? ''}
                          onChange={e => setEditingService({ ...editingService, sortOrder: e.target.value === '' ? 0 : Number(e.target.value) })}
                          className="w-full bg-black/40 border border-white/10 rounded-xl p-3 text-white text-sm outline-none focus:ring-1 focus:ring-indigo-500"
                          placeholder="数字越大越靠前"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="text-xs font-bold text-gray-500 uppercase tracking-widest block mb-2">状态</label>
                      <select
                        value={editingService.status}
                        onChange={e => setEditingService({ ...editingService, status: e.target.value as ItemStatus })}
                        className="w-full bg-black/40 border border-white/10 rounded-xl p-3 text-white text-sm outline-none"
                      >
                        <option value="active">已激活 (Active)</option>
                        <option value="pending_activation">待激活 (Pending)</option>
                      </select>
                    </div>

                    <div className="flex justify-end gap-3 pt-6">
                      <button type="button" onClick={() => setEditingService(null)} className="px-6 py-2.5 bg-white/5 text-gray-400 rounded-xl font-bold hover:bg-white/10 transition-all">取消</button>
                      <button type="submit" className="px-8 py-2.5 bg-indigo-600 text-white rounded-xl font-bold shadow-lg shadow-indigo-600/20 hover:bg-indigo-500 transition-all">保存变更</button>
                    </div>
                  </form>
                </div>
              </div>
            )}

            {/* Standard Product Editor Modal */}
            {editingProduct && (
              <div className="fixed inset-0 z-[100] flex items-center justify-center p-8 bg-black/80 backdrop-blur-md animate-in fade-in zoom-in-95">
                <div className="glass-panel w-full max-w-2xl rounded-3xl p-8 border-purple-500/30 shadow-2xl max-h-[90vh] overflow-y-auto no-scrollbar">
                  <h3 className="text-2xl font-black mb-6 flex items-center gap-3 text-white">
                    <Package className="text-purple-400" size={24} />
                    {editingProduct.id === 0 ? '新增标准产品' : '编辑标准产品'}
                  </h3>
                  <form onSubmit={saveStandardProduct} className="space-y-6">
                    <div className="grid grid-cols-2 gap-6">
                      <div>
                        <label className="text-xs font-bold text-gray-500 uppercase tracking-widest block mb-2">产品名称</label>
                        <input
                          type="text"
                          required
                          value={editingProduct.name}
                          onChange={e => setEditingProduct({ ...editingProduct, name: e.target.value })}
                          className="w-full bg-black/40 border border-white/10 rounded-xl p-3 text-white text-sm outline-none focus:ring-1 focus:ring-purple-500"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-bold text-gray-500 uppercase tracking-widest block mb-2">分类</label>
                        <input
                          type="text"
                          value={editingProduct.category || ''}
                          onChange={e => setEditingProduct({ ...editingProduct, category: e.target.value })}
                          className="w-full bg-black/40 border border-white/10 rounded-xl p-3 text-white text-sm outline-none focus:ring-1 focus:ring-purple-500"
                          placeholder="e.g. 健康检测"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-bold text-gray-500 uppercase tracking-widest block mb-2">默认发生率</label>
                        <input
                          type="text"
                          required
                          value={formatNum(editingProduct.occurrenceRate)}
                          placeholder="1.0"
                          onChange={e => {
                            const val = e.target.value;
                            if (val === '' || /^[0-9]*\.?[0-9]*$/.test(val)) {
                              setEditingProduct({ ...editingProduct, occurrenceRate: val });
                            }
                          }}
                          className="w-full bg-black/40 border border-white/10 rounded-xl p-3 text-white text-sm outline-none focus:ring-1 focus:ring-purple-500"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-bold text-gray-500 uppercase tracking-widest block mb-2">排序权重</label>
                        <input
                          type="number"
                          value={editingProduct.sortOrder ?? ''}
                          onChange={e => setEditingProduct({ ...editingProduct, sortOrder: e.target.value === '' ? 0 : Number(e.target.value) })}
                          className="w-full bg-black/40 border border-white/10 rounded-xl p-3 text-white text-sm outline-none focus:ring-1 focus:ring-purple-500"
                          placeholder="数字越大越靠前"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="text-xs font-bold text-gray-500 uppercase tracking-widest block mb-2">产品描述</label>
                      <textarea
                        value={editingProduct.description || ''}
                        onChange={e => setEditingProduct({ ...editingProduct, description: e.target.value })}
                        className="w-full bg-black/40 border border-white/10 rounded-xl p-3 text-white text-sm outline-none focus:ring-1 focus:ring-purple-500 h-20 resize-none"
                        placeholder="输入产品简要描述..."
                      />
                    </div>

                    <div>
                      <label className="text-xs font-bold text-gray-500 uppercase tracking-widest block mb-2">定价模式</label>
                      <select
                        value={editingProduct.pricing_mode}
                        onChange={e => setEditingProduct({ ...editingProduct, pricing_mode: e.target.value as any })}
                        className="w-full bg-black/40 border border-white/10 rounded-xl p-3 text-white text-sm outline-none focus:ring-1 focus:ring-purple-500"
                      >
                        <option value="fixed">固定一口价 (Fixed)</option>
                        <option value="rental">租赁模式 (Rental)</option>
                        <option value="sales">阶梯销售 (Sales)</option>
                        <option value="service">按次服务 (Service)</option>
                      </select>
                    </div>

                    {/* Pricing Rules Visual Editor */}
                    <div className="bg-black/30 rounded-xl p-5 border border-white/5">
                      <label className="text-xs font-bold text-purple-400 uppercase tracking-widest block mb-4 flex justify-between">
                        <span>定价规则矩阵 ({editingProduct.pricing_mode})</span>
                        <button
                          type="button"
                          onClick={() => setEditingProduct({
                            ...editingProduct,
                            pricing_rules: {
                              ...editingProduct.pricing_rules,
                              options: [...(editingProduct.pricing_rules?.options || []), { price: 0 }]
                            }
                          })}
                          className="text-white hover:text-purple-300 flex items-center gap-1"
                        >
                          <Plus size={12} /> 添加规则
                        </button>
                      </label>

                      <div className="space-y-3">
                        {editingProduct.pricing_rules?.options.map((opt, idx) => (
                          <div key={idx} className="flex gap-2 items-center">
                            {/* Dynamic fields based on mode */}
                            {editingProduct.pricing_mode === 'rental' && (
                              <>
                                <input placeholder="型号 (如: 立式)" value={opt.variant || ''} onChange={e => {
                                  const newOpts = [...editingProduct.pricing_rules.options];
                                  newOpts[idx] = { ...opt, variant: e.target.value };
                                  setEditingProduct({ ...editingProduct, pricing_rules: { options: newOpts } });
                                }} className="flex-1 bg-white/5 border border-white/10 rounded-lg p-2 text-xs text-white" />
                                <input placeholder="周期 (如: 月)" value={opt.period || ''} onChange={e => {
                                  const newOpts = [...editingProduct.pricing_rules.options];
                                  newOpts[idx] = { ...opt, period: e.target.value };
                                  setEditingProduct({ ...editingProduct, pricing_rules: { options: newOpts } });
                                }} className="w-24 bg-white/5 border border-white/10 rounded-lg p-2 text-xs text-white" />
                              </>
                            )}

                            {editingProduct.pricing_mode === 'sales' && (
                              <input placeholder="数量区间 (如: 10-50台)" value={opt.quantity || ''} onChange={e => {
                                const newOpts = [...editingProduct.pricing_rules.options];
                                newOpts[idx] = { ...opt, quantity: e.target.value };
                                setEditingProduct({ ...editingProduct, pricing_rules: { options: newOpts } });
                              }} className="flex-1 bg-white/5 border border-white/10 rounded-lg p-2 text-xs text-white" />
                            )}

                            {/* Common Price Field */}
                            <div className="relative w-32">
                              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 text-xs">¥</span>
                              <input type="number" placeholder="价格" value={opt.price} onChange={e => {
                                const newOpts = [...editingProduct.pricing_rules.options];
                                newOpts[idx] = { ...opt, price: Number(e.target.value) };
                                setEditingProduct({ ...editingProduct, pricing_rules: { options: newOpts } });
                              }} className="w-full bg-white/5 border border-white/10 rounded-lg p-2 pl-6 text-xs text-white" />
                            </div>

                            <button type="button" onClick={() => {
                              const newOpts = editingProduct.pricing_rules.options.filter((_, i) => i !== idx);
                              setEditingProduct({ ...editingProduct, pricing_rules: { options: newOpts } });
                            }} className="p-2 text-red-400 hover:bg-red-500/10 rounded-lg">
                              <Trash2 size={14} />
                            </button>
                          </div>
                        ))}
                        {(!editingProduct.pricing_rules?.options || editingProduct.pricing_rules.options.length === 0) && (
                          <div className="text-center py-4 text-gray-600 text-xs italic">
                            暂无定价规则，请点击右上角添加
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4 mb-4">
                      <div>
                        <label className="text-xs font-bold text-gray-500 uppercase tracking-widest block mb-2">战略 (Strategy)</label>
                        <select
                          value={editingProduct.strategy || ''}
                          onChange={e => setEditingProduct({ ...editingProduct, strategy: e.target.value })}
                          className="w-full bg-black/40 border border-white/10 rounded-xl p-3 text-white text-sm outline-none focus:ring-1 focus:ring-purple-500"
                        >
                          <option value="">未选择</option>
                          {masterData.classifications?.strategies?.map(opt => (
                            <option key={opt} value={opt}>{opt}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="text-xs font-bold text-gray-500 uppercase tracking-widest block mb-2">项目类型 (Project Type)</label>
                        <select
                          value={editingProduct.project_type || ''}
                          onChange={e => setEditingProduct({ ...editingProduct, project_type: e.target.value })}
                          className="w-full bg-black/40 border border-white/10 rounded-xl p-3 text-white text-sm outline-none focus:ring-1 focus:ring-purple-500"
                        >
                          <option value="">未选择</option>
                          {masterData.classifications?.projectTypes?.map(opt => (
                            <option key={opt} value={opt}>{opt}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-4">
                      <div>
                        <label className="text-xs font-bold text-gray-500 uppercase tracking-widest block mb-2">业务类型</label>
                        <select
                          value={editingProduct.business_type || ''}
                          onChange={e => setEditingProduct({ ...editingProduct, business_type: e.target.value })}
                          className="w-full bg-black/40 border border-white/10 rounded-xl p-3 text-white text-sm outline-none focus:ring-1 focus:ring-purple-500"
                        >
                          <option value="">未选择</option>
                          {masterData.classifications?.businessTypes?.map(opt => (
                            <option key={opt} value={opt}>{opt}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="text-xs font-bold text-gray-500 uppercase tracking-widest block mb-2">产品功能</label>
                        <select
                          value={editingProduct.product_function || ''}
                          onChange={e => setEditingProduct({ ...editingProduct, product_function: e.target.value })}
                          className="w-full bg-black/40 border border-white/10 rounded-xl p-3 text-white text-sm outline-none focus:ring-1 focus:ring-purple-500"
                        >
                          <option value="">未选择</option>
                          {masterData.classifications?.productFunctions?.map(opt => (
                            <option key={opt} value={opt}>{opt}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="text-xs font-bold text-gray-500 uppercase tracking-widest block mb-2">产品属性</label>
                        <select
                          value={editingProduct.product_attribute || ''}
                          onChange={e => setEditingProduct({ ...editingProduct, product_attribute: e.target.value })}
                          className="w-full bg-black/40 border border-white/10 rounded-xl p-3 text-white text-sm outline-none focus:ring-1 focus:ring-purple-500"
                        >
                          <option value="">未选择</option>
                          {masterData.classifications?.productAttributes?.map(opt => (
                            <option key={opt} value={opt}>{opt}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="text-xs font-bold text-gray-500 uppercase tracking-widest block mb-2">状态</label>
                      <select
                        value={editingProduct.status}
                        onChange={e => setEditingProduct({ ...editingProduct, status: e.target.value as ItemStatus })}
                        className="w-full bg-black/40 border border-white/10 rounded-xl p-3 text-white text-sm outline-none"
                      >
                        <option value="active">已激活 (Active)</option>
                        <option value="pending_activation">待激活 (Pending)</option>
                      </select>
                    </div>

                    <div className="flex justify-end gap-3 pt-6">
                      <button type="button" onClick={() => setEditingProduct(null)} className="px-6 py-2.5 bg-white/5 text-gray-400 rounded-xl font-bold hover:bg-white/10 transition-all">取消</button>
                      <button type="submit" className="px-8 py-2.5 bg-purple-600 text-white rounded-xl font-bold shadow-lg shadow-purple-600/20 hover:bg-purple-500 transition-all">保存标准产品</button>
                    </div>
                  </form>
                </div>
              </div >
            )}

            {
              editingCoeff && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-8 bg-black/80 backdrop-blur-md animate-in fade-in zoom-in-95">
                  <div className="glass-panel w-full max-w-sm rounded-3xl p-8 border-indigo-500/30 shadow-2xl">
                    <h3 className="text-xl font-bold mb-6 flex items-center gap-3 text-white">
                      <Settings className="text-indigo-400" size={20} />
                      更新精算加权
                    </h3>
                    <form onSubmit={saveCoefficient} className="space-y-5">
                      <div>
                        <label className="text-xs font-bold text-gray-500 uppercase tracking-widest block mb-2">权重标签</label>
                        <input
                          type="text"
                          readOnly
                          value={editingCoeff.label}
                          className="w-full bg-black/20 border border-white/5 rounded-xl p-3 text-gray-400 text-sm outline-none"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-bold text-gray-500 uppercase tracking-widest block mb-2">数值系数 (Coefficient)</label>
                        <input
                          type="number"
                          step="0.01"
                          required
                          autoFocus
                          value={editingCoeff.value}
                          onChange={e => setEditingCoeff({ ...editingCoeff, value: e.target.value as any })}
                          className="w-full bg-black/40 border border-white/10 rounded-xl p-3 text-white text-sm outline-none focus:ring-1 focus:ring-indigo-500 font-mono"
                        />
                      </div>
                      <div className="flex justify-end gap-3 pt-4">
                        <button type="button" onClick={() => setEditingCoeff(null)} className="px-6 py-2 bg-white/5 text-gray-400 rounded-xl font-bold">取消</button>
                        <button type="submit" className="px-8 py-2 bg-indigo-600 text-white rounded-xl font-bold shadow-lg shadow-indigo-600/20">应用更新</button>
                      </div>
                    </form>
                  </div>
                </div>
              )
            }
          </>
        )}
      </main >

      <style dangerouslySetInnerHTML={{
        __html: `
        .custom-scrollbar::-webkit-scrollbar { width: 4px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.1); border-radius: 10px; }
        .custom-scrollbar-light::-webkit-scrollbar { width: 6px; }
        .custom-scrollbar-light::-webkit-scrollbar-thumb { background: #e2e8f0; border-radius: 10px; }
        .line-clamp-2 {
          display: -webkit-box;
          -webkit-line-clamp: 2;
          -webkit-box-orient: vertical;
          overflow: hidden;
        }
        @media print {
          .no-print { display: none !important; }
          body { background: white !important; }
          .glass-panel { border: none !important; background: white !important; }
          table input { border: none !important; background: transparent !important; color: black !important; }
          input[type=number]::-webkit-inner-spin-button, 
          input[type=number]::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0; }
        }
      `}} />
    </div >
  );
};

const NavItem = ({ active, icon, label, onClick }: { active: boolean, icon: any, label: string, onClick: () => void }) => (
  <button
    onClick={onClick}
    className={`w-full flex items-center gap-3 px-5 py-3.5 rounded-2xl transition-all duration-300 ${active ? 'bg-indigo-600 text-white shadow-xl shadow-indigo-600/20' : 'text-gray-500 hover:bg-white/5 hover:text-white'}`}
  >
    {icon}
    <span className="font-bold text-sm">{label}</span>
    {active && <ChevronRight className="ml-auto opacity-50" size={16} />}
  </button>
);

const ParamSelect = ({ label, options, onChange, isAdmin }: { label: string, options: any[], onChange: (v: number) => void, isAdmin: boolean }) => (
  <div>
    <label className="text-[10px] text-gray-500 font-bold uppercase mb-3 block tracking-widest">{label}</label>
    <select
      onChange={(e) => onChange(Number(e.target.value))}
      className="w-full bg-black/40 border border-white/10 rounded-2xl p-3.5 text-sm font-semibold text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/50 transition-all"
    >
      {options.map(o => (
        <option key={o.id} value={o.value}>{o.label} {isAdmin ? `(x${o.value})` : ''}</option>
      ))}
    </select>
  </div>
);

const ParamSlider = ({ label, value, min, max, step, onChange, suffix, showRawValue }: { label: string, value: number, min: number, max: number, step: number, onChange: (v: number) => void, suffix: string, showRawValue?: boolean }) => (
  <div>
    <div className="flex justify-between text-[10px] text-gray-500 font-bold uppercase mb-3 tracking-widest">
      <span>{label}</span>
      <span className="text-indigo-400">{showRawValue ? value.toFixed(1) : (value * 100).toFixed(0)}{suffix}</span>
    </div>
    <input
      type="range" min={min} max={max} step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="w-full accent-indigo-600 h-1.5 bg-white/10 rounded-full appearance-none cursor-pointer"
    />
  </div>
);

const ConfigColumn = ({ title, items, onAdd, onDelete }: { title: string, items: string[], onAdd: (val: string) => void, onDelete: (val: string) => void }) => {
  const [newVal, setNewVal] = useState('');
  return (
    <div className="glass-panel rounded-3xl p-6 shadow-2xl border-white/5 flex flex-col h-[600px] relative overflow-hidden group/panel">
      {/* Decorative gradient blob */}
      <div className="absolute -top-10 -right-10 w-32 h-32 bg-orange-500/10 rounded-full blur-3xl group-hover/panel:bg-orange-500/20 transition-all duration-700 pointer-events-none" />

      <h3 className="font-black text-xl text-white mb-6 flex items-center gap-3 relative z-10">
        <div className="p-2 bg-orange-500/20 rounded-lg text-orange-400">
          <Package size={20} />
        </div>
        {title}
      </h3>

      <div className="flex-1 overflow-y-auto custom-scrollbar space-y-3 mb-6 pr-2 relative z-10">
        {items.map(item => (
          <div key={item} className="group flex justify-between items-center bg-black/20 hover:bg-white/5 p-4 rounded-xl border border-white/5 hover:border-orange-500/30 transition-all duration-300">
            <span className="text-sm font-bold text-gray-300 group-hover:text-white transition-colors">{item}</span>
            <button
              onClick={() => onDelete(item)}
              className="opacity-0 group-hover:opacity-100 p-2 text-gray-500 hover:text-red-400 hover:bg-white/5 rounded-lg transition-all transform scale-90 group-hover:scale-100"
            >
              <Trash2 size={16} />
            </button>
          </div>
        ))}
        {items.length === 0 && (
          <div className="text-center py-10 text-gray-600 text-xs italic">
            暂无配置项
          </div>
        )}
      </div>

      <div className="relative z-10 mt-auto">
        <div className="flex gap-3">
          <input
            value={newVal}
            onChange={e => setNewVal(e.target.value)}
            placeholder="Add new item..."
            className="flex-1 bg-black/30 border border-white/10 rounded-xl px-4 py-3 text-sm text-white placeholder-gray-600 outline-none focus:ring-2 focus:ring-orange-500/50 focus:border-transparent transition-all"
            onKeyDown={e => {
              if (e.key === 'Enter' && newVal.trim()) {
                onAdd(newVal.trim());
                setNewVal('');
              }
            }}
          />
          <button
            onClick={() => { if (newVal.trim()) { onAdd(newVal.trim()); setNewVal(''); } }}
            className="p-3 bg-gradient-to-br from-orange-500 to-red-600 text-white rounded-xl hover:shadow-[0_0_20px_rgba(249,115,22,0.3)] transition-all active:scale-95"
          >
            <Plus size={20} />
          </button>
        </div>
      </div>
    </div>
  );
};

export default App;
