import { getCategoryMeta } from '../utils/categoryUtils';
import {
  getCurrentMonthKey,
  getMonthKey,
  getMonthLabel,
  getPreviousMonthKey,
  getRecentMonthKeys,
} from '../utils/dateUtils';
import { formatCurrency } from '../utils/currency';

export function generateMonthlyInsights(
  transactions,
  budgets,
  monthKey = getCurrentMonthKey(),
  currency = 'INR'
) {
  const monthTxs = transactions.filter((tx) => getMonthKey(tx.date) === monthKey);
  const monthExpenses = monthTxs.filter((tx) => tx.type === 'expense');
  const monthIncome = monthTxs
    .filter((tx) => tx.type === 'income')
    .reduce((sum, tx) => sum + tx.amount, 0);

  const totalSpent = monthExpenses.reduce((sum, tx) => sum + tx.amount, 0);

  // Category breakdown
  const catTotals = {};
  const catCounts = {};
  monthExpenses.forEach((tx) => {
    const cat = tx.category || 'Others';
    catTotals[cat] = (catTotals[cat] || 0) + tx.amount;
    catCounts[cat] = (catCounts[cat] || 0) + 1;
  });

  const categoryBreakdown = Object.entries(catTotals)
    .map(([category, amount]) => ({
      category,
      amount,
      count: catCounts[category] || 0,
      percentage: totalSpent > 0 ? Number(((amount / totalSpent) * 100).toFixed(1)) : 0,
      color: getCategoryMeta(category).color,
    }))
    .sort((a, b) => b.amount - a.amount);

  const highestCategory = categoryBreakdown[0] || null;

  const mostExpensiveTransaction =
    [...monthExpenses].sort((a, b) => b.amount - a.amount)[0] || null;

  // Average daily spending
  const now = new Date();
  const isCurrentMonth = monthKey === getCurrentMonthKey();
  const [y, m] = monthKey.split('-').map(Number);
  const daysInMonth = new Date(y, m, 0).getDate();
  const activeDays = isCurrentMonth ? Math.max(1, now.getDate()) : daysInMonth;
  const averageDailySpending = totalSpent / activeDays;

  // Month-over-month comparison
  const prevMonthKey = getPreviousMonthKey(monthKey);
  const prevExpenses = transactions
    .filter((tx) => tx.type === 'expense' && getMonthKey(tx.date) === prevMonthKey)
    .reduce((sum, tx) => sum + tx.amount, 0);

  const diff = totalSpent - prevExpenses;
  const percentageChange =
    prevExpenses > 0 ? Number((((totalSpent - prevExpenses) / prevExpenses) * 100).toFixed(1)) : 0;

  let trend = 'flat';
  if (diff > 0) trend = 'up';
  else if (diff < 0) trend = 'down';

  // Monthly trend for last 6 months
  const recentKeys = getRecentMonthKeys(6, monthKey);
  const monthlyTrend = recentKeys.map((key) => {
    const txs = transactions.filter((tx) => getMonthKey(tx.date) === key);
    const income = txs
      .filter((tx) => tx.type === 'income')
      .reduce((sum, tx) => sum + tx.amount, 0);
    const expense = txs
      .filter((tx) => tx.type === 'expense')
      .reduce((sum, tx) => sum + tx.amount, 0);

    return {
      monthKey: key,
      label: getMonthLabel(key),
      income,
      expense,
      savings: Math.max(0, income - expense),
    };
  });

  const savings = monthIncome - totalSpent;
  const savingsRate = monthIncome > 0 ? Number(((savings / monthIncome) * 100).toFixed(1)) : 0;

  // Personalized observations
  const observations = [];

  if (monthExpenses.length === 0) {
    observations.push({
      id: 'obs_empty',
      severity: 'info',
      title: 'No Expenses Recorded Yet',
      message: `Add transactions manually, paste a UPI SMS, or import a CSV statement for ${getMonthLabel(monthKey)} to unlock personalized insights.`,
    });
  } else {
    if (highestCategory) {
      observations.push({
        id: 'obs_top_cat',
        severity: highestCategory.percentage > 40 ? 'warning' : 'info',
        title: `${highestCategory.category} Leads Your Spending`,
        message: `${highestCategory.category} accounts for ${highestCategory.percentage}% (${formatCurrency(highestCategory.amount, currency)}) of your spending across ${highestCategory.count} transaction${highestCategory.count > 1 ? 's' : ''}.`,
      });
    }

    if (prevExpenses > 0) {
      if (trend === 'down') {
        observations.push({
          id: 'obs_mom_down',
          severity: 'success',
          title: 'Spending Decreased Month-over-Month',
          message: `You spent ${Math.abs(percentageChange)}% less than in ${getMonthLabel(prevMonthKey)} (saving ${formatCurrency(Math.abs(diff), currency)} compared to last month).`,
        });
      } else if (trend === 'up') {
        observations.push({
          id: 'obs_mom_up',
          severity: percentageChange > 15 ? 'warning' : 'info',
          title: 'Higher Spending Than Last Month',
          message: `Your expenses are ${percentageChange}% higher than ${getMonthLabel(prevMonthKey)} (+${formatCurrency(diff, currency)}).`,
        });
      }
    }

    if (monthIncome > 0) {
      observations.push({
        id: 'obs_savings',
        severity: savingsRate >= 25 ? 'success' : savingsRate >= 10 ? 'info' : 'warning',
        title:
          savingsRate >= 25
            ? `Strong Savings Rate (${savingsRate}%)`
            : savings >= 0
            ? `Current Savings Rate: ${savingsRate}%`
            : 'Expenses Exceeded Income',
        message:
          savings >= 0
            ? `You are on track to save ${formatCurrency(savings, currency)} this month. Financial planners often recommend saving at least 20% of income.`
            : `Your expenses exceed your recorded income by ${formatCurrency(Math.abs(savings), currency)} this month.`,
      });
    }

    const monthlyLimit = Number(budgets?.monthlyLimit) || 0;
    if (monthlyLimit > 0) {
      const projectedTotal = averageDailySpending * daysInMonth;
      if (projectedTotal > monthlyLimit) {
        observations.push({
          id: 'obs_projection',
          severity: 'warning',
          title: 'Projected to Exceed Monthly Budget',
          message: `At your current pace of ${formatCurrency(averageDailySpending, currency)}/day, your end-of-month spend could reach ${formatCurrency(projectedTotal, currency)} vs your ${formatCurrency(monthlyLimit, currency)} budget.`,
        });
      } else {
        observations.push({
          id: 'obs_projection_ok',
          severity: 'success',
          title: 'Pacing Within Monthly Budget',
          message: `At ${formatCurrency(averageDailySpending, currency)}/day, your projected month-end spend (${formatCurrency(projectedTotal, currency)}) stays safely under your ${formatCurrency(monthlyLimit, currency)} budget.`,
        });
      }
    }
  }

  return {
    monthKey,
    totalIncome: monthIncome,
    totalSpent,
    transactionCount: monthTxs.length,
    expenseCount: monthExpenses.length,
    highestCategory,
    mostExpensiveTransaction,
    averageDailySpending,
    monthOverMonth: {
      currentSpent: totalSpent,
      previousSpent: prevExpenses,
      previousMonthLabel: getMonthLabel(prevMonthKey),
      diff,
      percentageChange,
      trend,
    },
    categoryBreakdown,
    monthlyTrend,
    savingsEstimate: {
      income: monthIncome,
      expense: totalSpent,
      savings,
      savingsRate,
    },
    observations,
  };
}

