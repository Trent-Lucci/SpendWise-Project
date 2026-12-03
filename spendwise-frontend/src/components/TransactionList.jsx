import { useMemo, useState } from 'react';
import { deleteTransaction } from '../services/api';
import { useApp } from '../context/appContext';

export const TransactionList = ({ transactions, setData, onRefresh }) => {
  const { formatAmount } = useApp();
  
  // Filter states
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [selectedType, setSelectedType] = useState('ALL');

  // Sorting state
  const [sortBy, setSortBy] = useState('date-desc'); // 'date-desc' | 'date-asc' | 'amount-desc' | 'amount-asc' | 'title-asc'

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 8;

  const handleDelete = async (id) => {
    if (window.confirm('Delete this transaction?')) {
      setData((prevData) => ({
        ...prevData,
        transactions: prevData.transactions.filter((t) => t.id !== id),
      }));

      try {
        const res = await deleteTransaction(id);
        if (res.status === 'success') {
          onRefresh();
        } else {
          onRefresh();
        }
      } catch {
        onRefresh();
      }
    }
  };

  // 1. Filtering & Sorting Logic
  const processedTransactions = useMemo(() => {
    let result = transactions.filter((t) => {
      const matchesSearch = t.title.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesCategory = selectedCategory === 'ALL' || t.category_name === selectedCategory;
      const matchesType = selectedType === 'ALL' || t.type === selectedType;
      return matchesSearch && matchesCategory && matchesType;
    });

    // Apply Sorting
    return result.sort((a, b) => {
      if (sortBy === 'date-desc') {
        return new Date(b.transaction_date) - new Date(a.transaction_date);
      }
      if (sortBy === 'date-asc') {
        return new Date(a.transaction_date) - new Date(b.transaction_date);
      }
      if (sortBy === 'amount-desc') {
        return b.amount - a.amount;
      }
      if (sortBy === 'amount-asc') {
        return a.amount - b.amount;
      }
      if (sortBy === 'title-asc') {
        return a.title.localeCompare(b.title);
      }
      return 0;
    });
  }, [transactions, searchTerm, selectedCategory, selectedType, sortBy]);

  // 2. Pagination Calculation
  const totalPages = Math.ceil(processedTransactions.length / itemsPerPage) || 1;
  const startIndex = (currentPage - 1) * itemsPerPage;
  const paginatedTransactions = processedTransactions.slice(startIndex, startIndex + itemsPerPage);

  const uniqueCategories = Array.from(new Set(transactions.map((t) => t.category_name)));

  // Reset pagination when filters or sorting change
  const handleFilterChange = (setter, val) => {
    setter(val);
    setCurrentPage(1);
  };

  return (
    <div className="bg-white dark:bg-slate-900/90 dark:backdrop-blur-md p-6 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-800/80 transition-colors flex flex-col h-full">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
        <div>
          <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100">Recent Transactions</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">Filter, sort, and manage recorded transactions</p>
        </div>
        <span className="text-xs font-medium text-slate-400 dark:text-slate-500">
          Showing {processedTransactions.length} items
        </span>
      </div>

      {/* Filter and Sort Toolbar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 mb-4">
        <input
          type="text"
          placeholder="Search by title..."
          value={searchTerm}
          onChange={(e) => handleFilterChange(setSearchTerm, e.target.value)}
          className="px-3 py-1.5 border border-slate-200 dark:border-slate-700 rounded-lg text-xs bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 focus:outline-teal-500"
        />
        <select
          value={selectedType}
          onChange={(e) => handleFilterChange(setSelectedType, e.target.value)}
          className="px-3 py-1.5 border border-slate-200 dark:border-slate-700 rounded-lg text-xs bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 focus:outline-teal-500 cursor-pointer"
        >
          <option value="ALL">All Types</option>
          <option value="income">Income</option>
          <option value="expense">Expense</option>
        </select>
        <select
          value={selectedCategory}
          onChange={(e) => handleFilterChange(setSelectedCategory, e.target.value)}
          className="px-3 py-1.5 border border-slate-200 dark:border-slate-700 rounded-lg text-xs bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 focus:outline-teal-500 cursor-pointer"
        >
          <option value="ALL">All Categories</option>
          {uniqueCategories.map((cat, idx) => (
            <option key={idx} value={cat}>
              {cat}
            </option>
          ))}
        </select>
        <select
          value={sortBy}
          onChange={(e) => handleFilterChange(setSortBy, e.target.value)}
          className="px-3 py-1.5 border border-slate-200 dark:border-slate-700 rounded-lg text-xs bg-slate-50 dark:bg-slate-800/80 text-teal-700 dark:text-teal-300 font-semibold border-teal-200 dark:border-teal-800/50 rounded-lg focus:outline-teal-500 cursor-pointer"
        >
          <option value="date-desc">Sort by: Date (Newest First)</option>
          <option value="date-asc">Sort by: Date (Oldest First)</option>
          <option value="amount-desc">Sort by: Amount (High to Low)</option>
          <option value="amount-asc">Sort by: Amount (Low to High)</option>
          <option value="title-asc">Sort by: Title (A-Z)</option>
        </select>
      </div>

      {/* Transactions List */}
      <div className="flex-1 min-h-[320px]">
        {paginatedTransactions.length === 0 ? (
          <div className="h-64 flex items-center justify-center text-xs text-slate-400 dark:text-slate-500">
            No matching transactions found.
          </div>
        ) : (
          <div className="space-y-2">
            {paginatedTransactions.map((t) => (
              <div
                key={t.id}
                className="flex items-center justify-between p-3 rounded-xl border border-slate-100 dark:border-slate-800 hover:border-slate-200 dark:hover:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40 transition-colors"
              >
                <div>
                  <h4 className="text-sm font-semibold text-slate-800 dark:text-slate-200">{t.title}</h4>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300">
                      {t.category_name}
                    </span>
                    <span className="text-[10px] text-slate-400 dark:text-slate-500">{t.transaction_date}</span>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <span
                    className={`text-sm font-bold ${
                      t.type === 'income' ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-800 dark:text-slate-100'
                    }`}
                  >
                    {t.type === 'income' ? '+' : '-'}{formatAmount(t.amount)}
                  </span>
                  <button
                    onClick={() => handleDelete(t.id)}
                    className="text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors p-1 cursor-pointer"
                    title="Delete item"
                  >
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      className="h-4 w-4"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                      />
                    </svg>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Pagination Controls */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-4 mt-2 border-t border-slate-100 dark:border-slate-800">
          <button
            onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
            disabled={currentPage === 1}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-colors"
          >
            ← Previous
          </button>
          
          <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
            Page <strong className="text-slate-800 dark:text-slate-200">{currentPage}</strong> of {totalPages}
          </span>

          <button
            onClick={() => setCurrentPage((prev) => Math.min(prev + 1, totalPages))}
            disabled={currentPage === totalPages}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-colors"
          >
            Next →
          </button>
        </div>
      )}
    </div>
  );
};