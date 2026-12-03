import { getCategoryColorHex, resolveCanonicalCategory } from '../config/categories';

export const BudgetProgress = ({ budgets = [], currency = 'KES', rate = 1, theme = 'light' }) => {
  const safeBudgets = Array.isArray(budgets) ? budgets : [];
  const isDark = theme === 'dark';

  return (
    <div className={`p-6 rounded-3xl border shadow-xs space-y-4 transition-colors duration-200 ${isDark ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-white border-slate-200/80 text-slate-900'}`}>
      <div className="flex items-center justify-between">
        <h3 className={`text-base font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>Category Budgets</h3>
        <span className="text-xs text-slate-400">
          {safeBudgets.length} Budget(s) Configured
        </span>
      </div>

      {safeBudgets.length === 0 ? (
        <p className="text-xs text-slate-400 py-6 text-center">
          No active budget limits set.
        </p>
      ) : (
        <div className="space-y-4">
          {safeBudgets.map((b, i) => {
            const spent = (Number(b.spent) || 0) / rate;
            const limit = (Number(b.limit) || 1) / rate;
            const canonicalCategory =
              resolveCanonicalCategory(b.category_name || b.name, 'expense') ||
              (b.category_name || b.name || 'Other Expense');
            const barColor = getCategoryColorHex(canonicalCategory, 'expense');

            return (
              <div key={b.id || i} className="space-y-1">
                <div className="flex justify-between text-xs font-semibold">
                  <span className={isDark ? 'text-slate-200' : 'text-slate-700'}>{canonicalCategory}</span>
                  <span className="text-slate-400">
                    {currency} {spent.toLocaleString()} / {currency} {limit.toLocaleString()}
                  </span>
                </div>
                <div className={`w-full rounded-full h-2 overflow-hidden ${isDark ? 'bg-slate-800' : 'bg-slate-100'}`}>
                  <div
                    className="h-2 rounded-full"
                    style={{
                      width: `${Math.min((spent / limit) * 100, 100)}%`,
                      backgroundColor: barColor,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default BudgetProgress;