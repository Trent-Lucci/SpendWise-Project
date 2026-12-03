import { useMemo, useState } from 'react';
import { Upload, Download, CheckCircle2, AlertCircle, FileSpreadsheet, X } from 'lucide-react';
import {
  EXPENSE_CATEGORY_NAMES,
  INCOME_CATEGORY_NAMES,
  resolveCanonicalCategory,
} from '../config/categories';

const FIELD_KEYS = ['date', 'description', 'amount', 'type', 'category'];

const autoDetectMapping = (headers = []) => {
  const map = { date: '', description: '', amount: '', type: '', category: '' };
  headers.forEach((h) => {
    const lower = h.toLowerCase().trim();
    if (!map.date && (lower.includes('date') || lower.includes('time'))) map.date = h;
    if (!map.description && (lower.includes('desc') || lower.includes('title') || lower.includes('narrative') || lower.includes('details') || lower.includes('merchant'))) {
      map.description = h;
    }
    if (!map.amount && (lower.includes('amount') || lower.includes('amt') || lower.includes('value') || lower.includes('debit') || lower.includes('credit'))) {
      map.amount = h;
    }
    if (!map.type && (lower === 'type' || lower.includes('tx_type') || lower.includes('dr/cr'))) {
      map.type = h;
    }
    if (!map.category && lower.includes('cat')) {
      map.category = h;
    }
  });
  return map;
};

const normalizeDateStr = (raw) => {
  if (!raw) return null;
  const trimmed = String(raw).trim();
  const parsed = Date.parse(trimmed.replace(' ', 'T'));
  if (!Number.isFinite(parsed)) return null;
  const d = new Date(parsed);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

const inferType = (rawType, rawAmount, title, category) => {
  const t = String(rawType || '').trim().toLowerCase();
  if (t === 'income' || t === 'credit' || t === 'in' || t === '+') return 'income';
  if (t === 'expense' || t === 'debit' || t === 'out' || t === '-') return 'expense';

  const numeric = Number(String(rawAmount || '').replace(/,/g, ''));
  if (Number.isFinite(numeric) && numeric < 0) return 'expense';

  const hay = `${title} ${category}`.toLowerCase();
  if (/salary|payroll|paycheck|freelance|dividend|refund|bonus|deposit|income/.test(hay)) {
    return 'income';
  }
  return 'expense';
};

export const CSVUploader = ({
  existingTransactions = [],
  onUploadSuccess,
  onExportCSV,
  theme = 'light',
}) => {
  const isDark = theme === 'dark';

  const [uploading, setUploading] = useState(false);
  const [headers, setHeaders] = useState([]);
  const [rawRows, setRawRows] = useState([]);
  const [mapping, setMapping] = useState({ date: '', description: '', amount: '', type: '', category: '' });
  const [includeDuplicates, setIncludeDuplicates] = useState(false);
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState(null);

  const existingSignatures = useMemo(() => {
    const set = new Set();
    (Array.isArray(existingTransactions) ? existingTransactions : []).forEach((tx) => {
      const datePart = tx.transaction_date ? normalizeDateStr(String(tx.transaction_date).split(' ')[0]) : '';
      const titlePart = String(tx.title || '').trim().toLowerCase();
      const amtPart = Math.abs(Number(tx.amount) || 0).toFixed(2);
      if (datePart && titlePart) {
        set.add(`${datePart}|${amtPart}|${titlePart}`);
      }
    });
    return set;
  }, [existingTransactions]);

  const evaluatedRows = useMemo(() => {
    if (!rawRows.length) return [];

    return rawRows.map((row, idx) => {
      const rawDate = mapping.date ? row[mapping.date] : '';
      const rawDesc = mapping.description ? row[mapping.description] : '';
      const rawAmt = mapping.amount ? row[mapping.amount] : '';
      const rawType = mapping.type ? row[mapping.type] : '';
      const rawCat = mapping.category ? row[mapping.category] : '';

      const errors = [];
      const normalizedDate = normalizeDateStr(rawDate);
      if (!normalizedDate) errors.push('Invalid date');

      const description = String(rawDesc || '').trim();
      if (!description) errors.push('Missing description');

      const cleanedNum = Number(String(rawAmt || '').replace(/,/g, '').trim());
      const absAmount = Math.abs(cleanedNum);
      if (!Number.isFinite(cleanedNum) || absAmount <= 0) {
        errors.push('Amount must be > 0');
      }

      const txType = inferType(rawType, cleanedNum, description, rawCat);
      const fallbackCat = txType === 'income' ? INCOME_CATEGORY_NAMES[INCOME_CATEGORY_NAMES.length - 1] : EXPENSE_CATEGORY_NAMES[EXPENSE_CATEGORY_NAMES.length - 1];
      const canonicalCat = resolveCanonicalCategory(rawCat, txType) || fallbackCat;

      const sig = normalizedDate && description && Number.isFinite(absAmount)
        ? `${normalizedDate}|${absAmount.toFixed(2)}|${description.toLowerCase()}`
        : null;
      const isDuplicate = !!(sig && existingSignatures.has(sig));

      return {
        rowNumber: idx + 2,
        valid: errors.length === 0,
        errors,
        isDuplicate,
        payload: {
          title: description || 'Untitled Transaction',
          amount: absAmount,
          type: txType,
          category: canonicalCat,
          transaction_date: normalizedDate ? `${normalizedDate} 00:00:00` : '',
        },
      };
    });
  }, [rawRows, mapping, existingSignatures]);

  const stats = useMemo(() => {
    let validCount = 0;
    let invalidCount = 0;
    let duplicateCount = 0;

    evaluatedRows.forEach((r) => {
      if (!r.valid) invalidCount += 1;
      else {
        validCount += 1;
        if (r.isDuplicate) duplicateCount += 1;
      }
    });

    const willImportCount = evaluatedRows.filter(
      (r) => r.valid && (!r.isDuplicate || includeDuplicates)
    ).length;

    return { validCount, invalidCount, duplicateCount, willImportCount };
  }, [evaluatedRows, includeDuplicates]);

  const handleFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError(null);
    setSummary(null);

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = String(event.target?.result || '');
        const lines = text
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter((line) => line.length > 0);

        if (lines.length < 2) {
          throw new Error('CSV file must include a header row and at least one transaction row.');
        }

        const splitCsvLine = (line) =>
          line.split(/,(?=(?:(?:[^"]*"){2})*[^"]*$)/).map((cell) =>
            cell.trim().replace(/^["']|["']$/g, '').trim()
          );

        const parsedHeaders = splitCsvLine(lines[0]);
        const objects = [];

        for (let i = 1; i < lines.length; i += 1) {
          const cells = splitCsvLine(lines[i]);
          const rowObj = {};
          parsedHeaders.forEach((h, index) => {
            rowObj[h] = cells[index] ?? '';
          });
          objects.push(rowObj);
        }

        if (!objects.length) {
          throw new Error('No transaction rows found after header.');
        }

        setHeaders(parsedHeaders);
        setRawRows(objects);
        setMapping(autoDetectMapping(parsedHeaders));
      } catch (err) {
        setError(err.message || 'Failed to parse CSV file.');
      } finally {
        e.target.value = '';
      }
    };

    reader.onerror = () => setError('Failed to read selected CSV file.');
    reader.readAsText(file);
  };

  const resetPreview = () => {
    setHeaders([]);
    setRawRows([]);
    setMapping({ date: '', description: '', amount: '', type: '', category: '' });
    setIncludeDuplicates(false);
  };

  const handleConfirmImport = async () => {
    const toImport = evaluatedRows
      .filter((r) => r.valid && (!r.isDuplicate || includeDuplicates))
      .map((r) => r.payload);

    const skippedCount = evaluatedRows.filter((r) => r.valid && r.isDuplicate && !includeDuplicates).length;
    const failedValidationCount = evaluatedRows.filter((r) => !r.valid).length;

    if (toImport.length === 0) {
      setSummary({
        imported: 0,
        skipped: skippedCount,
        failed: failedValidationCount,
      });
      resetPreview();
      return;
    }

    setUploading(true);
    setError(null);

    try {
      const userId =
        Number(localStorage.getItem('spendwise_user_id') || localStorage.getItem('user_id')) || 1;

      const response = await fetch('http://localhost/spendwise-backend/api/transactions.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: userId,
          batch: toImport,
        }),
      });

      const result = await response.json();
      if (!response.ok || result.status !== 'success') {
        throw new Error(result.message || 'Server rejected CSV batch.');
      }

      setSummary({
        imported: toImport.length,
        skipped: skippedCount,
        failed: failedValidationCount,
      });
      resetPreview();
      if (onUploadSuccess) onUploadSuccess();
    } catch (err) {
      setError(err.message || 'Failed to import CSV rows.');
    } finally {
      setUploading(false);
    }
  };

  const selectClass = `px-2.5 py-1.5 rounded-xl border text-xs font-medium focus:outline-none focus:ring-2 focus:ring-teal-500 ${
    isDark
      ? 'bg-slate-800 border-slate-700 text-white'
      : 'bg-slate-50 border-slate-200 text-slate-900'
  }`;

  return (
    <div
      className={`p-6 rounded-3xl border shadow-xs space-y-4 transition-colors duration-200 ${
        isDark ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-white border-slate-200/80 text-slate-900'
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className={`text-base font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
            Statement Management
          </h3>
          <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            Preview, map columns, and deduplicate CSV statements from banks, Kaggle, or M-PESA.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <label
            className={`flex items-center gap-2 bg-teal-600 hover:bg-teal-500 text-white font-semibold py-2 px-4 rounded-xl text-xs transition-colors cursor-pointer shadow-xs focus-within:ring-2 focus-within:ring-teal-400 ${
              uploading ? 'opacity-70 pointer-events-none' : ''
            }`}
          >
            <Upload className={`w-3.5 h-3.5 ${uploading ? 'animate-bounce' : ''}`} />
            <span>{uploading ? 'Importing...' : 'Upload CSV Statement'}</span>
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={handleFileSelect}
              disabled={uploading}
              className="sr-only"
            />
          </label>

          {onExportCSV && (
            <button
              type="button"
              onClick={onExportCSV}
              className={`flex items-center gap-2 font-semibold py-2 px-4 rounded-xl text-xs border transition-colors cursor-pointer ${
                isDark
                  ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
              }`}
            >
              <Download className="w-3.5 h-3.5 text-teal-500" />
              <span>Export to CSV</span>
            </button>
          )}
        </div>
      </div>

      {/* Preview, Column Mapping & Duplicate Resolution Step */}
      {evaluatedRows.length > 0 && (
        <div
          className={`p-4 rounded-2xl border space-y-4 ${
            isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50/90 border-slate-200'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-teal-500" />
              <span className="text-xs font-bold">
                CSV Preview ({Math.min(10, evaluatedRows.length)} of {evaluatedRows.length} rows shown)
              </span>
            </div>
            <button
              type="button"
              onClick={resetPreview}
              aria-label="Cancel CSV preview"
              className={`p-1.5 rounded-lg text-xs ${
                isDark ? 'hover:bg-slate-800 text-slate-400' : 'hover:bg-slate-200 text-slate-500'
              }`}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Column Mapping Controls */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {FIELD_KEYS.map((field) => (
              <div key={field} className="space-y-1">
                <label
                  htmlFor={`csv-map-${field}`}
                  className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400"
                >
                  {field} {field === 'date' || field === 'description' || field === 'amount' ? '*' : '(opt)'}
                </label>
                <select
                  id={`csv-map-${field}`}
                  value={mapping[field]}
                  onChange={(e) => setMapping((prev) => ({ ...prev, [field]: e.target.value }))}
                  className={`w-full ${selectClass}`}
                >
                  <option value="">-- Unmapped --</option>
                  {headers.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>

          {/* Validation & Duplicate Summary Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs pt-1 border-t border-slate-200/70 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-3 tabular-nums">
              <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                {stats.validCount} valid
              </span>
              <span className="text-amber-600 dark:text-amber-300 font-semibold">
                {stats.duplicateCount} duplicate(s)
              </span>
              <span className="text-rose-600 dark:text-rose-400 font-semibold">
                {stats.invalidCount} invalid
              </span>
            </div>

            {stats.duplicateCount > 0 && (
              <label className="inline-flex items-center gap-2 cursor-pointer font-medium">
                <input
                  type="checkbox"
                  checked={includeDuplicates}
                  onChange={(e) => setIncludeDuplicates(e.target.checked)}
                  className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                />
                <span>Import {stats.duplicateCount} matching duplicate(s) anyway</span>
              </label>
            )}
          </div>

          {/* First 10 Rows Table */}
          <div className="overflow-x-auto max-h-64">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className={`border-b font-bold ${isDark ? 'border-slate-800 text-slate-400' : 'border-slate-200 text-slate-500'}`}>
                  <th className="py-2 px-2.5">Row</th>
                  <th className="py-2 px-2.5">Date</th>
                  <th className="py-2 px-2.5">Description</th>
                  <th className="py-2 px-2.5">Category</th>
                  <th className="py-2 px-2.5">Type</th>
                  <th className="py-2 px-2.5 text-right">Amount</th>
                  <th className="py-2 px-2.5">Status</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${isDark ? 'divide-slate-800' : 'divide-slate-200/70'}`}>
                {evaluatedRows.slice(0, 10).map((row) => {
                  const statusLabel = !row.valid
                    ? row.errors.join(', ')
                    : row.isDuplicate
                      ? includeDuplicates
                        ? 'Duplicate (Will import)'
                        : 'Duplicate (Will skip)'
                      : 'Ready';

                  return (
                    <tr key={row.rowNumber}>
                      <td className="py-2 px-2.5 text-slate-400 tabular-nums">#{row.rowNumber}</td>
                      <td className="py-2 px-2.5 tabular-nums whitespace-nowrap">
                        {row.payload.transaction_date ? row.payload.transaction_date.split(' ')[0] : '—'}
                      </td>
                      <td className="py-2 px-2.5 font-medium max-w-50 truncate">{row.payload.title}</td>
                      <td className="py-2 px-2.5 whitespace-nowrap">{row.payload.category}</td>
                      <td className="py-2 px-2.5 capitalize">{row.payload.type}</td>
                      <td className="py-2 px-2.5 text-right tabular-nums whitespace-nowrap">
                        {Number.isFinite(row.payload.amount) ? row.payload.amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '—'}
                      </td>
                      <td className="py-2 px-2.5 whitespace-nowrap">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                            !row.valid
                              ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300'
                              : row.isDuplicate && !includeDuplicates
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                                : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                          }`}
                        >
                          {statusLabel}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={resetPreview}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
                isDark
                  ? 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={uploading || stats.willImportCount === 0}
              onClick={handleConfirmImport}
              className="px-4 py-2 rounded-xl text-xs font-bold bg-teal-600 hover:bg-teal-500 text-white disabled:opacity-50 cursor-pointer"
            >
              {uploading ? 'Importing...' : `Import ${stats.willImportCount} Row(s)`}
            </button>
          </div>
        </div>
      )}

      {/* Final Import Summary */}
      {summary && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 p-3.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 rounded-2xl text-emerald-800 dark:text-emerald-200 text-xs font-semibold"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>
              Import complete — Imported: {summary.imported}, Skipped (duplicates): {summary.skipped}, Failed (invalid): {summary.failed}.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setSummary(null)}
            className="text-[11px] underline opacity-80 hover:opacity-100 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 rounded-2xl text-rose-700 dark:text-rose-300 text-xs font-semibold"
        >
          <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
};

export default CSVUploader;