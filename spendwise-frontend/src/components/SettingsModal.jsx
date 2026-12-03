import { useEffect, useState } from 'react';
import { X, Moon, Sun, DollarSign, AlertTriangle, Trash2 } from 'lucide-react';

export const SettingsModal = ({
  isOpen,
  onClose,
  theme = 'light',
  onToggleTheme,
  currency = 'KES',
  onChangeCurrency,
  onClearAll,
}) => {
  const [confirmText, setConfirmText] = useState('');
  const [clearing, setClearing] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setConfirmText('');
      setClearing(false);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const currencies = ['KES', 'USD', 'EUR', 'GBP'];
  const isConfirmed = confirmText.trim() === 'DELETE';

  const handleCurrencyChange = (e) => {
    if (onChangeCurrency) {
      onChangeCurrency(e.target.value);
    }
  };

  const handleDangerClear = async () => {
    if (!isConfirmed || !onClearAll) return;
    setClearing(true);
    try {
      await onClearAll();
      setConfirmText('');
      onClose();
    } finally {
      setClearing(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 animate-in fade-in duration-200 overflow-y-auto"
    >
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xl w-full max-w-md overflow-hidden space-y-6 p-6 my-auto">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
          <div>
            <h2 id="settings-modal-title" className="text-lg font-bold text-slate-900 dark:text-white">
              Application Settings
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">Customize your SpendWise preferences.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-teal-500"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-4">
          <div className="flex items-center justify-between p-4 bg-slate-50 dark:bg-slate-800/70 rounded-2xl border border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200">
                {theme === 'dark' ? (
                  <Moon className="w-4 h-4 text-indigo-400" />
                ) : (
                  <Sun className="w-4 h-4 text-amber-500" />
                )}
              </div>
              <div>
                <span className="block text-xs font-bold text-slate-800 dark:text-white">Interface Theme</span>
                <span className="text-[11px] text-slate-400">
                  Current: {theme === 'dark' ? 'Dark Mode' : 'Light Mode'}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={onToggleTheme}
              className="px-4 py-2 rounded-xl text-xs font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all cursor-pointer shadow-2xs"
            >
              Switch to {theme === 'dark' ? 'Light' : 'Dark'}
            </button>
          </div>

          <div className="flex items-center justify-between p-4 bg-slate-50 dark:bg-slate-800/70 rounded-2xl border border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200">
                <DollarSign className="w-4 h-4 text-teal-600" />
              </div>
              <div>
                <span className="block text-xs font-bold text-slate-800 dark:text-white">Display Currency</span>
                <span className="text-[11px] text-slate-400">Selected: {currency}</span>
              </div>
            </div>
            <select
              value={currency}
              onChange={handleCurrencyChange}
              aria-label="Display Currency"
              className="px-3 py-2 rounded-xl text-xs font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer outline-hidden shadow-2xs"
            >
              {currencies.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          {/* Danger Zone */}
          {onClearAll && (
            <div className="p-4 rounded-2xl border border-rose-200 dark:border-rose-900/70 bg-rose-50/70 dark:bg-rose-950/30 space-y-3">
              <div className="flex items-center gap-2 text-rose-700 dark:text-rose-300">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span className="text-xs font-bold uppercase tracking-wider">Danger Zone</span>
              </div>
              <p className="text-[11px] text-rose-800 dark:text-rose-200 leading-relaxed">
                Clearing all data will permanently delete every recorded transaction and income/expense entry for your account. This action cannot be undone.
              </p>
              <div className="space-y-1.5">
                <label
                  htmlFor="confirm-delete-input"
                  className="block text-[11px] font-semibold text-rose-800 dark:text-rose-200"
                >
                  Type <span className="font-mono font-bold">DELETE</span> to enable:
                </label>
                <input
                  id="confirm-delete-input"
                  type="text"
                  value={confirmText}
                  onChange={(e) => setConfirmText(e.target.value)}
                  placeholder="DELETE"
                  autoComplete="off"
                  className="w-full px-3 py-2 rounded-xl text-xs font-mono bg-white dark:bg-slate-900 border border-rose-300 dark:border-rose-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>
              <button
                type="button"
                disabled={!isConfirmed || clearing}
                onClick={handleDangerClear}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{clearing ? 'Deleting All Data...' : 'Clear All Data'}</span>
              </button>
            </div>
          )}
        </div>

        <div className="pt-1">
          <button
            type="button"
            onClick={onClose}
            className="w-full bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white font-bold py-2.5 px-4 rounded-2xl text-xs transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};

export default SettingsModal;