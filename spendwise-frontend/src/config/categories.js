// Single source of truth for SpendWise category names, types, legacy mappings, and colors.
// Color tokens are chosen to stay visually distinct (avoiding green vs. teal and blue vs. indigo clashes)
// and preserve WCAG AA contrast in both light and dark modes.

export const EXPENSE_CATEGORY_NAMES = [
  'Food & Dining',
  'Transport',
  'Utilities',
  'Rent & Housing',
  'Shopping',
  'Healthcare',
  'Entertainment',
  'Other Expense',
];

export const INCOME_CATEGORY_NAMES = [
  'Salary',
  'Freelance',
  'Business',
  'Investments',
  'Gifts & Refunds',
  'Other Income',
];

// Fixed color definitions per canonical category name (used across chips, donut, legend, and budgets).
// Hex values are paired with WCAG AA light/dark chip classes and instant color transitions.
export const CATEGORY_DEFINITIONS = {
  // Expense categories
  'Food & Dining': {
    type: 'expense',
    hex: '#d97706', // Amber 600
    lightBadge: 'bg-amber-100 text-amber-900 ring-amber-300',
    darkBadge: 'bg-amber-950/80 text-amber-200 ring-amber-700/60',
  },
  Transport: {
    type: 'expense',
    hex: '#2563eb', // Blue 600
    lightBadge: 'bg-blue-100 text-blue-900 ring-blue-300',
    darkBadge: 'bg-blue-950/80 text-blue-200 ring-blue-700/60',
  },
  Utilities: {
    type: 'expense',
    hex: '#0d9488', // Teal 600
    lightBadge: 'bg-teal-100 text-teal-950 ring-teal-300',
    darkBadge: 'bg-teal-950/80 text-teal-200 ring-teal-700/60',
  },
  'Rent & Housing': {
    type: 'expense',
    hex: '#7c3aed', // Violet 600 (distinct from green/teal and blue/indigo)
    lightBadge: 'bg-violet-100 text-violet-950 ring-violet-300',
    darkBadge: 'bg-violet-950/80 text-violet-200 ring-violet-700/60',
  },
  Shopping: {
    type: 'expense',
    hex: '#db2777', // Pink 600
    lightBadge: 'bg-pink-100 text-pink-950 ring-pink-300',
    darkBadge: 'bg-pink-950/80 text-pink-200 ring-pink-700/60',
  },
  Healthcare: {
    type: 'expense',
    hex: '#e11d48', // Rose 600
    lightBadge: 'bg-rose-100 text-rose-950 ring-rose-300',
    darkBadge: 'bg-rose-950/80 text-rose-200 ring-rose-700/60',
  },
  Entertainment: {
    type: 'expense',
    hex: '#ea580c', // Orange 600
    lightBadge: 'bg-orange-100 text-orange-950 ring-orange-300',
    darkBadge: 'bg-orange-950/80 text-orange-200 ring-orange-700/60',
  },
  'Other Expense': {
    type: 'expense',
    hex: '#475569', // Slate 600
    lightBadge: 'bg-slate-200 text-slate-900 ring-slate-300',
    darkBadge: 'bg-slate-800 text-slate-200 ring-slate-600',
  },

  // Income categories (strictly separated from expense categories)
  Salary: {
    type: 'income',
    hex: '#15803d', // Green 700
    lightBadge: 'bg-emerald-100 text-emerald-950 ring-emerald-300',
    darkBadge: 'bg-emerald-950/80 text-emerald-200 ring-emerald-700/60',
  },
  Freelance: {
    type: 'income',
    hex: '#0284c7', // Sky 600
    lightBadge: 'bg-sky-100 text-sky-950 ring-sky-300',
    darkBadge: 'bg-sky-950/80 text-sky-200 ring-sky-700/60',
  },
  Business: {
    type: 'income',
    hex: '#9333ea', // Purple 600
    lightBadge: 'bg-purple-100 text-purple-950 ring-purple-300',
    darkBadge: 'bg-purple-950/80 text-purple-200 ring-purple-700/60',
  },
  Investments: {
    type: 'income',
    hex: '#b45309', // Amber 700
    lightBadge: 'bg-amber-100 text-amber-950 ring-amber-300',
    darkBadge: 'bg-amber-950/80 text-amber-200 ring-amber-700/60',
  },
  'Gifts & Refunds': {
    type: 'income',
    hex: '#be185d', // Pink 700
    lightBadge: 'bg-pink-100 text-pink-950 ring-pink-300',
    darkBadge: 'bg-pink-950/80 text-pink-200 ring-pink-700/60',
  },
  'Other Income': {
    type: 'income',
    hex: '#334155', // Slate 700
    lightBadge: 'bg-slate-200 text-slate-900 ring-slate-300',
    darkBadge: 'bg-slate-800 text-slate-200 ring-slate-600',
  },
};

// Maps legacy or variant category strings onto canonical category names
const CATEGORY_ALIASES = {
  'food & drink': 'Food & Dining',
  'food and drink': 'Food & Dining',
  'food & dining': 'Food & Dining',
  'food and dining': 'Food & Dining',
  food: 'Food & Dining',
  dining: 'Food & Dining',
  groceries: 'Food & Dining',
  rent: 'Rent & Housing',
  'rent & housing': 'Rent & Housing',
  housing: 'Rent & Housing',
  transport: 'Transport',
  transportation: 'Transport',
  utilities: 'Utilities',
  utility: 'Utilities',
  shopping: 'Shopping',
  healthcare: 'Healthcare',
  health: 'Healthcare',
  medical: 'Healthcare',
  entertainment: 'Entertainment',
  'other expense': 'Other Expense',
  'other expenses': 'Other Expense',
  uncategorized: 'Other Expense',
  salary: 'Salary',
  freelance: 'Freelance',
  business: 'Business',
  investments: 'Investments',
  investment: 'Investments',
  'gifts & refunds': 'Gifts & Refunds',
  'gifts and refunds': 'Gifts & Refunds',
  'other income': 'Other Income',
};

export const getCategoriesByType = (txType) => {
  const normalizedType = String(txType || '').toLowerCase() === 'income' ? 'income' : 'expense';
  return normalizedType === 'income' ? INCOME_CATEGORY_NAMES : EXPENSE_CATEGORY_NAMES;
};

// Resolves any raw/legacy category name to a canonical category name, optionally scoped by txType.
// Returns null if a category belongs to the opposite type (e.g., "Salary" when scoped to "expense").
export const resolveCanonicalCategory = (rawName, scopedType = null) => {
  const cleaned = String(rawName || '').trim();
  const aliasMatch = CATEGORY_ALIASES[cleaned.toLowerCase()];
  const canonical = aliasMatch || (CATEGORY_DEFINITIONS[cleaned] ? cleaned : null);

  if (!canonical) {
    if (scopedType === 'income') return 'Other Income';
    if (scopedType === 'expense') return 'Other Expense';
    return cleaned || 'Other Expense';
  }

  const def = CATEGORY_DEFINITIONS[canonical];
  if (scopedType && def && def.type !== scopedType) {
    return null;
  }

  return canonical;
};

export const getCategoryColorHex = (rawName, scopedType = null) => {
  const canonical = resolveCanonicalCategory(rawName, scopedType);
  if (canonical && CATEGORY_DEFINITIONS[canonical]) {
    return CATEGORY_DEFINITIONS[canonical].hex;
  }
  return scopedType === 'income' ? '#334155' : '#475569';
};

export const getCategoryBadgeClasses = (rawName, isDark = false, scopedType = null) => {
  const canonical = resolveCanonicalCategory(rawName, scopedType);
  const def = canonical ? CATEGORY_DEFINITIONS[canonical] : null;
  if (def) {
    return isDark ? def.darkBadge : def.lightBadge;
  }
  return isDark
    ? 'bg-slate-800 text-slate-200 ring-slate-600'
    : 'bg-slate-200 text-slate-900 ring-slate-300';
};