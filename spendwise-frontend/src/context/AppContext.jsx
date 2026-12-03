import { useState, useEffect } from 'react';
import AppContext from './appContext';

const CURRENCIES = {
  KES: { symbol: 'KSh ', rate: 1, label: 'KES (KSh)' },
  USD: { symbol: '$', rate: 0.0077, label: 'USD ($)' },
  EUR: { symbol: '€', rate: 0.0071, label: 'EUR (€)' }
};

export const AppProvider = ({ children }) => {
  const [theme, setTheme] = useState(() => {
    return localStorage.getItem('spendwise_theme') || 'light';
  });
  
  const [currency, setCurrency] = useState(() => {
    return localStorage.getItem('spendwise_currency') || 'KES';
  });

  useEffect(() => {
    localStorage.setItem('spendwise_theme', theme);
    const root = document.documentElement;

    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  useEffect(() => {
    localStorage.setItem('spendwise_currency', currency);
  }, [currency]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  };

  const formatAmount = (amountInKES) => {
    const active = CURRENCIES[currency] || CURRENCIES.KES;
    const converted = amountInKES * active.rate;
    return `${active.symbol}${converted.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  return (
    <AppContext.Provider value={{ theme, toggleTheme, currency, setCurrency, formatAmount }}>
      {children}
    </AppContext.Provider>
  );
};
