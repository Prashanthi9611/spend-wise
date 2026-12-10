import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  Award,
  Calendar,
  Flame,
  Loader2,
  PiggyBank,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { generateMonthlyInsights } from '../services/insightService';
import { formatCurrency } from '../utils/currency';
import { getCurrentMonthKey, getMonthLabel, getRecentMonthKeys } from '../utils/dateUtils';
import DashboardCard from '../components/DashboardCard';
import SpendingChart from '../components/SpendingChart';
import MonthlyChart from '../components/MonthlyChart';
import AlertCard from '../components/AlertCard';
import CategoryBadge from '../components/CategoryBadge';
import EmptyState from '../components/EmptyState';

export default function Insights() {
  const { transactions, budgets, settings, fetchInsightsData } = useAuth();
  const currency = settings.currency || 'INR';
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonthKey());
  const [remoteAnalytics, setRemoteAnalytics] = useState(null);
  const [loading, setLoading] = useState(false);

  const monthOptions = useMemo(() => getRecentMonthKeys(6, getCurrentMonthKey()).reverse(), []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchInsightsData(selectedMonth)
      .then((res) => {
        if (active && res?.analytics) setRemoteAnalytics(res.analytics);
      })
      .catch(() => {
        if (active) setRemoteAnalytics(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedMonth, transactions, budgets, fetchInsightsData]);

  const localInsights = useMemo(
    () => generateMonthlyInsights(transactions, budgets, selectedMonth, currency),
    [transactions, budgets, selectedMonth, currency]
  );

  const insights = remoteAnalytics
    ? { ...localInsights, ...remoteAnalytics }
    : localInsights;

  const {
    highestCategory,
    mostExpensiveTransaction,
    averageDailySpending,
    monthOverMonth,
    categoryBreakdown,
    monthlyTrend,
    savingsEstimate,
    observations,
  } = insights;

  const momTrendLabel =
    monthOverMonth.previousSpent > 0
      ? `${monthOverMonth.percentageChange > 0 ? '+' : ''}${
          monthOverMonth.percentageChange
        }%`
      : 'No prior data';

  return (
    <div className="page-stack">
      <div className="page-banner">
        <div>
          <h2 className="page-banner__title">
            Spending Insights · {getMonthLabel(selectedMonth)}
          </h2>
          <p className="page-banner__subtitle">
            Automated analysis of your spending habits, top categories, and savings pace.
          </p>
        </div>

        <div className="page-banner__controls">
          {loading && (
            <span className="text-muted" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Loader2 size={15} className="spin" /> Loading...
            </span>
          )}
          <div className="select-pill">
            <Calendar size={15} />
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              aria-label="Select insights month"
            >
              {monthOptions.map((key) => (
                <option key={key} value={key}>
                  {getMonthLabel(key)}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="kpi-grid">
        <DashboardCard
          title="Highest Category"
          value={highestCategory ? highestCategory.category : '—'}
          icon={Flame}
          accent="indigo"
          trend={highestCategory ? `${highestCategory.percentage}%` : undefined}
          subtitle={
            highestCategory
              ? formatCurrency(highestCategory.amount, currency)
              : 'No expenses yet'
          }
        />

        <DashboardCard
          title="Most Expensive Tx"
          value={
            mostExpensiveTransaction
              ? formatCurrency(mostExpensiveTransaction.amount, currency)
              : '—'
          }
          icon={Award}
          accent="rose"
          subtitle={
            mostExpensiveTransaction
              ? `${mostExpensiveTransaction.title} (${mostExpensiveTransaction.category})`
              : 'No expenses recorded'
          }
        />

        <DashboardCard
          title="Avg Daily Spend"
          value={formatCurrency(averageDailySpending, currency)}
          icon={Activity}
          accent="sky"
          subtitle={`Total ${formatCurrency(insights.totalSpent, currency)} this month`}
        />

        <DashboardCard
          title="Month-over-Month"
          value={momTrendLabel}
          icon={monthOverMonth.trend === 'down' ? ArrowDownRight : ArrowUpRight}
          accent={monthOverMonth.trend === 'down' ? 'teal' : 'violet'}
          trendType={
            monthOverMonth.trend === 'down'
              ? 'positive'
              : monthOverMonth.trend === 'up'
              ? 'negative'
              : 'neutral'
          }
          subtitle={
            monthOverMonth.previousSpent > 0
              ? `vs ${formatCurrency(monthOverMonth.previousSpent, currency)} in ${
                  monthOverMonth.previousMonthLabel
                }`
              : `No expenses in ${monthOverMonth.previousMonthLabel}`
          }
        />
      </div>

      <section className="card">
        <div className="card__header">
          <div>
            <h3 className="card__title">Personalized Spending Observations</h3>
            <p className="card__subtitle">
              Actionable takeaways generated from your actual transactions
            </p>
          </div>
          <div className="savings-pill">
            <PiggyBank size={16} />
            <span>
              Est. Savings:{' '}
              <strong>{formatCurrency(savingsEstimate.savings, currency)}</strong> (
              {savingsEstimate.savingsRate}%)
            </span>
          </div>
        </div>

        <div className="insights-alerts-grid">
          {observations.map((obs) => (
            <AlertCard
              key={obs.id}
              severity={obs.severity}
              title={obs.title}
              message={obs.message}
            />
          ))}
        </div>
      </section>

      <div className="dashboard-charts-grid">
        <section className="card">
          <div className="card__header">
            <div>
              <h3 className="card__title">Category Share</h3>
              <p className="card__subtitle">Percentage of monthly expenses</p>
            </div>
          </div>
          <SpendingChart data={categoryBreakdown} currency={currency} />
        </section>

        <section className="card">
          <div className="card__header">
            <div>
              <h3 className="card__title">6-Month Income vs Expenses</h3>
              <p className="card__subtitle">Month-over-month trajectory</p>
            </div>
          </div>
          <MonthlyChart data={monthlyTrend} currency={currency} />
        </section>
      </div>

      <section className="card">
        <div className="card__header">
          <div>
            <h3 className="card__title">Spending Percentage by Category</h3>
            <p className="card__subtitle">
              Detailed breakdown for {getMonthLabel(selectedMonth)}
            </p>
          </div>
        </div>

        {categoryBreakdown.length === 0 ? (
          <EmptyState
            title="No expense categories to compare"
            description="Record expenses in this month to see category percentages."
          />
        ) : (
          <div className="category-share-list">
            {categoryBreakdown.map((item) => (
              <div key={item.category} className="category-share-row">
                <div className="category-share-row__top">
                  <div className="category-share-row__left">
                    <CategoryBadge category={item.category} size="sm" />
                    <span className="text-muted">
                      {item.count} transaction{item.count > 1 ? 's' : ''}
                    </span>
                  </div>
                  <div className="category-share-row__right">
                    <strong>{formatCurrency(item.amount, currency)}</strong>
                    <span className="pct-chip">{item.percentage}%</span>
                  </div>
                </div>
                <div className="budget-bar">
                  <div
                    className="budget-bar__fill"
                    style={{
                      width: `${Math.min(100, item.percentage)}%`,
                      backgroundColor: item.color,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

