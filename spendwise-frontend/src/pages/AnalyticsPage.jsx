import { AnalyticsCharts } from '../components/AnalyticsCharts';
import { BudgetProgress } from '../components/BudgetProgress';

export const AnalyticsPage = ({ transactions = [], budgets = [], currency = 'KES', rate = 1, theme = 'light' }) => {
  const isDark = theme === 'dark';

  return (
    <div className="space-y-6">
      <div>
        <h1 className={`text-2xl font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>Analytics & Budgets</h1>
        <p className={`text-xs mt-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
          Visual spending breakdowns and category limit tracking.
        </p>
      </div>

      {/* Analytics Charts */}
      <AnalyticsCharts transactions={transactions} currency={currency} rate={rate} theme={theme} />

      {/* Category Budget Progress */}
      <BudgetProgress budgets={budgets} transactions={transactions} currency={currency} rate={rate} theme={theme} />
    </div>
  );
};

export default AnalyticsPage;