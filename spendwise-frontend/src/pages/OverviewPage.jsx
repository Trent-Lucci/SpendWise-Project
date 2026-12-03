import { useMemo, useState } from 'react';
import { ArrowUpRight, ArrowDownRight, Wallet, ArrowRight, Upload, PieChart, Calendar } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import {
  getCategoryBadgeClasses,
  getCategoryColorHex,
  resolveCanonicalCategory,
} from '../config/categories';

const RANGE_OPTIONS = [
  { id: 'this_month', label: 'This month', comparisonLabel: 'last month' },
  { id: 'last_3_months', label: 'Last 3 months', comparisonLabel: 'previous 3 months' },
  { id: 'this_year', label: 'This year', comparisonLabel: 'last year' },
  { id: 'all_time', label: 'All time', comparisonLabel: null },
];

const parseTimestamp = (item) => {
  const primary = item.transaction_date || item.created_at || '';
  const secondary = item.created_at || '';
  const primaryMs = primary ? Date.parse(String(primary).replace(' ', 'T')) : NaN;
  const secondaryMs = secondary ? Date.parse(String(secondary).replace(' ', 'T')) : NaN;

  return {
    primaryMs: Number.isFinite(primaryMs) ? primaryMs : 0,
    secondaryMs: Number.isFinite(secondaryMs) ? secondaryMs : 0,
    id: Number(item.id) || 0,
  };
};

// Sort by full timestamp descending (transaction_date, then created_at, then numeric id)
const compareTransactionsDesc = (a, b) => {
  const ta = parseTimestamp(a);
  const tb = parseTimestamp(b);
  if (tb.primaryMs !== ta.primaryMs) return tb.primaryMs - ta.primaryMs;
  if (tb.secondaryMs !== ta.secondaryMs) return tb.secondaryMs - ta.secondaryMs;
  return tb.id - ta.id;
};

const getRangeWindows = (rangeId, now = new Date()) => {
  const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

  if (rangeId === 'all_time') {
    return {
      currentStart: null,
      currentEnd: null,
      prevStart: null,
      prevEnd: null,
      periodSubtitle: 'All recorded activity',
    };
  }

  if (rangeId === 'this_month') {
    const currentStart = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
    const prevStart = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0, 0);
    const prevEnd = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
    const monthLabel = currentStart.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    return {
      currentStart,
      currentEnd: endOfToday,
      prevStart,
      prevEnd,
      periodSubtitle: `Showing ${monthLabel}`,
    };
  }

  if (rangeId === 'last_3_months') {
    const currentStart = new Date(now.getFullYear(), now.getMonth() - 2, 1, 0, 0, 0, 0);
    const prevStart = new Date(now.getFullYear(), now.getMonth() - 5, 1, 0, 0, 0, 0);
    const prevEnd = new Date(now.getFullYear(), now.getMonth() - 2, 0, 23, 59, 59, 999);
    const startStr = currentStart.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
    const endStr = endOfToday.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
    return {
      currentStart,
      currentEnd: endOfToday,
      prevStart,
      prevEnd,
      periodSubtitle: `Showing ${startStr} – ${endStr}`,
    };
  }

  // this_year
  const currentStart = new Date(now.getFullYear(), 0, 1, 0, 0, 0, 0);
  const prevStart = new Date(now.getFullYear() - 1, 0, 1, 0, 0, 0, 0);
  const prevEnd = new Date(now.getFullYear() - 1, 11, 31, 23, 59, 59, 999);
  return {
    currentStart,
    currentEnd: endOfToday,
    prevStart,
    prevEnd,
    periodSubtitle: `Showing Jan – Dec ${now.getFullYear()}`,
  };
};

const formatMoney = (amount, currency) =>
  `${currency} ${amount.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const computeDelta = (currentVal, prevVal) => {
  if (prevVal === 0 && currentVal === 0) return null;
  if (prevVal === 0) return { pct: 100, direction: currentVal > 0 ? 'up' : 'down' };
  const rawPct = ((currentVal - prevVal) / Math.abs(prevVal)) * 100;
  if (!Number.isFinite(rawPct) || Math.abs(rawPct) < 0.5) {
    return { pct: 0, direction: 'flat' };
  }
  return {
    pct: Math.round(Math.abs(rawPct)),
    direction: rawPct > 0 ? 'up' : 'down',
  };
};

// Lightweight inline SVG sparkline with gradient fill
const Sparkline = ({ points = [], strokeColor = '#14b8a6', gradientId }) => {
  const width = 96;
  const height = 28;
  const pad = 3;

  if (!points || points.length === 0) {
    return (
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="overflow-visible opacity-40">
        <line
          x1={pad}
          y1={height / 2}
          x2={width - pad}
          y2={height / 2}
          stroke={strokeColor}
          strokeWidth="1.5"
          strokeDasharray="2 2"
        />
      </svg>
    );
  }

  const series = points.length === 1 ? [points[0], points[0]] : points;
  const minVal = Math.min(...series);
  const maxVal = Math.max(...series);
  const span = maxVal - minVal || 1;

  const coords = series.map((val, idx) => {
    const x = pad + (idx / (series.length - 1)) * (width - pad * 2);
    const y = height - pad - ((val - minVal) / span) * (height - pad * 2);
    return { x, y };
  });

  const linePath = coords.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${height - pad} L ${coords[0].x.toFixed(1)} ${height - pad} Z`;

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="overflow-visible shrink-0">
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={strokeColor} stopOpacity="0.28" />
          <stop offset="100%" stopColor={strokeColor} stopOpacity="0.0" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${gradientId})`} />
      <path
        d={linePath}
        fill="none"
        stroke={strokeColor}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

export const OverviewPage = ({
  transactions = [],
  budgets = [],
  currency = 'KES',
  rate = 1,
  theme = 'light',
}) => {
  const navigate = useNavigate();
  const isDark = theme === 'dark';
  const [selectedRange, setSelectedRange] = useState('this_month');

  const safeTransactions = Array.isArray(transactions) ? transactions : [];
  const safeBudgets = Array.isArray(budgets) ? budgets : [];

  const activeRangeMeta = RANGE_OPTIONS.find((r) => r.id === selectedRange) || RANGE_OPTIONS[0];
  const { currentStart, currentEnd, prevStart, prevEnd, periodSubtitle } = useMemo(
    () => getRangeWindows(selectedRange),
    [selectedRange]
  );

  // Filter current and previous period transactions, then compute totals, deltas, sparklines, and top 3 categories
  const {
    filteredTransactions,
    totalIncome,
    totalExpense,
    netBalance,
    incomeDelta,
    expenseDelta,
    balanceDelta,
    incomeSpark,
    expenseSpark,
    balanceSpark,
    topExpenseCategories,
    overspendPct,
  } = useMemo(() => {
    const inWindow = (tx, start, end) => {
      if (!start || !end) return true;
      const { primaryMs } = parseTimestamp(tx);
      if (!primaryMs) return false;
      return primaryMs >= start.getTime() && primaryMs <= end.getTime();
    };

    const currentList = safeTransactions
      .filter((tx) => inWindow(tx, currentStart, currentEnd))
      .sort(compareTransactionsDesc);

    const prevList =
      selectedRange === 'all_time'
        ? []
        : safeTransactions.filter((tx) => inWindow(tx, prevStart, prevEnd));

    const summarize = (list) => {
      let inc = 0;
      let exp = 0;
      list.forEach((tx) => {
        const amt = (Number(tx.amount) || 0) / rate;
        const type = String(tx.type || '').trim().toLowerCase();
        if (type === 'income') inc += amt;
        else if (type === 'expense') exp += amt;
      });
      return { inc, exp, net: inc - exp };
    };

    const currTotals = summarize(currentList);
    const prevTotals = summarize(prevList);

    // Build chronological bucketed series for card sparklines
    const chronological = [...currentList].reverse();
    const bucketMap = new Map();
    chronological.forEach((tx) => {
      const dayKey = tx.transaction_date ? String(tx.transaction_date).split(' ')[0] : 'Unknown';
      const entry = bucketMap.get(dayKey) || { inc: 0, exp: 0 };
      const amt = (Number(tx.amount) || 0) / rate;
      const type = String(tx.type || '').trim().toLowerCase();
      if (type === 'income') entry.inc += amt;
      else if (type === 'expense') entry.exp += amt;
      bucketMap.set(dayKey, entry);
    });

    const incSeries = [];
    const expSeries = [];
    const balSeries = [];
    let runningBal = 0;

    bucketMap.forEach((val) => {
      incSeries.push(val.inc);
      expSeries.push(val.exp);
      runningBal += val.inc - val.exp;
      balSeries.push(runningBal);
    });

    // Top 3 spending categories within selected range (expense transactions only)
    const expenseByCat = {};
    currentList.forEach((tx) => {
      const type = String(tx.type || '').trim().toLowerCase();
      if (type !== 'expense') return;
      const canonical = resolveCanonicalCategory(tx.category_name || tx.category, 'expense');
      if (!canonical) return;
      const amt = (Number(tx.amount) || 0) / rate;
      expenseByCat[canonical] = (expenseByCat[canonical] || 0) + amt;
    });

    const top3 = Object.entries(expenseByCat)
      .map(([category, amount]) => ({
        category,
        amount,
        percentage: currTotals.exp > 0 ? (amount / currTotals.exp) * 100 : 0,
        color: getCategoryColorHex(category, 'expense'),
      }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 3);

    const deficitPct =
      currTotals.net < 0 && currTotals.inc > 0
        ? Math.round(((currTotals.exp - currTotals.inc) / currTotals.inc) * 100)
        : null;

    return {
      filteredTransactions: currentList,
      totalIncome: currTotals.inc,
      totalExpense: currTotals.exp,
      netBalance: currTotals.net,
      incomeDelta: selectedRange === 'all_time' ? null : computeDelta(currTotals.inc, prevTotals.inc),
      expenseDelta: selectedRange === 'all_time' ? null : computeDelta(currTotals.exp, prevTotals.exp),
      balanceDelta: selectedRange === 'all_time' ? null : computeDelta(currTotals.net, prevTotals.net),
      incomeSpark: incSeries,
      expenseSpark: expSeries,
      balanceSpark: balSeries,
      topExpenseCategories: top3,
      overspendPct: deficitPct,
    };
  }, [safeTransactions, selectedRange, currentStart, currentEnd, prevStart, prevEnd, rate]);

  const recentTransactions = filteredTransactions.slice(0, 5);
  const hasDataInRange = filteredTransactions.length > 0;

  const renderDeltaBadge = (delta, invertGoodBad = false) => {
    if (!delta || !activeRangeMeta.comparisonLabel) return null;
    if (delta.direction === 'flat') {
      return (
        <span className={`text-[11px] font-medium ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
          0% vs {activeRangeMeta.comparisonLabel}
        </span>
      );
    }

    const isPositiveTrend = invertGoodBad ? delta.direction === 'down' : delta.direction === 'up';
    const colorClass = isPositiveTrend
      ? isDark
        ? 'text-emerald-400'
        : 'text-emerald-700'
      : isDark
        ? 'text-amber-300'
        : 'text-amber-700';

    return (
      <span className={`text-[11px] font-semibold tabular-nums ${colorClass}`}>
        {delta.direction === 'up' ? '▲' : '▼'} {delta.pct}% vs {activeRangeMeta.comparisonLabel}
      </span>
    );
  };

  const cardSurfaceClass = isDark
    ? 'bg-linear-to-br from-slate-900/80 via-slate-900/60 to-teal-950/30 backdrop-blur-xl border-teal-500/20 text-white shadow-2xl shadow-black/40 ring-1 ring-white/5'
    : 'bg-white border-slate-200/80 text-slate-900';

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Page Header with Welcome / Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className={`text-2xl font-black tracking-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
            Financial Overview
          </h1>
          <p className={`text-xs mt-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            Real-time summary of your accounts, balances, and recent activity.
          </p>
          <p className={`text-[11px] font-semibold mt-1 inline-flex items-center gap-1.5 ${isDark ? 'text-teal-300' : 'text-teal-700'}`}>
            <Calendar className="w-3 h-3" />
            <span>{periodSubtitle}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => navigate('/transactions')}
            className="flex items-center gap-2 bg-teal-600 hover:bg-teal-500 focus-visible:ring-2 focus-visible:ring-teal-400 focus-visible:ring-offset-2 text-white font-semibold py-2 px-4 rounded-xl text-xs transition-colors cursor-pointer shadow-lg shadow-teal-950/20"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Manage Statements</span>
          </button>
          <button
            onClick={() => navigate('/analytics')}
            className={`flex items-center gap-2 font-semibold py-2 px-4 rounded-xl text-xs border transition-colors cursor-pointer ${
              isDark
                ? 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <PieChart className="w-3.5 h-3.5 text-teal-500" />
            <span>View Analytics</span>
          </button>
        </div>
      </div>

      {/* Date-Range Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Date range filter"
          className={`inline-flex flex-wrap items-center gap-1 p-1 rounded-2xl border ${
            isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-slate-100/90 border-slate-200/80'
          }`}
        >
          {RANGE_OPTIONS.map((option) => {
            const isActive = option.id === selectedRange;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => setSelectedRange(option.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                  isActive
                    ? isDark
                      ? 'bg-teal-600 text-white shadow-xs'
                      : 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200/80'
                    : isDark
                      ? 'text-slate-400 hover:text-slate-200'
                      : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>

        <span className={`text-xs tabular-nums ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
          {filteredTransactions.length} transaction{filteredTransactions.length === 1 ? '' : 's'} in range
        </span>
      </div>

      {/* Empty State Banner when selected range has 0 records */}
      {!hasDataInRange ? (
        <div
          className={`p-8 rounded-3xl border text-center space-y-3 ${
            isDark
              ? 'bg-slate-900/60 border-slate-800 text-slate-200'
              : 'bg-white border-slate-200/80 text-slate-800'
          }`}
        >
          <p className="text-sm font-bold">
            No transactions recorded for {activeRangeMeta.label.toLowerCase()}
          </p>
          <p className={`text-xs max-w-md mx-auto ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            Switch to another period above (such as <span className="font-semibold">All time</span>) or add a new entry to start tracking activity for this window.
          </p>
          <div className="pt-1 flex justify-center gap-2.5">
            {selectedRange !== 'all_time' && (
              <button
                type="button"
                onClick={() => setSelectedRange('all_time')}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                  isDark
                    ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                View All Time
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate('/transactions')}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-teal-600 hover:bg-teal-500 text-white transition-colors cursor-pointer"
            >
              Add Transaction
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Summary Metric Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
            {/* Total Income Card */}
            <div className={`p-6 rounded-3xl border shadow-xs flex flex-col justify-between gap-4 transition-all duration-200 ${cardSurfaceClass}`}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Total Income</span>
                <div className={`p-2 rounded-2xl ${isDark ? 'bg-emerald-950/50 text-emerald-400' : 'bg-emerald-50 text-emerald-600'}`}>
                  <ArrowUpRight className="w-4 h-4" />
                </div>
              </div>

              <div className="flex items-end justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <h2 className="text-2xl font-bold tracking-tight tabular-nums text-emerald-400 truncate">
                    {formatMoney(totalIncome, currency)}
                  </h2>
                  <div className="min-h-4">{renderDeltaBadge(incomeDelta, false)}</div>
                </div>
                <Sparkline points={incomeSpark} strokeColor="#10b981" gradientId="spark-income" />
              </div>
            </div>

            {/* Total Expense Card */}
            <div className={`p-6 rounded-3xl border shadow-xs flex flex-col justify-between gap-4 transition-all duration-200 ${cardSurfaceClass}`}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Total Expense</span>
                <div className={`p-2 rounded-2xl ${isDark ? 'bg-amber-950/40 text-amber-300' : 'bg-amber-50 text-amber-600'}`}>
                  <ArrowDownRight className="w-4 h-4" />
                </div>
              </div>

              <div className="flex items-end justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <h2 className={`text-2xl font-bold tracking-tight tabular-nums truncate ${isDark ? 'text-amber-200' : 'text-amber-700'}`}>
                    {formatMoney(totalExpense, currency)}
                  </h2>
                  <div className="min-h-4">{renderDeltaBadge(expenseDelta, true)}</div>
                </div>
                <Sparkline points={expenseSpark} strokeColor="#f59e0b" gradientId="spark-expense" />
              </div>
            </div>

            {/* Net Balance Card (Calm deficit styling: neutral text + small red badge + plain-language context) */}
            <div className={`p-6 rounded-3xl border shadow-xs flex flex-col justify-between gap-4 transition-all duration-200 ${cardSurfaceClass}`}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Net Balance</span>
                <div className={`p-2 rounded-2xl ${isDark ? 'bg-teal-950/50 text-teal-400' : 'bg-teal-50 text-teal-600'}`}>
                  <Wallet className="w-4 h-4" />
                </div>
              </div>

              <div className="flex items-end justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2
                      className={`text-2xl font-bold tracking-tight tabular-nums ${
                        netBalance > 0
                          ? isDark
                            ? 'text-teal-300'
                            : 'text-teal-700'
                          : isDark
                            ? 'text-slate-100'
                            : 'text-slate-900'
                      }`}
                    >
                      {formatMoney(netBalance, currency)}
                    </h2>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ring-1 ${
                        netBalance > 0
                          ? isDark
                            ? 'bg-teal-500/10 text-teal-300 ring-teal-400/20'
                            : 'bg-teal-50 text-teal-700 ring-teal-200'
                          : netBalance < 0
                            ? isDark
                              ? 'bg-rose-500/15 text-rose-300 ring-rose-400/30'
                              : 'bg-rose-50 text-rose-700 ring-rose-200'
                            : isDark
                              ? 'bg-slate-500/10 text-slate-300 ring-slate-400/20'
                              : 'bg-slate-100 text-slate-700 ring-slate-200'
                      }`}
                    >
                      {netBalance > 0 ? 'Surplus' : netBalance < 0 ? 'Deficit' : 'Balanced'}
                    </span>
                  </div>

                  {netBalance < 0 && (
                    <p className={`text-[11px] font-medium ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                      {overspendPct !== null
                        ? `Spent ${overspendPct}% more than earned`
                        : 'Expenses exceeded income in this period'}
                    </p>
                  )}

                  <div className="min-h-4">{renderDeltaBadge(balanceDelta, false)}</div>
                </div>
                <Sparkline
                  points={balanceSpark}
                  strokeColor={netBalance < 0 ? '#94a3b8' : '#14b8a6'}
                  gradientId="spark-balance"
                />
              </div>
            </div>
          </div>

          {/* Middle Row: Top 3 Spending Categories + Compact Budget Progress Summary */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Top 3 Spending Categories Panel */}
            <div
              className={`lg:col-span-2 p-6 rounded-3xl border shadow-xs space-y-4 transition-colors duration-200 ${
                isDark
                  ? 'bg-slate-900/60 backdrop-blur-xl border-teal-500/20 text-slate-100 shadow-2xl shadow-black/40 ring-1 ring-white/5'
                  : 'bg-white border-slate-200/80 text-slate-900'
              }`}
            >
              <div className="flex items-center justify-between">
                <div>
                  <h3 className={`text-base font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                    Top 3 Spending Categories
                  </h3>
                  <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                    Highest expense categories for {activeRangeMeta.label.toLowerCase()}.
                  </p>
                </div>
                <button
                  onClick={() => navigate('/analytics')}
                  className="flex items-center gap-1 text-xs font-semibold text-teal-500 hover:text-teal-400 transition-colors cursor-pointer"
                >
                  <span>Full Breakdown</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {topExpenseCategories.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-400">
                  No expenses recorded in {activeRangeMeta.label.toLowerCase()}.
                </div>
              ) : (
                <div className="space-y-4">
                  {topExpenseCategories.map((item) => (
                    <div key={item.category} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-3 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-xs shrink-0"
                            style={{ backgroundColor: item.color }}
                          />
                          <span className={`font-semibold truncate ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                            {item.category}
                          </span>
                        </div>
                        <div className="flex items-center gap-2.5 shrink-0 tabular-nums">
                          <span className={`font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                            {formatMoney(item.amount, currency)}
                          </span>
                          <span className="text-slate-400 font-semibold w-10 text-right">
                            {item.percentage.toFixed(0)}%
                          </span>
                        </div>
                      </div>
                      <div className={`w-full h-1.5 rounded-full overflow-hidden ${isDark ? 'bg-slate-800' : 'bg-slate-100'}`}>
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.min(Math.max(item.percentage, 0), 100)}%`,
                            backgroundColor: item.color,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Compact Budget Progress Summary */}
            <div
              className={`p-6 rounded-3xl border shadow-xs flex flex-col justify-between gap-4 transition-colors duration-200 ${
                isDark
                  ? 'bg-slate-900/60 backdrop-blur-xl border-teal-500/20 text-slate-100 shadow-2xl shadow-black/40 ring-1 ring-white/5'
                  : 'bg-white border-slate-200/80 text-slate-900'
              }`}
            >
              <div className="flex items-center justify-between">
                <div>
                  <h3 className={`text-base font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                    Budget Progress
                  </h3>
                  <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                    Monthly category limits
                  </p>
                </div>
                <button
                  onClick={() => navigate('/analytics')}
                  className="text-xs font-semibold text-teal-500 hover:text-teal-400 transition-colors cursor-pointer"
                >
                  Manage
                </button>
              </div>

              {safeBudgets.length === 0 ? (
                <div className="py-5 flex flex-col items-center justify-center text-center gap-2">
                  <p className={`text-xs font-medium ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                    No budgets set
                  </p>
                  <button
                    type="button"
                    onClick={() => navigate('/analytics')}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-teal-500 hover:text-teal-400 transition-colors cursor-pointer"
                  >
                    <span>Set a budget</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {safeBudgets.slice(0, 3).map((b, idx) => {
                    const spent = (Number(b.spent) || 0) / rate;
                    const limit = (Number(b.limit) || 1) / rate;
                    const canonicalCat =
                      resolveCanonicalCategory(b.category_name || b.name, 'expense') ||
                      (b.category_name || b.name || 'Other Expense');
                    const color = getCategoryColorHex(canonicalCat, 'expense');
                    const pct = Math.min((spent / limit) * 100, 100);

                    return (
                      <div key={b.id || idx} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className={`font-semibold truncate ${isDark ? 'text-slate-200' : 'text-slate-700'}`}>
                            {canonicalCat}
                          </span>
                          <span className="text-slate-400 tabular-nums shrink-0">
                            {formatMoney(spent, currency)} / {formatMoney(limit, currency)}
                          </span>
                        </div>
                        <div className={`w-full h-1.5 rounded-full overflow-hidden ${isDark ? 'bg-slate-800' : 'bg-slate-100'}`}>
                          <div
                            className="h-full rounded-full"
                            style={{ width: `${pct}%`, backgroundColor: color }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Recent Activity Preview Section */}
          <div
            className={`p-6 rounded-3xl border shadow-xs space-y-4 transition-colors duration-200 ${
              isDark
                ? 'bg-slate-900/60 backdrop-blur-xl border-teal-500/20 text-slate-100 shadow-2xl shadow-black/40 ring-1 ring-white/5'
                : 'bg-white border-slate-200/80 text-slate-900'
            }`}
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className={`text-base font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  Recent Transactions
                </h3>
                <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  Latest entries in {activeRangeMeta.label.toLowerCase()}, sorted by timestamp.
                </p>
              </div>
              <button
                onClick={() => navigate('/transactions')}
                className="flex items-center gap-1 text-xs font-semibold text-teal-500 hover:text-teal-400 transition-colors cursor-pointer"
              >
                <span>View All</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className={`border-b text-xs font-bold ${isDark ? 'border-slate-800 text-slate-400' : 'border-slate-200 text-slate-400'}`}>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Description</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4 text-right">Amount ({currency})</th>
                  </tr>
                </thead>
                <tbody className={`divide-y text-xs ${isDark ? 'divide-slate-800 text-slate-300' : 'divide-slate-100 text-slate-700'}`}>
                  {recentTransactions.map((item, index) => {
                    const type = String(item.type || '').trim().toLowerCase();
                    const isIncome = type === 'income';
                    const isExpense = type === 'expense';
                    const scopedType = isIncome ? 'income' : 'expense';
                    const convertedAmount = (Number(item.amount) || 0) / rate;
                    const category =
                      resolveCanonicalCategory(item.category_name || item.category, scopedType) ||
                      (String(item.category_name || item.category || '').trim() || 'Other Expense');
                    const displayType = isIncome ? 'Income' : isExpense ? 'Expense' : 'Other';

                    return (
                      <tr key={item.id || index} className={`transition-colors ${isDark ? 'hover:bg-slate-800/50' : 'hover:bg-slate-50/80'}`}>
                        <td className="py-3 px-4 text-slate-400 whitespace-nowrap tabular-nums">
                          {item.transaction_date ? item.transaction_date.split(' ')[0] : 'N/A'}
                        </td>
                        <td className={`py-3 px-4 font-semibold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                          {String(item.title || '').trim() || 'Untitled transaction'}
                        </td>
                        <td className="py-3 px-4">
                          <span className={`inline-block px-2.5 py-1 rounded-md font-medium ring-1 ${getCategoryBadgeClasses(category, isDark, scopedType)}`}>
                            {category}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-block px-2.5 py-1 rounded-md font-bold text-[10px] uppercase tracking-wider ${
                              isIncome
                                ? isDark
                                  ? 'bg-emerald-950/50 text-emerald-400 border border-emerald-800/60'
                                  : 'bg-emerald-50 text-emerald-600 border border-emerald-200'
                                : isDark
                                  ? 'bg-rose-950/50 text-rose-400 border border-rose-800/60'
                                  : 'bg-rose-50 text-rose-600 border border-rose-200'
                            }`}
                          >
                            {displayType}
                          </span>
                        </td>
                        <td
                          className={`py-3 px-4 text-right font-semibold whitespace-nowrap tabular-nums ${
                            isIncome
                              ? 'text-emerald-400'
                              : isExpense
                                ? isDark
                                  ? 'text-slate-200'
                                  : 'text-slate-700'
                                : isDark
                                  ? 'text-slate-300'
                                  : 'text-slate-600'
                          }`}
                        >
                          {isIncome ? '+' : isExpense ? '-' : ''} {formatMoney(convertedAmount, currency)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default OverviewPage;