import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ChevronDown,
  ChevronUp,
  Plus,
  Search,
  Pencil,
  Trash2,
  ArrowUpDown,
  RotateCcw,
  X,
} from 'lucide-react';
import { CSVUploader } from '../components/CSVUploader';
import {
  EXPENSE_CATEGORY_NAMES,
  INCOME_CATEGORY_NAMES,
  getCategoriesByType,
  getCategoryBadgeClasses,
  resolveCanonicalCategory,
} from '../config/categories';
import { deleteTransactionById, updateTransaction } from '../services/api';

const ALL_SHARED_CATEGORIES = [...EXPENSE_CATEGORY_NAMES, ...INCOME_CATEGORY_NAMES];

const isValidDateInput = (value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || '').trim())) return false;
  const ms = Date.parse(`${value}T00:00:00`);
  return Number.isFinite(ms);
};

export const TransactionsPage = ({
  transactions = [],
  loading,
  currency = 'KES',
  rate = 1,
  onUploadSuccess,
  onExportCSV,
  theme = 'light',
}) => {
  const isDark = theme === 'dark';
  const [searchParams, setSearchParams] = useSearchParams();

  // URL-persisted filter, sort, and pagination state
  const urlSearch = searchParams.get('q') || '';
  const typeFilter = searchParams.get('type') || 'all';
  const categoryFilter = searchParams.get('category') || 'all';
  const dateFrom = searchParams.get('from') || '';
  const dateTo = searchParams.get('to') || '';
  const sortBy = searchParams.get('sort') || 'date';
  const sortDir = searchParams.get('dir') === 'asc' ? 'asc' : 'desc';
  const pageSize = [25, 50, 100].includes(Number(searchParams.get('size')))
    ? Number(searchParams.get('size'))
    : 25;
  const currentPage = Math.max(1, Number(searchParams.get('page')) || 1);

  const [searchInput, setSearchInput] = useState(urlSearch);
  useEffect(() => {
    setSearchInput(urlSearch);
  }, [urlSearch]);

  const updateParams = (updates, resetPage = true) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(updates).forEach(([key, val]) => {
      if (val === '' || val === null || val === undefined || val === 'all' || (key === 'size' && val === 25)) {
        next.delete(key);
      } else {
        next.set(key, String(val));
      }
    });
    if (resetPage) {
      next.delete('page');
    }
    setSearchParams(next, { replace: true });
  };

  // Debounce search input before writing to URL query string
  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchInput !== urlSearch) {
        updateParams({ q: searchInput.trim() }, true);
      }
    }, 250);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput, urlSearch]);

  // Collapsible Add Manual Transaction (collapsed by default)
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [type, setType] = useState('expense');
  const [category, setCategory] = useState(EXPENSE_CATEGORY_NAMES[0]);
  const [date, setDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState(null);

  // Row selection, edit modal, delete confirmation, and undo toast
  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkCategory, setBulkCategory] = useState(EXPENSE_CATEGORY_NAMES[0]);
  const [bulkBusy, setBulkBusy] = useState(false);

  const [editingTx, setEditingTx] = useState(null);
  const [editTitle, setEditTitle] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const [editType, setEditType] = useState('expense');
  const [editCategory, setEditCategory] = useState(EXPENSE_CATEGORY_NAMES[0]);
  const [editDate, setEditDate] = useState('');
  const [editError, setEditError] = useState(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const [pendingDelete, setPendingDelete] = useState(null); // { mode: 'single' | 'bulk', ids: [], label: '' }
  const [deleting, setDeleting] = useState(false);
  const [undoItem, setUndoItem] = useState(null); // restored transaction payload for undo

  useEffect(() => {
    if (!editingTx && !pendingDelete) return;
    const handleKey = (e) => {
      if (e.key === 'Escape') {
        setEditingTx(null);
        setPendingDelete(null);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [editingTx, pendingDelete]);

  const handleTypeChange = (newType) => {
    setType(newType);
    setCategory(getCategoriesByType(newType)[0]);
  };

  const activeCategories = getCategoriesByType(type);

  const handleManualSubmit = async (e) => {
    e.preventDefault();
    setFormError(null);

    const parsedAmount = Number(amount);
    if (!title.trim()) {
      setFormError('Description is required.');
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setFormError('Amount must be a positive number.');
      return;
    }
    if (!isValidDateInput(date)) {
      setFormError('Please enter a valid date (YYYY-MM-DD).');
      return;
    }

    setSubmitting(true);
    try {
      const userId = localStorage.getItem('user_id') || localStorage.getItem('spendwise_user_id');
      const baseAmountKES = parsedAmount * rate;
      const canonicalCategory = resolveCanonicalCategory(category, type) || activeCategories[0];

      const response = await fetch('http://localhost/spendwise-backend/api/transactions.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: userId,
          title: title.trim(),
          amount: baseAmountKES,
          category: canonicalCategory,
          type,
          transaction_date: `${date} 00:00:00`,
        }),
      });

      const result = await response.json();
      if (response.ok && result.status === 'success') {
        setTitle('');
        setAmount('');
        if (onUploadSuccess) onUploadSuccess();
      } else {
        setFormError(result.message || 'Failed to save transaction.');
      }
    } catch (err) {
      console.error('Manual entry error:', err);
      setFormError('Network error: Could not reach backend server.');
    } finally {
      setSubmitting(false);
    }
  };

  // Normalized & filtered list
  const normalizedRows = useMemo(() => {
    const safeList = Array.isArray(transactions) ? transactions : [];
    return safeList.map((item, idx) => {
      const normalizedType = String(item.type || '').toLowerCase() === 'income' ? 'income' : 'expense';
      const canonicalCategory =
        resolveCanonicalCategory(item.category_name || item.category, normalizedType) ||
        (normalizedType === 'income' ? 'Other Income' : 'Other Expense');
      const dateStr = item.transaction_date ? String(item.transaction_date).split(' ')[0] : '';
      const rawDateMs = item.transaction_date
        ? Date.parse(String(item.transaction_date).replace(' ', 'T'))
        : NaN;
      const createdMs = item.created_at
        ? Date.parse(String(item.created_at).replace(' ', 'T'))
        : NaN;

      return {
        ...item,
        _rowKey: item.id ?? `row-${idx}`,
        _type: normalizedType,
        _category: canonicalCategory,
        _dateStr: dateStr,
        _dateMs: Number.isFinite(rawDateMs) ? rawDateMs : 0,
        _createdMs: Number.isFinite(createdMs) ? createdMs : 0,
        _amountKES: Math.abs(Number(item.amount) || 0),
        _titleLower: String(item.title || '').toLowerCase(),
      };
    });
  }, [transactions]);

  const filteredAndSortedRows = useMemo(() => {
    const q = urlSearch.trim().toLowerCase();
    const fromMs = dateFrom && isValidDateInput(dateFrom) ? Date.parse(`${dateFrom}T00:00:00`) : null;
    const toMs = dateTo && isValidDateInput(dateTo) ? Date.parse(`${dateTo}T23:59:59`) : null;

    const filtered = normalizedRows.filter((row) => {
      if (q && !row._titleLower.includes(q)) return false;
      if (typeFilter !== 'all' && row._type !== typeFilter) return false;
      if (categoryFilter !== 'all' && row._category !== categoryFilter) return false;
      if (fromMs !== null && row._dateMs < fromMs) return false;
      if (toMs !== null && row._dateMs > toMs) return false;
      return true;
    });

    const dirMultiplier = sortDir === 'asc' ? 1 : -1;

    return [...filtered].sort((a, b) => {
      if (sortBy === 'description') {
        return a._titleLower.localeCompare(b._titleLower) * dirMultiplier;
      }
      if (sortBy === 'category') {
        return a._category.localeCompare(b._category) * dirMultiplier;
      }
      if (sortBy === 'amount') {
        return (a._amountKES - b._amountKES) * dirMultiplier;
      }
      // Default: date with full timestamp tiebreaker
      if (a._dateMs !== b._dateMs) return (a._dateMs - b._dateMs) * dirMultiplier;
      if (a._createdMs !== b._createdMs) return (a._createdMs - b._createdMs) * dirMultiplier;
      return ((Number(a.id) || 0) - (Number(b.id) || 0)) * dirMultiplier;
    });
  }, [normalizedRows, urlSearch, typeFilter, categoryFilter, dateFrom, dateTo, sortBy, sortDir]);

  const totalFilteredCount = filteredAndSortedRows.length;
  const totalPages = Math.max(1, Math.ceil(totalFilteredCount / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const paginatedRows = filteredAndSortedRows.slice(startIdx, startIdx + pageSize);

  const toggleSort = (col) => {
    if (sortBy === col) {
      updateParams({ sort: col, dir: sortDir === 'asc' ? 'desc' : 'asc' }, false);
    } else {
      updateParams({ sort: col, dir: col === 'date' || col === 'amount' ? 'desc' : 'asc' }, false);
    }
  };

  const renderSortIcon = (col) => {
    if (sortBy !== col) return <ArrowUpDown className="w-3 h-3 opacity-40 inline ml-1" />;
    return sortDir === 'asc' ? (
      <ChevronUp className="w-3.5 h-3.5 text-teal-500 inline ml-1" />
    ) : (
      <ChevronDown className="w-3.5 h-3.5 text-teal-500 inline ml-1" />
    );
  };

  // Selection helpers
  const pageIds = paginatedRows.map((r) => r.id).filter((id) => id !== undefined && id !== null);
  const allPageSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.includes(id));

  const toggleSelectAllOnPage = () => {
    if (allPageSelected) {
      setSelectedIds((prev) => prev.filter((id) => !pageIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...pageIds])));
    }
  };

  const toggleRowSelect = (id) => {
    if (id === undefined || id === null) return;
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  // Edit modal handlers
  const openEditModal = (row) => {
    const displayAmt = ((Number(row.amount) || 0) / rate).toFixed(2);
    setEditingTx(row);
    setEditTitle(row.title || '');
    setEditAmount(displayAmt);
    setEditType(row._type);
    setEditCategory(row._category);
    setEditDate(row._dateStr || new Date().toISOString().split('T')[0]);
    setEditError(null);
  };

  const handleEditTypeChange = (nextType) => {
    setEditType(nextType);
    setEditCategory(getCategoriesByType(nextType)[0]);
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    setEditError(null);
    const parsedAmt = Number(editAmount);
    if (!editTitle.trim()) {
      setEditError('Description is required.');
      return;
    }
    if (!Number.isFinite(parsedAmt) || parsedAmt <= 0) {
      setEditError('Amount must be greater than zero.');
      return;
    }
    if (!isValidDateInput(editDate)) {
      setEditError('Please enter a valid date.');
      return;
    }

    setSavingEdit(true);
    try {
      const canonical = resolveCanonicalCategory(editCategory, editType) || getCategoriesByType(editType)[0];
      const res = await updateTransaction({
        id: editingTx.id,
        title: editTitle.trim(),
        amount: parsedAmt * rate,
        type: editType,
        category: canonical,
        transaction_date: `${editDate} 00:00:00`,
      });
      if (res && res.status === 'success') {
        setEditingTx(null);
        if (onUploadSuccess) onUploadSuccess();
      } else {
        setEditError(res?.message || 'Failed to update transaction.');
      }
    } finally {
      setSavingEdit(false);
    }
  };

  // Bulk recategorize
  const handleBulkRecategorize = async () => {
    if (!selectedIds.length) return;
    setBulkBusy(true);
    try {
      const targetDef = ALL_SHARED_CATEGORIES.includes(bulkCategory) ? bulkCategory : EXPENSE_CATEGORY_NAMES[0];
      const isIncCat = INCOME_CATEGORY_NAMES.includes(targetDef);
      const targetType = isIncCat ? 'income' : 'expense';

      for (const id of selectedIds) {
        const original = normalizedRows.find((r) => r.id === id);
        if (!original) continue;
        await updateTransaction({
          id,
          title: original.title,
          amount: original._amountKES,
          type: targetType,
          category: targetDef,
          transaction_date: original.transaction_date || `${original._dateStr} 00:00:00`,
        });
      }
      setSelectedIds([]);
      if (onUploadSuccess) onUploadSuccess();
    } finally {
      setBulkBusy(false);
    }
  };

  // Confirm delete (single or bulk) + Undo for single delete
  const requestSingleDelete = (row) => {
    setPendingDelete({
      mode: 'single',
      ids: [row.id],
      record: row,
      label: `Delete "${row.title}" (${currency} ${((Number(row.amount) || 0) / rate).toFixed(2)})?`,
    });
  };

  const requestBulkDelete = () => {
    if (!selectedIds.length) return;
    setPendingDelete({
      mode: 'bulk',
      ids: [...selectedIds],
      label: `Delete ${selectedIds.length} selected transaction(s)?`,
    });
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      if (pendingDelete.mode === 'single' && pendingDelete.record) {
        const res = await deleteTransactionById(pendingDelete.record.id);
        if (res && res.status === 'success') {
          setUndoItem({
            title: pendingDelete.record.title,
            amount: pendingDelete.record._amountKES,
            type: pendingDelete.record._type,
            category: pendingDelete.record._category,
            transaction_date: pendingDelete.record.transaction_date || `${pendingDelete.record._dateStr} 00:00:00`,
          });
          setSelectedIds((prev) => prev.filter((id) => id !== pendingDelete.record.id));
          if (onUploadSuccess) onUploadSuccess();
        }
      } else {
        for (const id of pendingDelete.ids) {
          await deleteTransactionById(id);
        }
        setSelectedIds((prev) => prev.filter((id) => !pendingDelete.ids.includes(id)));
        if (onUploadSuccess) onUploadSuccess();
      }
      setPendingDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  const handleUndoDelete = async () => {
    if (!undoItem) return;
    const userId = localStorage.getItem('user_id') || localStorage.getItem('spendwise_user_id') || 1;
    const response = await fetch('http://localhost/spendwise-backend/api/transactions.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user_id: userId, ...undoItem }),
    });
    const result = await response.json();
    if (response.ok && result.status === 'success') {
      setUndoItem(null);
      if (onUploadSuccess) onUploadSuccess();
    }
  };

  const inputClass = `w-full px-3 py-2 rounded-xl border text-xs font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-teal-500 ${
    isDark
      ? 'bg-slate-800 border-slate-700 text-white placeholder-slate-400'
      : 'bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400'
  }`;

  const labelClass = `block text-[11px] font-semibold uppercase tracking-wider mb-1 ${
    isDark ? 'text-slate-400' : 'text-slate-500'
  }`;

  const cardClass = `p-6 rounded-3xl border shadow-xs transition-colors duration-200 ${
    isDark ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-white border-slate-200/80 text-slate-900'
  }`;

  return (
    <div className="space-y-6">
      {/* CSV Statement Uploader with Preview, Mapping & Deduplication */}
      <CSVUploader
        existingTransactions={normalizedRows}
        onUploadSuccess={onUploadSuccess}
        onExportCSV={onExportCSV}
        theme={theme}
      />

      {/* Undo Toast Banner after Single Delete */}
      {undoItem && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-slate-900 text-white dark:bg-slate-800 border border-slate-700 text-xs"
        >
          <span>Deleted &ldquo;{undoItem.title}&rdquo;.</span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleUndoDelete}
              className="inline-flex items-center gap-1 font-bold text-teal-400 hover:text-teal-300 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Undo</span>
            </button>
            <button
              type="button"
              onClick={() => setUndoItem(null)}
              aria-label="Dismiss undo notification"
              className="text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Collapsible Manual Transaction Entry (Collapsed by Default) */}
      <section className={`${cardClass} space-y-4`}>
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className={`text-base font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
              Manual Transaction Entry
            </h3>
            <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Log an individual income or expense record in {currency}.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setIsAddOpen((prev) => !prev)}
            aria-expanded={isAddOpen}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-teal-600 hover:bg-teal-500 text-white transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-teal-400"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isAddOpen ? 'Hide form' : 'Add transaction'}</span>
          </button>
        </div>

        {isAddOpen && (
          <form onSubmit={handleManualSubmit} className="pt-2 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-4 items-end">
            <div className="lg:col-span-2">
              <label htmlFor="manual-date" className={labelClass}>Date</label>
              <input
                id="manual-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
                className={inputClass}
              />
            </div>

            <div className="lg:col-span-2">
              <label htmlFor="manual-type" className={labelClass}>Type</label>
              <select
                id="manual-type"
                value={type}
                onChange={(e) => handleTypeChange(e.target.value)}
                className={inputClass}
              >
                <option value="expense">Expense (-)</option>
                <option value="income">Income (+)</option>
              </select>
            </div>

            <div className="lg:col-span-2">
              <label htmlFor="manual-category" className={labelClass}>Category</label>
              <select
                id="manual-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className={inputClass}
              >
                {activeCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-3">
              <label htmlFor="manual-desc" className={labelClass}>Description</label>
              <input
                id="manual-desc"
                type="text"
                placeholder={type === 'income' ? 'e.g., Monthly Salary' : 'e.g., Supermarket Groceries'}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                className={inputClass}
              />
            </div>

            <div className="lg:col-span-2">
              <label htmlFor="manual-amount" className={labelClass}>Amount ({currency})</label>
              <input
                id="manual-amount"
                type="number"
                step="0.01"
                min="0.01"
                placeholder="0.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
                className={inputClass}
              />
            </div>

            <div className="lg:col-span-1">
              <button
                type="submit"
                disabled={submitting}
                className="w-full px-3 py-2 bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer disabled:opacity-60"
              >
                {submitting ? '...' : 'Save'}
              </button>
            </div>

            {formError && (
              <p role="alert" className="lg:col-span-12 text-xs font-semibold text-rose-500">
                {formError}
              </p>
            )}
          </form>
        )}
      </section>

      {/* Transaction History Table with Search, Filters, Sorting, Bulk Bar & Pagination */}
      <section className={`${cardClass} space-y-4`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className={`text-base font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
              Transaction History
            </h3>
            <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Search, filter, sort, and manage records.
            </p>
          </div>
          <span className={`text-xs font-semibold tabular-nums ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
            Showing {paginatedRows.length} of {totalFilteredCount} item(s)
          </span>
        </div>

        {/* Search & Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 pt-1">
          <div className="lg:col-span-4 relative">
            <label htmlFor="tx-search" className="sr-only">Search description</label>
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="tx-search"
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search description..."
              className={`${inputClass} pl-8`}
            />
          </div>

          <div className="lg:col-span-2">
            <label htmlFor="tx-filter-type" className="sr-only">Filter by type</label>
            <select
              id="tx-filter-type"
              value={typeFilter}
              onChange={(e) => updateParams({ type: e.target.value, category: 'all' })}
              className={inputClass}
            >
              <option value="all">All Types</option>
              <option value="expense">Expense</option>
              <option value="income">Income</option>
            </select>
          </div>

          <div className="lg:col-span-2">
            <label htmlFor="tx-filter-category" className="sr-only">Filter by category</label>
            <select
              id="tx-filter-category"
              value={categoryFilter}
              onChange={(e) => updateParams({ category: e.target.value })}
              className={inputClass}
            >
              <option value="all">All Categories</option>
              {(typeFilter === 'income'
                ? INCOME_CATEGORY_NAMES
                : typeFilter === 'expense'
                  ? EXPENSE_CATEGORY_NAMES
                  : ALL_SHARED_CATEGORIES
              ).map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <label htmlFor="tx-date-from" className="sr-only">From date</label>
            <input
              id="tx-date-from"
              type="date"
              value={dateFrom}
              onChange={(e) => updateParams({ from: e.target.value })}
              aria-label="Start date"
              className={inputClass}
            />
          </div>

          <div className="lg:col-span-2 flex items-center gap-2">
            <label htmlFor="tx-date-to" className="sr-only">To date</label>
            <input
              id="tx-date-to"
              type="date"
              value={dateTo}
              onChange={(e) => updateParams({ to: e.target.value })}
              aria-label="End date"
              className={inputClass}
            />
          </div>
        </div>

        {/* Bulk Action Bar */}
        {selectedIds.length > 0 && (
          <div
            className={`flex flex-wrap items-center justify-between gap-3 p-3 rounded-2xl border text-xs ${
              isDark
                ? 'bg-teal-950/30 border-teal-800/60 text-teal-100'
                : 'bg-teal-50/80 border-teal-200 text-slate-900'
            }`}
          >
            <span className="font-bold tabular-nums">{selectedIds.length} selected</span>
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="bulk-cat-select" className="sr-only">Bulk category</label>
              <select
                id="bulk-cat-select"
                value={bulkCategory}
                onChange={(e) => setBulkCategory(e.target.value)}
                className={inputClass}
              >
                {ALL_SHARED_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={bulkBusy}
                onClick={handleBulkRecategorize}
                className="px-3 py-2 rounded-xl font-bold bg-teal-600 hover:bg-teal-500 text-white disabled:opacity-50 cursor-pointer"
              >
                Recategorize
              </button>
              <button
                type="button"
                disabled={bulkBusy}
                onClick={requestBulkDelete}
                className="px-3 py-2 rounded-xl font-bold bg-rose-600 hover:bg-rose-500 text-white disabled:opacity-50 cursor-pointer"
              >
                Delete Selected
              </button>
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="px-2.5 py-2 rounded-xl font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
              >
                Clear
              </button>
            </div>
          </div>
        )}

        {loading ? (
          <div className="py-12 text-center text-xs text-slate-400">Loading transactions...</div>
        ) : paginatedRows.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-400">
            No matching transactions found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr
                  className={`border-b text-xs font-bold ${
                    isDark ? 'border-slate-800 text-slate-400' : 'border-slate-200 text-slate-500'
                  }`}
                >
                  <th className="py-3 px-3 w-10">
                    <input
                      type="checkbox"
                      checked={allPageSelected}
                      onChange={toggleSelectAllOnPage}
                      aria-label="Select all rows on current page"
                      className="rounded border-slate-300 text-teal-600 focus:ring-teal-500 cursor-pointer"
                    />
                  </th>
                  <th className="py-3 px-3">
                    <button
                      type="button"
                      onClick={() => toggleSort('date')}
                      className="font-bold hover:text-teal-500 cursor-pointer inline-flex items-center"
                    >
                      Date {renderSortIcon('date')}
                    </button>
                  </th>
                  <th className="py-3 px-3">
                    <button
                      type="button"
                      onClick={() => toggleSort('description')}
                      className="font-bold hover:text-teal-500 cursor-pointer inline-flex items-center"
                    >
                      Description {renderSortIcon('description')}
                    </button>
                  </th>
                  <th className="py-3 px-3">
                    <button
                      type="button"
                      onClick={() => toggleSort('category')}
                      className="font-bold hover:text-teal-500 cursor-pointer inline-flex items-center"
                    >
                      Category {renderSortIcon('category')}
                    </button>
                  </th>
                  <th className="py-3 px-3">Type</th>
                  <th className="py-3 px-3 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort('amount')}
                      className="font-bold hover:text-teal-500 cursor-pointer inline-flex items-center ml-auto"
                    >
                      Amount ({currency}) {renderSortIcon('amount')}
                    </button>
                  </th>
                  <th className="py-3 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody
                className={`divide-y text-xs ${
                  isDark ? 'divide-slate-800 text-slate-300' : 'divide-slate-100 text-slate-700'
                }`}
              >
                {paginatedRows.map((item) => {
                  const isIncome = item._type === 'income';
                  const convertedAmount = item._amountKES / rate;
                  const isSelected = item.id !== undefined && selectedIds.includes(item.id);

                  return (
                    <tr
                      key={item._rowKey}
                      className={`transition-colors ${
                        isDark ? 'hover:bg-slate-800/50' : 'hover:bg-slate-50/80'
                      }`}
                    >
                      <td className="py-3 px-3">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleRowSelect(item.id)}
                          aria-label={`Select ${item.title}`}
                          className="rounded border-slate-300 text-teal-600 focus:ring-teal-500 cursor-pointer"
                        />
                      </td>
                      <td className="py-3 px-3 text-slate-400 whitespace-nowrap tabular-nums">
                        {item._dateStr || 'N/A'}
                      </td>
                      <td className={`py-3 px-3 font-semibold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                        {item.title}
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`inline-block px-2.5 py-1 rounded-md font-medium ring-1 ${getCategoryBadgeClasses(
                            item._category,
                            isDark,
                            item._type
                          )}`}
                        >
                          {item._category}
                        </span>
                      </td>
                      <td className="py-3 px-3">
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
                          {item._type}
                        </span>
                      </td>
                      <td
                        className={`py-3 px-3 text-right font-bold whitespace-nowrap tabular-nums ${
                          isIncome ? 'text-emerald-500' : isDark ? 'text-white' : 'text-slate-900'
                        }`}
                      >
                        {isIncome ? '+' : '-'} {currency}{' '}
                        {convertedAmount.toLocaleString('en-US', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            aria-label={`Edit ${item.title}`}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-teal-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => requestSingleDelete(item)}
                            aria-label={`Delete ${item.title}`}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-xs">
          <div className="flex items-center gap-2">
            <label htmlFor="tx-page-size" className="text-slate-400">
              Rows per page:
            </label>
            <select
              id="tx-page-size"
              value={pageSize}
              onChange={(e) => updateParams({ size: Number(e.target.value), page: 1 }, false)}
              className={`px-2.5 py-1 rounded-xl border text-xs font-semibold ${
                isDark
                  ? 'bg-slate-800 border-slate-700 text-white'
                  : 'bg-slate-50 border-slate-200 text-slate-900'
              }`}
            >
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
          </div>

          <div className="flex items-center gap-2 tabular-nums">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => updateParams({ page: safePage - 1 }, false)}
              className={`px-3 py-1.5 rounded-xl border font-semibold disabled:opacity-40 cursor-pointer ${
                isDark ? 'border-slate-700 bg-slate-800 text-slate-200' : 'border-slate-200 bg-white text-slate-700'
              }`}
            >
              Previous
            </button>
            <span className="px-2 font-semibold text-slate-400">
              Page {safePage} of {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => updateParams({ page: safePage + 1 }, false)}
              className={`px-3 py-1.5 rounded-xl border font-semibold disabled:opacity-40 cursor-pointer ${
                isDark ? 'border-slate-700 bg-slate-800 text-slate-200' : 'border-slate-200 bg-white text-slate-700'
              }`}
            >
              Next
            </button>
          </div>
        </div>
      </section>

      {/* Edit Transaction Modal */}
      {editingTx && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-tx-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
        >
          <div
            className={`w-full max-w-md rounded-3xl border p-6 space-y-4 shadow-xl ${
              isDark ? 'bg-slate-900 border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-900'
            }`}
          >
            <div className="flex items-center justify-between border-b border-slate-200/70 dark:border-slate-800 pb-3">
              <h3 id="edit-tx-title" className="text-base font-bold">
                Edit Transaction
              </h3>
              <button
                type="button"
                onClick={() => setEditingTx(null)}
                aria-label="Close edit modal"
                className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-3">
              <div>
                <label htmlFor="edit-tx-date" className={labelClass}>Date</label>
                <input
                  id="edit-tx-date"
                  type="date"
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                  required
                  className={inputClass}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="edit-tx-type" className={labelClass}>Type</label>
                  <select
                    id="edit-tx-type"
                    value={editType}
                    onChange={(e) => handleEditTypeChange(e.target.value)}
                    className={inputClass}
                  >
                    <option value="expense">Expense (-)</option>
                    <option value="income">Income (+)</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="edit-tx-cat" className={labelClass}>Category</label>
                  <select
                    id="edit-tx-cat"
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value)}
                    className={inputClass}
                  >
                    {getCategoriesByType(editType).map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="edit-tx-desc" className={labelClass}>Description</label>
                <input
                  id="edit-tx-desc"
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  required
                  className={inputClass}
                />
              </div>

              <div>
                <label htmlFor="edit-tx-amt" className={labelClass}>Amount ({currency})</label>
                <input
                  id="edit-tx-amt"
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={editAmount}
                  onChange={(e) => setEditAmount(e.target.value)}
                  required
                  className={inputClass}
                />
              </div>

              {editError && (
                <p role="alert" className="text-xs font-semibold text-rose-500">
                  {editError}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingTx(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-teal-600 hover:bg-teal-500 text-white disabled:opacity-50 cursor-pointer"
                >
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal (Single or Bulk) */}
      {pendingDelete && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-confirm-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
        >
          <div
            className={`w-full max-w-sm rounded-3xl border p-6 space-y-4 shadow-xl ${
              isDark ? 'bg-slate-900 border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-900'
            }`}
          >
            <h3 id="delete-confirm-title" className="text-base font-bold">
              Confirm Deletion
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">{pendingDelete.label}</p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPendingDelete(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={confirmDelete}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white disabled:opacity-50 cursor-pointer"
              >
                {deleting ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default TransactionsPage;