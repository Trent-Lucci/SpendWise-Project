import { useEffect, useRef, useState } from 'react';
import { getCategoryColorHex, resolveCanonicalCategory } from '../config/categories';

// Critically damped spring step (zeta = 1, no overshoot) for continuous numeric/width updates
const useCriticallyDampedValue = (targetValue, stiffness = 180, damping = 2 * Math.sqrt(180)) => {
  const [current, setCurrent] = useState(targetValue);
  const posRef = useRef(targetValue);
  const velRef = useRef(0);

  useEffect(() => {
    let rafId;
    let lastTime = performance.now();

    const step = (now) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      const displacement = posRef.current - targetValue;
      const acceleration = -stiffness * displacement - damping * velRef.current;

      velRef.current += acceleration * dt;
      posRef.current += velRef.current * dt;

      if (Math.abs(targetValue - posRef.current) < 0.01 && Math.abs(velRef.current) < 0.01) {
        posRef.current = targetValue;
        velRef.current = 0;
        setCurrent(targetValue);
        return;
      }

      setCurrent(posRef.current);
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [targetValue, stiffness, damping]);

  return current;
};

export const AnalyticsCharts = ({ transactions = [], currency = 'KES', rate = 1, theme = 'light' }) => {
  const isDark = theme === 'dark';

  const categoryTotals = {};
  let totalExpenseAmt = 0;
  let totalIncomeAmt = 0;

  transactions.forEach((t) => {
    const amt = (Number(t.amount) || 0) / rate;
    const type = String(t.type || '').trim().toLowerCase();
    const rawCat = t.category_name || t.category || '';

    if (type === 'income') {
      totalIncomeAmt += amt;
      return;
    }

    if (type === 'expense') {
      totalExpenseAmt += amt;

      // Strictly exclude any income category (such as "Salary") from expense breakdown
      const canonicalExpenseCat = resolveCanonicalCategory(rawCat, 'expense');
      if (!canonicalExpenseCat) {
        return;
      }

      categoryTotals[canonicalExpenseCat] = (categoryTotals[canonicalExpenseCat] || 0) + amt;
    }
  });

  const categories = Object.keys(categoryTotals);

  let cumulativePercent = 0;
  const chartSlices = categories.map((cat) => {
    const spent = categoryTotals[cat];
    const percentage = totalExpenseAmt > 0 ? (spent / totalExpenseAmt) * 100 : 0;
    const startAngle = cumulativePercent;
    cumulativePercent += percentage;
    return {
      category: cat,
      spent,
      percentage,
      color: getCategoryColorHex(cat, 'expense'),
      startAngle,
    };
  });

  const maxCashFlow = Math.max(totalIncomeAmt, totalExpenseAmt, 0);
  const targetIncomePercent = maxCashFlow > 0 ? (totalIncomeAmt / maxCashFlow) * 100 : 0;
  const targetExpensePercent = maxCashFlow > 0 ? (totalExpenseAmt / maxCashFlow) * 100 : 0;

  const animatedIncomePercent = useCriticallyDampedValue(targetIncomePercent);
  const animatedExpensePercent = useCriticallyDampedValue(targetExpensePercent);
  const animatedIncomeValue = useCriticallyDampedValue(totalIncomeAmt);
  const animatedExpenseValue = useCriticallyDampedValue(totalExpenseAmt);

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
      {/* Expense Breakdown Donut/Pie Chart Card */}
      <div className={`p-6 rounded-3xl border shadow-xs space-y-6 ${isDark ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-white border-slate-200/80 text-slate-900'}`}>
        <h3 className={`text-base font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>Expense Breakdown by Category</h3>

        {categories.length === 0 ? (
          <div className="py-16 text-center text-xs text-slate-400">No expense data available for charts.</div>
        ) : (
          <div className="flex flex-col items-center justify-center space-y-6">
            <div className="relative w-48 h-48 flex items-center justify-center">
              <svg viewBox="0 0 32 32" className="w-full h-full transform -rotate-90">
                {chartSlices.map((slice, i) => {
                  const strokeDasharray = `${slice.percentage} ${100 - slice.percentage}`;
                  const dashOffset = -chartSlices
                    .slice(0, i)
                    .reduce((acc, curr) => acc + curr.percentage, 0);

                  return (
                    <circle
                      key={slice.category}
                      cx="16"
                      cy="16"
                      r="12"
                      fill="transparent"
                      stroke={slice.color}
                      strokeWidth="6"
                      strokeDasharray={strokeDasharray}
                      strokeDashoffset={dashOffset}
                      className="hover:opacity-80 cursor-pointer"
                    />
                  );
                })}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                <span className="text-[10px] uppercase font-bold text-slate-400">Expenses</span>
                <span className={`text-xs font-black ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  {currency} {totalExpenseAmt.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                </span>
              </div>
            </div>

            <div className="w-full grid grid-cols-2 gap-2 pt-2">
              {chartSlices.map((slice) => (
                <div key={slice.category} className="flex items-center gap-2 text-xs">
                  <span className="w-3 h-3 rounded-md shrink-0" style={{ backgroundColor: slice.color }} />
                  <span className={`truncate font-medium ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>{slice.category}</span>
                  <span className="ml-auto text-slate-400 font-semibold">{slice.percentage.toFixed(0)}%</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Cash Flow Comparison Card */}
      <div className={`p-6 rounded-3xl border shadow-xs space-y-6 ${isDark ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-white border-slate-200/80 text-slate-900'}`}>
        <h3 className={`text-base font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>Cash Flow Comparison</h3>

        <div className="space-y-6 pt-8">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-3 text-xs font-semibold">
              <span className="text-emerald-500 font-bold shrink-0">Total Income</span>
              <span className={`tabular-nums text-right ${isDark ? 'text-white' : 'text-slate-900'}`}>
                {currency} {animatedIncomeValue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </div>
            <div className="flex items-center gap-3">
              <div className={`flex-1 rounded-full h-3.5 overflow-hidden p-0.5 ${isDark ? 'bg-slate-800' : 'bg-slate-100'}`}>
                <div
                  className="bg-emerald-500 h-full rounded-full"
                  style={{ width: `${Math.max(0, Math.min(animatedIncomePercent, 100))}%` }}
                />
              </div>
              <span className={`text-[11px] font-bold tabular-nums shrink-0 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                {currency} {totalIncomeAmt.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-3 text-xs font-semibold">
              <span className="text-rose-500 font-bold shrink-0">Total Expense</span>
              <span className={`tabular-nums text-right ${isDark ? 'text-white' : 'text-slate-900'}`}>
                {currency} {animatedExpenseValue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </div>
            <div className="flex items-center gap-3">
              <div className={`flex-1 rounded-full h-3.5 overflow-hidden p-0.5 ${isDark ? 'bg-slate-800' : 'bg-slate-100'}`}>
                <div
                  className="bg-rose-500 h-full rounded-full"
                  style={{ width: `${Math.max(0, Math.min(animatedExpensePercent, 100))}%` }}
                />
              </div>
              <span className={`text-[11px] font-bold tabular-nums shrink-0 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                {currency} {totalExpenseAmt.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AnalyticsCharts;