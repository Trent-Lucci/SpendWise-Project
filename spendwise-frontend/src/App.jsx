import { useState, useEffect, useCallback } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { fetchDashboardData, clearAllTransactions, exportTransactionsCSV } from './services/api';

import { LayoutPage } from './pages/LayoutPage';
import { OverviewPage } from './pages/OverviewPage';
import { TransactionsPage } from './pages/TransactionsPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { AdvicePage } from './pages/AdvicePage';
import { ImportPage } from './pages/ImportPage';

import { SettingsModal } from './components/SettingsModal';
import { AuthModal } from './components/AuthModal';

const EXCHANGE_RATES = {
  KES: 1,
  USD: 129.50,
  EUR: 140.20,
  GBP: 165.80,
};

const VALID_THEME_MODES = ['light', 'dark', 'system'];

const getThemeStorageKey = () => {
  const uid =
    localStorage.getItem('spendwise_user_id') ||
    localStorage.getItem('user_id') ||
    'default';
  return `spendwise_theme_mode_${uid}`;
};

const getStoredThemeMode = () => {
  const perUser = localStorage.getItem(getThemeStorageKey());
  if (perUser && VALID_THEME_MODES.includes(perUser)) return perUser;
  const legacy = localStorage.getItem('spendwise_theme');
  if (legacy === 'dark' || legacy === 'light') return legacy;
  return 'system';
};

const getSystemPrefersDark = () => {
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  }
  return false;
};

export default function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(
    !!localStorage.getItem('spendwise_token')
  );

  // Clean fallback for full_name state
  const [fullName, setFullName] = useState(() => {
    const stored = localStorage.getItem('full_name');
    return stored && stored !== 'undefined' && stored !== 'null' ? stored : 'User';
  });

  const [dashboardData, setDashboardData] = useState({
    summary: { total_income: 0, total_expense: 0, net_balance: 0 },
    transactions: [],
  });
  const [loading, setLoading] = useState(true);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  const [themeMode, setThemeMode] = useState(getStoredThemeMode);
  const [systemIsDark, setSystemIsDark] = useState(getSystemPrefersDark);
  const [currency, setCurrency] = useState('KES');

  const resolvedTheme =
    themeMode === 'system' ? (systemIsDark ? 'dark' : 'light') : themeMode;

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (event) => setSystemIsDark(event.matches);

    setSystemIsDark(mediaQuery.matches);
    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);

  useEffect(() => {
    localStorage.setItem(getThemeStorageKey(), themeMode);
    localStorage.setItem('spendwise_theme', resolvedTheme);
    if (resolvedTheme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [themeMode, resolvedTheme]);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetchDashboardData();
      if (res && res.status === 'success' && res.data) {
        setDashboardData({
          summary: res.data.summary || { total_income: 0, total_expense: 0, net_balance: 0 },
          transactions: Array.isArray(res.data.transactions) ? res.data.transactions : [],
        });
      }
    } catch (err) {
      console.error('Data fetch error:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isAuthenticated) return;

    let isActive = true;
    const loadAfterEffect = async () => {
      await Promise.resolve();
      if (isActive) await loadData();
    };

    void loadAfterEffect();
    return () => {
      isActive = false;
    };
  }, [isAuthenticated, loadData]);

  const handleSignOut = () => {
    localStorage.removeItem('spendwise_token');
    localStorage.removeItem('spendwise_user_id');
    localStorage.removeItem('user_id');
    localStorage.removeItem('full_name');
    setFullName('User');
    setDashboardData({
      summary: { total_income: 0, total_expense: 0, net_balance: 0 },
      transactions: [],
    });
    setIsAuthenticated(false);
  };

  const handleLoginSuccess = (userData = {}) => {
    const validName = userData.full_name || localStorage.getItem('full_name') || 'User';
    const validUserId = userData.user_id || localStorage.getItem('user_id');
    const validToken = userData.token || 'dummy_token';

    localStorage.setItem('spendwise_user_id', validUserId);
    localStorage.setItem('user_id', validUserId);
    localStorage.setItem('spendwise_token', validToken);
    localStorage.setItem('full_name', validName);

    setFullName(validName);
    setThemeMode(getStoredThemeMode());
    setIsAuthenticated(true);
  };

  const handleClearAll = async () => {
    if (!window.confirm('Delete all recorded transactions for this account?')) return;
    const res = await clearAllTransactions();
    if (res?.status === 'success') loadData();
  };

  const handleSelectThemeMode = (nextMode) => {
    if (!VALID_THEME_MODES.includes(nextMode)) return;
    setThemeMode(nextMode);
  };

  const toggleTheme = () => {
    setThemeMode((prev) => {
      const currentEffective = prev === 'system' ? (systemIsDark ? 'dark' : 'light') : prev;
      return currentEffective === 'dark' ? 'light' : 'dark';
    });
  };

  const summary = dashboardData.summary || { total_income: 0, total_expense: 0, net_balance: 0 };
  const transactionsList = Array.isArray(dashboardData.transactions) ? dashboardData.transactions : [];
  const rate = EXCHANGE_RATES[currency] || 1;

  return (
    <div
      className={
        resolvedTheme === 'dark'
          ? 'dark bg-slate-950 text-slate-100 min-h-screen'
          : 'bg-slate-50 text-slate-900 min-h-screen'
      }
    >
      <BrowserRouter>
        <Routes>
          <Route
            path="/login"
            element={
              isAuthenticated ? (
                <Navigate to="/" replace />
              ) : (
                <AuthModal
                  isOpen={true}
                  onLoginSuccess={handleLoginSuccess}
                />
              )
            }
          />

          <Route
            path="/"
            element={
              isAuthenticated ? (
                <LayoutPage
                  username={fullName}
                  onOpenSettings={() => setIsSettingsOpen(true)}
                  onSignOut={handleSignOut}
                  theme={resolvedTheme}
                  themeMode={themeMode}
                  onSelectThemeMode={handleSelectThemeMode}
                />
              ) : (
                <Navigate to="/login" replace />
              )
            }
          >
            <Route
              index
              element={
                <OverviewPage
                  summary={summary}
                  transactions={transactionsList}
                  currency={currency}
                  rate={rate}
                  theme={resolvedTheme}
                />
              }
            />
            <Route
              path="transactions"
              element={
                <TransactionsPage
                  transactions={transactionsList}
                  loading={loading}
                  currency={currency}
                  rate={rate}
                  onUploadSuccess={loadData}
                  onExportCSV={exportTransactionsCSV}
                  theme={resolvedTheme}
                />
              }
            />
            <Route
              path="analytics"
              element={
                <AnalyticsPage
                  transactions={transactionsList}
                  currency={currency}
                  rate={rate}
                  theme={resolvedTheme}
                />
              }
            />
            <Route
              path="advice"
              element={
                <AdvicePage
                  transactions={transactionsList}
                  currency={currency}
                  rate={rate}
                  theme={resolvedTheme}
                />
              }
            />
            <Route
              path="import"
              element={
                <ImportPage
                  onUploadSuccess={loadData}
                  onClearAll={handleClearAll}
                  onExportCSV={exportTransactionsCSV}
                  theme={resolvedTheme}
                />
              }
            />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>

        <SettingsModal
          isOpen={isSettingsOpen}
          onClose={() => setIsSettingsOpen(false)}
          theme={resolvedTheme}
          onToggleTheme={toggleTheme}
          currency={currency}
          onChangeCurrency={setCurrency}
          onClearAll={handleClearAll}
        />
      </BrowserRouter>
    </div>
  );
}