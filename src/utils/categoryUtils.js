export const EXPENSE_CATEGORIES = [
  'Food',
  'Shopping',
  'Travel',
  'Bills',
  'Entertainment',
  'Education',
  'Healthcare',
  'Groceries',
  'Others',
];

export const INCOME_CATEGORIES = [
  'Salary',
  'Freelance',
  'Allowance',
  'Refund',
  'Investment',
  'Others',
];

export const CATEGORY_CONFIG = {
  Food: {
    name: 'Food',
    color: '#F97316',
    bgLight: '#FFF7ED',
    textColor: '#C2410C',
    borderColor: '#FED7AA',
    icon: 'Utensils',
  },
  Shopping: {
    name: 'Shopping',
    color: '#8B5CF6',
    bgLight: '#F5F3FF',
    textColor: '#6D28D9',
    borderColor: '#DDD6FE',
    icon: 'ShoppingBag',
  },
  Travel: {
    name: 'Travel',
    color: '#0EA5E9',
    bgLight: '#F0F9FF',
    textColor: '#0369A1',
    borderColor: '#BAE6FD',
    icon: 'Car',
  },
  Bills: {
    name: 'Bills',
    color: '#EF4444',
    bgLight: '#FEF2F2',
    textColor: '#B91C1C',
    borderColor: '#FECACA',
    icon: 'Receipt',
  },
  Entertainment: {
    name: 'Entertainment',
    color: '#EC4899',
    bgLight: '#FDF2F8',
    textColor: '#BE185D',
    borderColor: '#FBCFE8',
    icon: 'Film',
  },
  Education: {
    name: 'Education',
    color: '#4F46E5',
    bgLight: '#EEF2FF',
    textColor: '#4338CA',
    borderColor: '#C7D2FE',
    icon: 'GraduationCap',
  },
  Healthcare: {
    name: 'Healthcare',
    color: '#10B981',
    bgLight: '#ECFDF5',
    textColor: '#047857',
    borderColor: '#A7F3D0',
    icon: 'HeartPulse',
  },
  Groceries: {
    name: 'Groceries',
    color: '#14B8A6',
    bgLight: '#F0FDFA',
    textColor: '#0F766E',
    borderColor: '#99F6E4',
    icon: 'ShoppingCart',
  },
  Others: {
    name: 'Others',
    color: '#64748B',
    bgLight: '#F8FAFC',
    textColor: '#475569',
    borderColor: '#E2E8F0',
    icon: 'Layers',
  },
  Salary: {
    name: 'Salary',
    color: '#059669',
    bgLight: '#ECFDF5',
    textColor: '#065F46',
    borderColor: '#A7F3D0',
    icon: 'Briefcase',
  },
  Freelance: {
    name: 'Freelance',
    color: '#0D9488',
    bgLight: '#F0FDFA',
    textColor: '#115E59',
    borderColor: '#99F6E4',
    icon: 'Laptop',
  },
  Allowance: {
    name: 'Allowance',
    color: '#2563EB',
    bgLight: '#EFF6FF',
    textColor: '#1D4ED8',
    borderColor: '#BFDBFE',
    icon: 'Wallet',
  },
  Refund: {
    name: 'Refund',
    color: '#7C3AED',
    bgLight: '#F5F3FF',
    textColor: '#5B21B6',
    borderColor: '#DDD6FE',
    icon: 'RotateCcw',
  },
  Investment: {
    name: 'Investment',
    color: '#16A34A',
    bgLight: '#F0FDF4',
    textColor: '#15803D',
    borderColor: '#BBF7D0',
    icon: 'TrendingUp',
  },
};

export function getCategoryMeta(category) {
  return CATEGORY_CONFIG[category] || CATEGORY_CONFIG.Others;
}

export function getCategoriesByType(type = 'expense') {
  return type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
}

