import { getMonthKey } from '../utils/dateUtils';

export function filterTransactions(transactions, filters = {}) {
  const {
    search = '',
    category = 'all',
    type = 'all',
    dateFrom = '',
    dateTo = '',
    monthKey = 'all',
    sortBy = 'date_desc',
  } = filters;

  const query = search.trim().toLowerCase();

  const filtered = transactions.filter((tx) => {
    if (type !== 'all' && tx.type !== type) return false;
    if (category !== 'all' && tx.category !== category) return false;
    if (monthKey !== 'all' && getMonthKey(tx.date) !== monthKey) return false;
    if (dateFrom && tx.date < dateFrom) return false;
    if (dateTo && tx.date > dateTo) return false;

    if (query) {
      const hay = `${tx.title} ${tx.merchant} ${tx.category} ${tx.note || ''}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }

    return true;
  });

  return [...filtered].sort((a, b) => {
    switch (sortBy) {
      case 'date_asc':
        return a.date.localeCompare(b.date);
      case 'amount_desc':
        return b.amount - a.amount;
      case 'amount_asc':
        return a.amount - b.amount;
      case 'date_desc':
      default:
        return b.date.localeCompare(a.date);
    }
  });
}

export function getMonthlySummary(transactions, monthKey) {
  const monthlyTxs = transactions.filter((tx) => getMonthKey(tx.date) === monthKey);
  const totalIncome = monthlyTxs
    .filter((tx) => tx.type === 'income')
    .reduce((sum, tx) => sum + tx.amount, 0);
  const totalExpenses = monthlyTxs
    .filter((tx) => tx.type === 'expense')
    .reduce((sum, tx) => sum + tx.amount, 0);

  return {
    monthKey,
    transactions: monthlyTxs,
    transactionCount: monthlyTxs.length,
    totalIncome,
    totalExpenses,
    netSavings: totalIncome - totalExpenses,
  };
}
