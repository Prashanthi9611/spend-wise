import { EXPENSE_CATEGORIES } from '../utils/categoryUtils';
import { getMonthKey } from '../utils/dateUtils';

function resolveStatus(spent, limit, alertThreshold = 80) {
  if (limit <= 0) return 'healthy';
  if (spent > limit) return 'exceeded';
  if (spent === limit) return 'reached';
  const percentage = Math.round((spent / limit) * 100);
  if (percentage >= alertThreshold) return 'warning';
  if (percentage >= 50) return 'halfway';
  return 'healthy';
}

export function calculateBudgetStatus(transactions, budgets, monthKey, alertThreshold = 80) {
  const monthlyExpenses = transactions.filter(
    (tx) => tx.type === 'expense' && getMonthKey(tx.date) === monthKey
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
    spentByCategory[cat] = (spentByCategory[cat] || 0) + Number(tx.amount || 0);
  });

  const categories = EXPENSE_CATEGORIES.map((category) => {
    const spent = spentByCategory[category] || 0;
    const limit = Number(budgets?.categoryLimits?.[category]) || 0;
    const catRemaining = limit - spent;
    const catPct = limit > 0 ? Math.round((spent / limit) * 100) : 0;
    const status = resolveStatus(spent, limit, alertThreshold);

    return {
      category,
      spent,
      limit,
      remaining: catRemaining,
      percentage: catPct,
      status,
    };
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
      message: `Your planned category budgets total ${allocatedTotal.toLocaleString('en-IN')}, exceeding your monthly cap (${monthlyLimit.toLocaleString('en-IN')}) by ${planDiff.toLocaleString('en-IN')}.`,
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
      message: `You have exceeded your monthly budget by ${Math.abs(remaining).toLocaleString('en-IN')} (${percentage}% used).`,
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
      message: `You have reached 100% of your monthly spending limit (${monthlyLimit.toLocaleString('en-IN')}).`,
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
      message: `You have reached ${percentage}% of your monthly spending limit. Only ${Math.max(0, remaining).toLocaleString('en-IN')} remains.`,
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
    overall: {
      spent: totalSpent,
      limit: monthlyLimit,
      remaining,
      percentage,
      status: overallStatus,
    },
    planning: {
      allocatedTotal,
      monthlyLimit,
      planExceeded,
      planDiff,
    },
    categories,
    alerts,
  };
}
