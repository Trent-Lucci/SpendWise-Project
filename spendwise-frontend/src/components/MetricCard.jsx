import { useApp } from '../context/appContext';

export const MetricCard = ({ label, amount, type }) => {
  const { formatAmount } = useApp();

  const isIncome = type === 'income';
  const isExpense = type === 'expense';

  return (
    <div className="bg-white dark:bg-slate-800 p-6 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700">
      <p className="text-xs font-semibold text-slate-400 dark:text-slate-400 uppercase tracking-wider mb-1">
        {label}
      </p>
      <h2
        className={`text-2xl font-bold ${
          isIncome
            ? 'text-emerald-600 dark:text-emerald-400'
            : isExpense
            ? 'text-rose-600 dark:text-rose-400'
            : 'text-slate-900 dark:text-white'
        }`}
      >
        {formatAmount(amount)}
      </h2>
    </div>
  );
};