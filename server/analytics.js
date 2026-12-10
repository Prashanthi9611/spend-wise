export const EXPENSE_CATEGORIES = [
  'Food',
  'Shopping',
  'Travel',
  'Bills',
  'Entertainment',
  'Education',
  'Healthcare',
  'Groceries',
  'Others',
];

const CATEGORY_COLORS = {
  Food: '#F97316',
  Shopping: '#8B5CF6',
  Travel: '#0EA5E9',
  Bills: '#EF4444',
  Entertainment: '#EC4899',
  Education: '#4F46E5',
  Healthcare: '#10B981',
  Groceries: '#14B8A6',
  Others: '#64748B',
};

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function getCurrentMonthKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function getPreviousMonthKey(monthKey) {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, m - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function getMonthLabel(monthKey) {
  const [y, m] = monthKey.split('-').map(Number);
  return `${MONTHS_SHORT[m - 1]} ${y}`;
}

function getRecentMonthKeys(count = 6, fromMonthKey = getCurrentMonthKey()) {
  const [y, m] = fromMonthKey.split('-').map(Number);
  const keys = [];
  for (let i = count - 1; i >= 0; i -= 1) {
    const d = new Date(y, m - 1 - i, 1);
    keys.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  }
  return keys;
}

function resolveStatus(spent, limit, alertThreshold = 80) {
  if (limit <= 0) return 'healthy';
  if (spent > limit) return 'exceeded';
  if (spent === limit) return 'reached';
  const pct = Math.round((spent / limit) * 100);
  if (pct >= alertThreshold) return 'warning';
  if (pct >= 50) return 'halfway';
  return 'healthy';
}

export function computeBudgetStatus(transactions, budgets, monthKey, alertThreshold = 80) {
  const monthlyExpenses = transactions.filter(
    (tx) => tx.type === 'expense' && String(tx.date).slice(0, 7) === monthKey
  );

  const totalSpent = monthlyExpenses.reduce((sum, tx) => sum + Number(tx.amount || 0), 0);
  const monthlyLimit = Number(budgets?.monthlyLimit) || 0;
  const remaining = monthlyLimit - totalSpent;
  const percentage = monthlyLimit > 0 ? Math.round((totalSpent / monthlyLimit) * 100) : 0;
  const overallStatus = resolveStatus(totalSpent, monthlyLimit, alertThreshold);

  const spentByCategory = EXPENSE_CATEGORIES.reduce((acc, cat) => {
    acc[cat] = 0;
    return acc;
  }, {});

  monthlyExpenses.forEach((tx) => {
    const cat = EXPENSE_CATEGORIES.includes(tx.category) ? tx.category : 'Others';
    spentByCategory[cat] += Number(tx.amount || 0);
  });

  const categories = EXPENSE_CATEGORIES.map((category) => {
    const spent = spentByCategory[category] || 0;
    const limit = Number(budgets?.categoryLimits?.[category]) || 0;
    const catRemaining = limit - spent;
    const catPct = limit > 0 ? Math.round((spent / limit) * 100) : 0;
    const status = resolveStatus(spent, limit, alertThreshold);

    return { category, spent, limit, remaining: catRemaining, percentage: catPct, status };
  });

  const allocatedTotal = EXPENSE_CATEGORIES.reduce(
    (sum, cat) => sum + (Number(budgets?.categoryLimits?.[cat]) || 0),
    0
  );
  const planExceeded = monthlyLimit > 0 && allocatedTotal > monthlyLimit;
  const planDiff = allocatedTotal - monthlyLimit;

  const alerts = [];
  if (planExceeded) {
    alerts.push({
      id: 'alert_plan_exceeded',
      scope: 'Budget Planning',
      budgetCategory: 'All Planned Categories',
      alertCategory: 'planning',
      thresholdPercent: 100,
      thresholdLevel: 'planning_exceeded',
      severity: 'danger',
      plannedBudget: monthlyLimit,
      actualSpending: allocatedTotal,
      remainingOrExceeded: -planDiff,
      percentage: monthlyLimit > 0 ? Math.round((allocatedTotal / monthlyLimit) * 100) : 0,
      title: 'Budget Planning Exceeded Monthly Cap',
      message: `Planned category budgets total ${allocatedTotal.toLocaleString('en-IN')}, exceeding monthly cap (${monthlyLimit.toLocaleString('en-IN')}) by ${planDiff.toLocaleString('en-IN')}.`,
    });
  }

  if (overallStatus === 'exceeded') {
    alerts.push({
      id: 'alert_overall_limit',
      scope: 'Monthly Budget',
      budgetCategory: 'Overall Monthly Budget',
      alertCategory: 'spending',
      thresholdPercent: 100,
      thresholdLevel: 'exceeded',
      severity: 'danger',
      plannedBudget: monthlyLimit,
      actualSpending: totalSpent,
      remainingOrExceeded: remaining,
      percentage,
      title: 'Monthly Budget Exceeded (100%+)',
      message: `Exceeded monthly budget by ${Math.abs(remaining).toLocaleString('en-IN')} (${percentage}% used).`,
    });
  } else if (overallStatus === 'reached') {
    alerts.push({
      id: 'alert_overall_limit',
      scope: 'Monthly Budget',
      budgetCategory: 'Overall Monthly Budget',
      alertCategory: 'spending',
      thresholdPercent: 100,
      thresholdLevel: 'reached_100',
      severity: 'danger',
      plannedBudget: monthlyLimit,
      actualSpending: totalSpent,
      remainingOrExceeded: 0,
      percentage: 100,
      title: 'Monthly Budget Limit Reached (100%)',
      message: `Reached 100% of monthly spending limit (${monthlyLimit.toLocaleString('en-IN')}).`,
    });
  } else if (overallStatus === 'warning') {
    alerts.push({
      id: 'alert_overall_limit',
      scope: 'Monthly Budget',
      budgetCategory: 'Overall Monthly Budget',
      alertCategory: 'warning',
      thresholdPercent: 80,
      thresholdLevel: `warning_${alertThreshold}`,
      severity: 'warning',
      plannedBudget: monthlyLimit,
      actualSpending: totalSpent,
      remainingOrExceeded: remaining,
      percentage,
      title: `Monthly Budget Alert (80%+ · ${percentage}% Used)`,
      message: `Reached ${percentage}% of monthly spending limit. ${Math.max(0, remaining).toLocaleString('en-IN')} remains.`,
    });
  } else if (overallStatus === 'halfway') {
    alerts.push({
      id: 'alert_overall_limit',
      scope: 'Monthly Budget',
      budgetCategory: 'Overall Monthly Budget',
      alertCategory: 'notice_50',
      thresholdPercent: 50,
      thresholdLevel: 'warning_50',
      severity: 'info',
      plannedBudget: monthlyLimit,
      actualSpending: totalSpent,
      remainingOrExceeded: remaining,
      percentage,
      title: `Monthly Budget Halfway Reached (50%+ · ${percentage}% Used)`,
      message: `You have used ${percentage}% of your monthly budget (${Math.max(0, remaining).toLocaleString('en-IN')} remaining).`,
    });
  }

  categories.forEach((cat) => {
    if (cat.status === 'exceeded') {
      alerts.push({
        id: `alert_cat_${cat.category}`,
        scope: cat.category,
        budgetCategory: cat.category,
        alertCategory: 'spending',
        thresholdPercent: 100,
        thresholdLevel: 'exceeded',
        severity: 'danger',
        plannedBudget: cat.limit,
        actualSpending: cat.spent,
        remainingOrExceeded: cat.remaining,
        percentage: cat.percentage,
        title: `${cat.category} Budget Exceeded (100%+)`,
        message: `${cat.category} spending reached ${cat.percentage}% of its ${cat.limit.toLocaleString('en-IN')} limit.`,
      });
    } else if (cat.status === 'reached') {
      alerts.push({
        id: `alert_cat_${cat.category}`,
        scope: cat.category,
        budgetCategory: cat.category,
        alertCategory: 'spending',
        thresholdPercent: 100,
        thresholdLevel: 'reached_100',
        severity: 'danger',
        plannedBudget: cat.limit,
        actualSpending: cat.spent,
        remainingOrExceeded: 0,
        percentage: 100,
        title: `${cat.category} Budget Limit Reached (100%)`,
        message: `${cat.category} spending has reached 100% of its ${cat.limit.toLocaleString('en-IN')} limit.`,
      });
    } else if (cat.status === 'warning') {
      alerts.push({
        id: `alert_cat_${cat.category}`,
        scope: cat.category,
        budgetCategory: cat.category,
        alertCategory: 'warning',
        thresholdPercent: 80,
        thresholdLevel: `warning_${alertThreshold}`,
        severity: 'warning',
        plannedBudget: cat.limit,
        actualSpending: cat.spent,
        remainingOrExceeded: cat.remaining,
        percentage: cat.percentage,
        title: `${cat.category} Nearing Limit (80%+ · ${cat.percentage}%)`,
        message: `${cat.category} has reached ${cat.percentage}% of its budget limit.`,
      });
    } else if (cat.status === 'halfway') {
      alerts.push({
        id: `alert_cat_${cat.category}`,
        scope: cat.category,
        budgetCategory: cat.category,
        alertCategory: 'notice_50',
        thresholdPercent: 50,
        thresholdLevel: 'warning_50',
        severity: 'info',
        plannedBudget: cat.limit,
        actualSpending: cat.spent,
        remainingOrExceeded: cat.remaining,
        percentage: cat.percentage,
        title: `${cat.category} Halfway Used (50%+ · ${cat.percentage}%)`,
        message: `${cat.category} has reached ${cat.percentage}% of its ${cat.limit.toLocaleString('en-IN')} limit.`,
      });
    }
  });

  return {
    monthKey,
    overall: { spent: totalSpent, limit: monthlyLimit, remaining, percentage, status: overallStatus },
    planning: { allocatedTotal, monthlyLimit, planExceeded, planDiff },
    categories,
    alerts,
  };
}

export function computeMonthlyAnalytics(transactions, budgets, monthKey = getCurrentMonthKey()) {
  const monthTxs = transactions.filter((tx) => String(tx.date).slice(0, 7) === monthKey);
  const monthExpenses = monthTxs.filter((tx) => tx.type === 'expense');
  const totalIncome = monthTxs
    .filter((tx) => tx.type === 'income')
    .reduce((sum, tx) => sum + Number(tx.amount || 0), 0);
  const totalSpent = monthExpenses.reduce((sum, tx) => sum + Number(tx.amount || 0), 0);

  const catTotals = {};
  const catCounts = {};
  monthExpenses.forEach((tx) => {
    const cat = tx.category || 'Others';
    catTotals[cat] = (catTotals[cat] || 0) + Number(tx.amount || 0);
    catCounts[cat] = (catCounts[cat] || 0) + 1;
  });

  const categoryBreakdown = Object.entries(catTotals)
    .map(([category, amount]) => ({
      category,
      amount,
      count: catCounts[category] || 0,
      percentage: totalSpent > 0 ? Number(((amount / totalSpent) * 100).toFixed(1)) : 0,
      color: CATEGORY_COLORS[category] || CATEGORY_COLORS.Others,
    }))
    .sort((a, b) => b.amount - a.amount);

  const highestCategory = categoryBreakdown[0] || null;
  const mostExpensiveTransaction =
    [...monthExpenses].sort((a, b) => Number(b.amount) - Number(a.amount))[0] || null;

  const now = new Date();
  const isCurrentMonth = monthKey === getCurrentMonthKey();
  const [y, m] = monthKey.split('-').map(Number);
  const daysInMonth = new Date(y, m, 0).getDate();
  const activeDays = isCurrentMonth ? Math.max(1, now.getDate()) : daysInMonth;
  const averageDailySpending = totalSpent / activeDays;

  const prevMonthKey = getPreviousMonthKey(monthKey);
  const prevExpenses = transactions
    .filter((tx) => tx.type === 'expense' && String(tx.date).slice(0, 7) === prevMonthKey)
    .reduce((sum, tx) => sum + Number(tx.amount || 0), 0);

  const diff = totalSpent - prevExpenses;
  const percentageChange =
    prevExpenses > 0 ? Number((((totalSpent - prevExpenses) / prevExpenses) * 100).toFixed(1)) : 0;

  let trend = 'flat';
  if (diff > 0) trend = 'up';
  else if (diff < 0) trend = 'down';

  const monthlyTrend = getRecentMonthKeys(6, monthKey).map((key) => {
    const txs = transactions.filter((tx) => String(tx.date).slice(0, 7) === key);
    const income = txs
      .filter((tx) => tx.type === 'income')
      .reduce((sum, tx) => sum + Number(tx.amount || 0), 0);
    const expense = txs
      .filter((tx) => tx.type === 'expense')
      .reduce((sum, tx) => sum + Number(tx.amount || 0), 0);
    return {
      monthKey: key,
      label: getMonthLabel(key),
      income,
      expense,
      savings: Math.max(0, income - expense),
    };
  });

  const savings = totalIncome - totalSpent;
  const savingsRate = totalIncome > 0 ? Number(((savings / totalIncome) * 100).toFixed(1)) : 0;

  return {
    monthKey,
    totalIncome,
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
      income: totalIncome,
      expense: totalSpent,
      savings,
      savingsRate,
    },
  };
}
