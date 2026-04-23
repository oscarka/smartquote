
export enum PricingMode {
  RENTAL = 'rental',
  SALES = 'sales',
  SERVICE = 'service',
  CHANNEL_DIFF = 'channel_diff',
  FIXED = 'fixed'
}

export enum ItemStatus {
  ACTIVE = 'active',
  PENDING = 'pending_activation'
}

export interface ServiceElement {
  id: number;
  name: string;
  category: string;
  base_price: number;
  description?: string | null;
  status: ItemStatus;
  occurrenceRate: number | string; // Default 1
  sortOrder?: number;
}

export interface PricingRuleOption {
  variant?: string;
  price: number;
  period?: string;
  quantity?: string;
  channel?: string;
  unit?: string;
}

export interface StandardProduct {
  id: number;
  name: string;
  category: string | null;
  description: string | null;
  pricing_mode: PricingMode | null;
  strategy?: string; // 战略
  project_type?: string; // 项目类型
  business_type?: 'A' | 'B' | 'C' | 'D'; // 业务类型
  product_function?: string; // 产品功能
  product_attribute?: string; // 产品属性
  pricing_rules: {
    raw?: string;
    options: PricingRuleOption[];
  } | null;
  status: ItemStatus;
  occurrenceRate: number | string; // Default 1
}

export interface Coefficient {
  id: number;
  type: 'age' | 'scale' | 'channel' | 'duration';
  label: string;
  value: number;
  sort_order: number;
}

export interface ClassificationConfig {
  strategies: string[];
  projectTypes: string[];
  businessTypes: string[];
  productFunctions: string[];
  productAttributes: string[];
}

export interface MasterData {
  service_elements: ServiceElement[];
  standard_products: StandardProduct[];
  coefficients: Coefficient[];
  classifications: ClassificationConfig;
}

export interface PricingState {
  customSelected: number[];
  customItemOptions: Record<number, { frequency: number }>;
  standardSelected: Record<number, { selectedOptionIndex: number; quantity: number }>;
  params: {
    ageCoeff: number;
    scaleCoeff: number;
    channelCoeff: number;
    durationCoeff: number;
    experienceCoeff: number;
    margin: number;
    activationRate: number;
  };
}

export interface CustomCalculationBreakdown {
  id: number;
  name: string;
  base: number;
  age: number;
  activation: number;
  margin: number;
  scale: number;
  channel: number;
  freq?: number;
  duration?: number;
  final: number;
  quantity: number | string;     // Unified field for Quantity/Frequency
  unitPrice: number | string;    // Unified field for per-unit price
  occurrenceRate: number | string; // New field
  subtotal: number;     // Unified field for total
}

export interface StandardProductBreakdown {
  id: number;
  name: string;
  variant: string;
  unitPrice: number | string;
  quantity: number | string;
  occurrenceRate: number | string; // New field
  subtotal: number;
}
