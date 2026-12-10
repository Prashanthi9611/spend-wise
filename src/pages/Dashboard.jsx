import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Calendar,
  CreditCard,
  Loader2,
  PiggyBank,
  Receipt,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { calculateBudgetStatus } from '../services/budgetService';
import { generateMonthlyInsights } from '../services/insightService';
import { filterTransactions } from '../services/transactionService';
import { formatCurrency } from '../utils/currency';
import { getCurrentMonthKey, getMonthLabel, getRecentMonthKeys } from '../utils/dateUtils';
import DashboardCard from '../components/DashboardCard';
import SpendingChart from '../components/SpendingChart';
import MonthlyChart from '../components/MonthlyChart';
import BudgetProgress from '../components/BudgetProgress';
import TransactionCard from '../components/TransactionCard';
import AlertCard from '../components/AlertCard';
import EmptyState from '../components/EmptyState';

export default function Dashboard() {
  const {
    transactions,
    budgets,
    settings,
    user,
    notifications,
    unreadNotificationCount,
    dataLoading,
    backendError,
    fetchDashboardData,
  } = useAuth();
  const currency = settings.currency || 'INR';
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonthKey());
  const [remoteDashboard, setRemoteDashboard] = useState(null);
  const [dashboardLoading, setDashboardLoading] = useState(false);

  const monthOptions = useMemo(() => getRecentMonthKeys(6, getCurrentMonthKey()).reverse(), []);

  useEffect(() => {
    let active = true;
    setDashboardLoading(true);
    fetchDashboardData(selectedMonth)
      .then((res) => {
        if (active) setRemoteDashboard(res);
      })
      .catch(() => {
        if (active) setRemoteDashboard(null);
      })
      .finally(() => {
        if (active) setDashboardLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedMonth, transactions, budgets, fetchDashboardData]);

  const localInsights = useMemo(
    () => generateMonthlyInsights(transactions, budgets, selectedMonth, currency),
    [transactions, budgets, selectedMonth, currency]
  );

  const insights = remoteDashboard?.analytics
    ? { ...localInsights, ...remoteDashboard.analytics }
    : localInsights;

  const budgetStatus = useMemo(
    () =>
      remoteDashboard?.budgetStatus ||
      calculateBudgetStatus(
        transactions,
        budgets,
        selectedMonth,
        settings.alertThreshold || 80
      ),
    [remoteDashboard, transactions, budgets, selectedMonth, settings.alertThreshold]
  );

  const recentTransactions = useMemo(() => {
    if (remoteDashboard?.recentTransactions) {
      return remoteDashboard.recentTransactions;
    }
    return filterTransactions(transactions, {
      monthKey: selectedMonth,
      sortBy: 'date_desc',
    }).slice(0, 6);
  }, [remoteDashboard, transactions, selectedMonth]);

  const topBudgetCategories = useMemo(() => {
    return [...budgetStatus.categories]
      .filter((c) => c.limit > 0 || c.spent > 0)
      .sort((a, b) => b.percentage - a.percentage)
      .slice(0, 4);
  }, [budgetStatus.categories]);

  const { overall } = budgetStatus;
  const { savingsEstimate, monthOverMonth } = insights;

  return (
    <div className="page-stack">
      <div className="page-banner">
        <div>
          <h2 className="page-banner__title">
            Welcome back, {user?.name?.split(' ')[0] || 'there'}
          </h2>
          <p className="page-banner__subtitle">
            Here is your spending, budget health, and savings summary for{' '}
            <strong>{getMonthLabel(selectedMonth)}</strong>.
          </p>
        </div>

        <div className="page-banner__controls">
          {(dataLoading || dashboardLoading) && (
            <span className="text-muted" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Loader2 size={15} className="spin" /> Syncing...
            </span>
          )}
          <div className="select-pill">
            <Calendar size={15} />
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              aria-label="Select month"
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

      {backendError && (
        <AlertCard severity="danger" title="Database Connection Issue" message={backendError} />
      )}

      {budgetStatus.alerts.length > 0 && (
        <div className="alerts-strip">
          {budgetStatus.alerts.slice(0, 3).map((alert) => (
            <AlertCard
              key={alert.id}
              severity={alert.severity}
              title={alert.title}
              message={alert.message}
              action={
                <Link to="/budgets" className="btn btn--ghost btn--xs">
                  Manage Budget
                </Link>
              }
            />
          ))}
        </div>
      )}

      {notifications.length > 0 && (
        <AlertCard
          severity={unreadNotificationCount > 0 ? 'warning' : 'info'}
          title={`In-App Budget Notifications (${unreadNotificationCount} unread)`}
          message={`SpendWise saved ${notifications.length} budget threshold notification${
            notifications.length === 1 ? '' : 's'
          } (50%, 80%, 100%) to your account. Click the bell icon at the top right to review or mark as read.`}
          action={
            <Link to="/budgets" className="btn btn--ghost btn--xs">
              View Outbox
            </Link>
          }
        />
      )}

      <div className="kpi-grid">
        <DashboardCard
          title="Monthly Expenses"
          value={formatCurrency(insights.totalSpent, currency)}
          icon={CreditCard}
          accent="indigo"
          trend={
            monthOverMonth.previousSpent > 0
              ? `${monthOverMonth.percentageChange > 0 ? '+' : ''}${
                  monthOverMonth.percentageChange
                }%`
              : undefined
          }
          trendType={
            monthOverMonth.trend === 'down'
              ? 'positive'
              : monthOverMonth.trend === 'up'
              ? 'negative'
              : 'neutral'
          }
          subtitle={
            monthOverMonth.previousSpent > 0
              ? `vs ${monthOverMonth.previousMonthLabel}`
              : `${insights.expenseCount} expense entries`
          }
        />

        <DashboardCard
          title="Total Income"
          value={formatCurrency(insights.totalIncome, currency)}
          icon={Wallet}
          accent="teal"
          subtitle={`Net savings: ${formatCurrency(savingsEstimate.savings, currency)}`}
        />

        <DashboardCard
          title="Remaining Budget"
          value={
            overall.limit > 0
              ? formatCurrency(Math.max(0, overall.remaining), currency)
              : 'Not Set'
          }
          icon={PiggyBank}
          accent={overall.status === 'exceeded' ? 'rose' : 'violet'}
          trend={overall.limit > 0 ? `${overall.percentage}% used` : undefined}
          trendType={
            overall.status === 'exceeded'
              ? 'negative'
              : overall.status === 'warning'
              ? 'warning'
              : 'positive'
          }
          subtitle={
            overall.limit > 0
              ? `of ${formatCurrency(overall.limit, currency)} limit`
              : 'Configure in Budgets'
          }
        />

        <DashboardCard
          title="Transactions"
          value={String(insights.transactionCount)}
          icon={Receipt}
          accent="sky"
          subtitle={`Avg ${formatCurrency(insights.averageDailySpending, currency)} / day`}
        />
      </div>

      {/* Savings Overview Highlight Strip */}
      <div className="card savings-strip">
        <div className="savings-strip__left">
          <div className="savings-strip__icon">
            <TrendingUp size={20} />
          </div>
          <div>
            <h3>Savings Overview · {getMonthLabel(selectedMonth)}</h3>
            <p className="text-muted">
              {savingsEstimate.savings >= 0
                ? `You have saved ${formatCurrency(
                    savingsEstimate.savings,
                    currency
                  )} so far (${savingsEstimate.savingsRate}% of monthly income).`
                : `Expenses exceed income by ${formatCurrency(
                    Math.abs(savingsEstimate.savings),
                    currency
                  )} this month.`}
            </p>
          </div>
        </div>
        <div className="savings-strip__metrics">
          <div>
            <span className="text-muted">Savings Rate</span>
            <strong
              className={
                savingsEstimate.savingsRate >= 20 ? 'text-success' : 'text-primary'
              }
            >
              {savingsEstimate.savingsRate}%
            </strong>
          </div>
          <Link to="/insights" className="btn btn--secondary btn--sm">
            <span>View Full Insights</span>
            <ArrowRight size={15} />
          </Link>
        </div>
      </div>

      <div className="dashboard-charts-grid">
        <section className="card">
          <div className="card__header">
            <div>
              <h3 className="card__title">Spending by Category</h3>
              <p className="card__subtitle">
                Distribution for {getMonthLabel(selectedMonth)}
              </p>
            </div>
            <Link to="/insights" className="link-inline">
              Details <ArrowRight size={14} />
            </Link>
          </div>
          <SpendingChart data={insights.categoryBreakdown} currency={currency} />
        </section>

        <section className="card">
          <div className="card__header">
            <div>
              <h3 className="card__title">Monthly Spending Trend</h3>
              <p className="card__subtitle">Income vs expenses (last 6 months)</p>
            </div>
            <Link to="/insights" className="link-inline">
              Compare <ArrowRight size={14} />
            </Link>
          </div>
          <MonthlyChart data={insights.monthlyTrend} currency={currency} />
        </section>
      </div>

      <div className="dashboard-bottom-grid">
        <section className="card">
          <div className="card__header">
            <div>
              <h3 className="card__title">Recent Transactions</h3>
              <p className="card__subtitle">
                Latest activity in {getMonthLabel(selectedMonth)}
              </p>
            </div>
            <Link to="/transactions" className="link-inline">
              View All <ArrowRight size={14} />
            </Link>
          </div>

          {recentTransactions.length === 0 ? (
            <EmptyState
              title="No transactions this month"
              description="Add a transaction manually or import an SMS / CSV statement."
              action={
                <Link to="/add-transaction" className="btn btn--primary btn--sm">
                  Add First Transaction
                </Link>
              }
            />
          ) : (
            <div className="tx-card-list">
              {recentTransactions.map((tx) => (
                <TransactionCard
                  key={tx.id}
                  transaction={tx}
                  currency={currency}
                  compact
                />
              ))}
            </div>
          )}
        </section>

        <section className="card">
          <div className="card__header">
            <div>
              <h3 className="card__title">Budget Usage</h3>
              <p className="card__subtitle">Monthly &amp; top category progress</p>
            </div>
            <Link to="/budgets" className="link-inline">
              Configure <ArrowRight size={14} />
            </Link>
          </div>

          <div className="budget-list-stack">
            <BudgetProgress
              label="Overall Monthly Budget"
              spent={overall.spent}
              limit={overall.limit}
              currency={currency}
            />
            <div className="divider" />
            {topBudgetCategories.map((cat) => (
              <BudgetProgress
                key={cat.category}
                category={cat.category}
                spent={cat.spent}
                limit={cat.limit}
                currency={currency}
              />
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

