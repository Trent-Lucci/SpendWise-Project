// src/services/api.js

const API_BASE_URL = 'http://localhost/spendwise-backend/api';

const getUserId = () => {
  return localStorage.getItem('spendwise_user_id') || localStorage.getItem('user_id') || 1;
};

export const fetchDashboardData = async () => {
  const token = localStorage.getItem('spendwise_token');
  const userId = getUserId();

  try {
    const response = await fetch(`${API_BASE_URL}/transactions.php?user_id=${userId}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
    });

    return await response.json();
  } catch (err) {
    console.error('API Fetch Error:', err);
    return { status: 'error', message: 'Failed to connect to backend server.' };
  }
};

export const updateTransaction = async (payload) => {
  const userId = payload.user_id || getUserId();
  try {
    const response = await fetch(`${API_BASE_URL}/transactions.php`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, user_id: userId }),
    });
    return await response.json();
  } catch (err) {
    console.error('Update Transaction Error:', err);
    return { status: 'error', message: 'Failed to update transaction.' };
  }
};

export const deleteTransactionById = async (id) => {
  const userId = getUserId();
  try {
    const response = await fetch(`${API_BASE_URL}/transactions.php?id=${encodeURIComponent(id)}&user_id=${userId}`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
    });
    return await response.json();
  } catch (err) {
    console.error('Delete Transaction Error:', err);
    return { status: 'error', message: 'Failed to delete transaction.' };
  }
};

export const clearAllTransactions = async () => {
  const userId = getUserId();
  try {
    const response = await fetch(`${API_BASE_URL}/transactions.php?clear_all=true&user_id=${userId}`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
    });
    return await response.json();
  } catch (err) {
    console.error('Clear All Error:', err);
    return { status: 'error', message: 'Failed to clear records.' };
  }
};

export const exportTransactionsCSV = () => {
  const userId = getUserId();
  window.open(`${API_BASE_URL}/export_csv.php?user_id=${userId}`, '_blank');
};