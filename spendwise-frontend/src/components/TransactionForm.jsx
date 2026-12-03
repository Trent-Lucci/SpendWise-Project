import { useMemo, useState } from 'react';

const DEFAULT_INCOME_CATEGORIES = ['Freelance', 'Salary', 'Investments', 'Bonus', 'Other Income'];
const DEFAULT_EXPENSE_CATEGORIES = [
  'Food & Dining', 
  'Transport', 
  'Entertainment', 
  'Utilities', 
  'Rent', 
  'Shopping', 
  'Healthcare', 
  'Subscriptions', 
  'Uncategorized'
];

export const TransactionForm = ({ categories = [], onAddTransaction }) => {
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [type, setType] = useState('expense');
  const [categoryName, setCategoryName] = useState('Uncategorized');

  const activeCategories = useMemo(() => {
    const rawCategories = categories.map((c) => (typeof c === 'string' ? c : c.name || c.category_name));

    if (type === 'income') {
      return Array.from(new Set([...DEFAULT_INCOME_CATEGORIES, ...rawCategories.filter(c => 
        ['Freelance', 'Salary', 'Investments', 'Bonus', 'Income'].includes(c)
      )]));
    } else {
      return Array.from(new Set([...DEFAULT_EXPENSE_CATEGORIES, ...rawCategories.filter(c => 
        !['Freelance', 'Salary', 'Investments', 'Bonus', 'Income'].includes(c)
      )]));
    }
  }, [categories, type]);

  const selectedCategory = activeCategories.includes(categoryName)
    ? categoryName
    : activeCategories[0] || '';

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!title || !amount || parseFloat(amount) <= 0) return;

    onAddTransaction({
      title,
      amount: parseFloat(amount),
      type,
      category_name: selectedCategory,
      transaction_date: new Date().toISOString().split('T')[0],
    });

    setTitle('');
    setAmount('');
    setType('expense');
    setCategoryName('Food & Dining');
  };

  return (
    <div className="bg-white dark:bg-slate-900/90 dark:backdrop-blur-md p-6 rounded-2xl border border-slate-100 dark:border-slate-800/80 shadow-sm">
      <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100 mb-4">Log New Transaction</h3>
      
      <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div>
          <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1.5">Title</label>
          <input
            type="text"
            placeholder="e.g. Freelance Client, Supermarket"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full px-3.5 py-2.5 border border-slate-200 dark:border-slate-700 rounded-xl text-sm bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 focus:outline-teal-500 font-medium"
            required
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1.5">Amount</label>
          <input
            type="number"
            step="0.01"
            placeholder="0.00"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="w-full px-3.5 py-2.5 border border-slate-200 dark:border-slate-700 rounded-xl text-sm bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 focus:outline-teal-500 font-medium"
            required
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1.5">Type</label>
          <select
            value={type}
            onChange={(e) => setType(e.target.value)}
            className="w-full px-3.5 py-2.5 border border-slate-200 dark:border-slate-700 rounded-xl text-sm bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 focus:outline-teal-500 cursor-pointer font-bold"
          >
            <option value="expense">Expense</option>
            <option value="income">Income</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1.5">Category</label>
          <select
            value={selectedCategory}
            onChange={(e) => setCategoryName(e.target.value)}
            className="w-full px-3.5 py-2.5 border border-slate-200 dark:border-slate-700 rounded-xl text-sm bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 focus:outline-teal-500 cursor-pointer font-medium"
          >
            {activeCategories.map((cat, idx) => (
              <option key={idx} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-end">
          <button
            type="submit"
            className="w-full py-2.5 bg-teal-600 hover:bg-teal-500 text-white font-bold rounded-xl text-sm transition-colors cursor-pointer shadow-sm"
          >
            Add Record
          </button>
        </div>
      </form>
    </div>
  );
};