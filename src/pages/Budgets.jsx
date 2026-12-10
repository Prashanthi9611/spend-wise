import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Check,
  CheckCircle2,
  Loader2,
  Mail,
  PiggyBank,
  RefreshCw,
  RotateCcw,
  Send,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { calculateBudgetStatus } from '../services/budgetService';
import { EMAIL_ALERT_TYPES } from '../services/emailAlertService';
import { EXPENSE_CATEGORIES } from '../utils/categoryUtils';
import { formatCurrency, getCurrencySymbol } from '../utils/currency';
import { getCurrentMonthKey, getMonthLabel, getRecentMonthKeys } from '../utils/dateUtils';
import BudgetProgress from '../components/BudgetProgress';
import AlertCard from '../components/AlertCard';
import CategoryBadge from '../components/CategoryBadge';

export default function Budgets() {
  const {
    user,
    transactions,
    budgets,
    settings,
    emailAlerts,
    emailServerStatus,
    saveBudgetConfig,
    updateSettings,
    sendTestEmailAlert,
    retryEmailAlert,
    clearEmailAlerts,
    showToast,
  } = useAuth();
  const currency = settings.currency || 'INR';
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonthKey());

  const [monthlyLimit, setMonthlyLimit] = useState(budgets.monthlyLimit || 0);
  const [categoryLimits, setCategoryLimits] = useState(budgets.categoryLimits || {});
  const [testRecipient, setTestRecipient] = useState(user?.email || '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setMonthlyLimit(budgets.monthlyLimit || 0);
    setCategoryLimits(budgets.categoryLimits || {});
  }, [budgets]);

  useEffect(() => {
    if (user?.email && !testRecipient) {
      setTestRecipient(user.email);
    }
  }, [user?.email, testRecipient]);

  const monthOptions = useMemo(() => getRecentMonthKeys(6, getCurrentMonthKey()).reverse(), []);

  const previewBudgets = useMemo(
    () => ({
      monthlyLimit: Number(monthlyLimit) || 0,
      categoryLimits,
    }),
    [monthlyLimit, categoryLimits]
  );

  const budgetStatus = useMemo(
    () =>
      calculateBudgetStatus(
        transactions,
        previewBudgets,
        selectedMonth,
        settings.alertThreshold || 80
      ),
    [transactions, previewBudgets, selectedMonth, settings.alertThreshold]
  );

  const allocatedSum = useMemo(
    () =>
      EXPENSE_CATEGORIES.reduce(
        (sum, cat) => sum + (Number(categoryLimits[cat]) || 0),
        0
      ),
    [categoryLimits]
  );

  const handleCategoryLimitChange = (category, value) => {
    setCategoryLimits((prev) => ({
      ...prev,
      [category]: Math.max(0, Number(value) || 0),
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveBudgetConfig({
        monthlyLimit: Math.max(0, Number(monthlyLimit) || 0),
        categoryLimits,
      });
    } catch (err) {
      showToast(err.message || 'Failed to save budget configuration.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleResetInputs = () => {
    setMonthlyLimit(budgets.monthlyLimit || 0);
    setCategoryLimits(budgets.categoryLimits || {});
  };

  return (
    <div className="page-stack">
      <div className="page-banner">
        <div>
          <h2 className="page-banner__title">
            Budget Planner · {getMonthLabel(selectedMonth)}
          </h2>
          <p className="page-banner__subtitle">
            Set your overall and category-wise spending caps. Alerts trigger automatically at{' '}
            {settings.alertThreshold || 80}% and when exceeded.
          </p>
        </div>

        <div className="select-pill">
          <Calendar size={15} />
          <select
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            aria-label="Select budget month"
          >
            {monthOptions.map((key) => (
              <option key={key} value={key}>
                {getMonthLabel(key)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {budgetStatus.alerts.length > 0 ? (
        <div className="alerts-strip">
          {budgetStatus.alerts.map((alert) => (
            <AlertCard
              key={alert.id}
              severity={alert.severity}
              title={alert.title}
              message={alert.message}
            />
          ))}
        </div>
      ) : (
        <AlertCard
          severity="success"
          title="Budgets Looking Healthy"
          message={`All spending categories for ${getMonthLabel(
            selectedMonth
          )} are comfortably below the 80% warning threshold.`}
        />
      )}

      <form onSubmit={handleSave} className="page-stack">
        <section className="card">
          <div className="card__header">
            <div>
              <h3 className="card__title">Monthly Overall Budget</h3>
              <p className="card__subtitle">
                Total spending limit across all expense categories
              </p>
            </div>
            <button type="submit" className="btn btn--primary btn--sm" disabled={saving}>
              {saving ? <Loader2 size={15} className="spin" /> : <Check size={15} />}
              <span>{saving ? 'Saving...' : 'Save All Budgets'}</span>
            </button>
          </div>

          <div className="monthly-budget-editor">
            <div className="form-group">
              <label htmlFor="overall-budget">
                Monthly Limit ({getCurrencySymbol(currency)})
              </label>
              <input
                id="overall-budget"
                type="number"
                min="0"
                step="100"
                value={monthlyLimit}
                onChange={(e) => setMonthlyLimit(e.target.value)}
              />
              <span
                className={`field-subtext ${
                  Number(monthlyLimit) > 0 && allocatedSum > Number(monthlyLimit)
                    ? 'text-danger'
                    : 'text-muted'
                }`}
              >
                Sum of category budgets: {formatCurrency(allocatedSum, currency)}
                {Number(monthlyLimit) > 0 && allocatedSum > Number(monthlyLimit)
                  ? ` (Exceeds monthly cap by ${formatCurrency(
                      allocatedSum - Number(monthlyLimit),
                      currency
                    )})`
                  : ''}
              </span>
            </div>

            <div className="monthly-budget-progress-wrap">
              <BudgetProgress
                label={`Spent in ${getMonthLabel(selectedMonth)}`}
                spent={budgetStatus.overall.spent}
                limit={budgetStatus.overall.limit}
                currency={currency}
              />
            </div>
          </div>
        </section>

        <section className="card">
          <div className="card__header">
            <div>
              <h3 className="card__title">Category-wise Budgets</h3>
              <p className="card__subtitle">
                Customize limits per category and track remaining room live
              </p>
            </div>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={handleResetInputs}
            >
              <RotateCcw size={14} />
              <span>Revert Unsaved</span>
            </button>
          </div>

          <div className="category-budgets-grid">
            {budgetStatus.categories.map((cat) => (
              <div key={cat.category} className="category-budget-card">
                <div className="category-budget-card__top">
                  <CategoryBadge category={cat.category} />
                  <div className="budget-input-inline">
                    <span>{getCurrencySymbol(currency)}</span>
                    <input
                      type="number"
                      min="0"
                      step="100"
                      value={categoryLimits[cat.category] ?? 0}
                      onChange={(e) =>
                        handleCategoryLimitChange(cat.category, e.target.value)
                      }
                      aria-label={`${cat.category} budget limit`}
                    />
                  </div>
                </div>

                <BudgetProgress
                  spent={cat.spent}
                  limit={cat.limit}
                  currency={currency}
                />
              </div>
            ))}
          </div>

          <div className="form-actions">
            <button type="submit" className="btn btn--primary" disabled={saving}>
              {saving ? <Loader2 size={16} className="spin" /> : <PiggyBank size={16} />}
              <span>{saving ? 'Saving...' : 'Save Budget Configuration'}</span>
            </button>
          </div>
        </section>
      </form>

      <section className="card">
        <div className="card__header">
          <div>
            <h3 className="card__title">Email Budget Alert Outbox</h3>
            <p className="card__subtitle">
              Automatic alerts for <strong>{user?.email || 'your login email'}</strong> ·{' '}
              <span className={emailServerStatus.configured ? 'text-success' : 'text-danger'}>
                {emailServerStatus.configured
                  ? emailServerStatus.resendSandboxMode
                    ? 'Resend Testing Mode (onboarding@resend.dev · verified account email only)'
                    : `Resend Production Active (${emailServerStatus.senderLabel})`
                  : emailServerStatus.connected
                  ? 'Backend running — configure RESEND_API_KEY in .env'
                  : 'Email backend offline'}
              </span>
            </p>
          </div>
          <div className="filter-summary-actions">
            <select
              className="inline-alert-type-select"
              value={settings.emailAlertType || 'planning_and_exceeded'}
              onChange={(e) => updateSettings({ emailAlertType: e.target.value })}
              aria-label="Email alert trigger type"
            >
              {EMAIL_ALERT_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
            <input
              type="email"
              className="test-email-input"
              value={testRecipient}
              onChange={(e) => setTestRecipient(e.target.value)}
              placeholder="Verified Resend test email"
              aria-label="Test recipient email address"
            />
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => sendTestEmailAlert(testRecipient)}
            >
              <Send size={14} />
              <span>Send Test Email Alert</span>
            </button>
            {emailAlerts.length > 0 && (
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={clearEmailAlerts}
              >
                <Trash2 size={14} />
                <span>Clear Log</span>
              </button>
            )}
          </div>
        </div>

        {emailServerStatus.resendSandboxMode && (
          <div style={{ marginBottom: '0.9rem' }}>
            <AlertCard
              severity="info"
              title="Resend Testing Mode vs In-App Notifications"
              message="While using Resend's testing sender (onboarding@resend.dev), email delivery only succeeds to your verified Resend account email (enter it in the test box above to test). Other registered users still receive every 50%, 80%, and 100% alert in-app via the Notification Bell without repeated failed email retries. Verify a custom domain in Resend to enable email delivery to all users."
            />
          </div>
        )}

        {emailAlerts.length === 0 ? (
          <AlertCard
            severity="info"
            title="No Automatic Budget Emails Sent Yet"
            message={`Email notifications are ${
              settings.emailAlertsEnabled !== false ? 'enabled' : 'paused'
            } for ${user?.email || 'your account'}. When budget planning or spending reaches or exceeds a limit, an email is sent automatically.`}
          />
        ) : (
          <div className="email-log-list">
            {emailAlerts.map((log) => {
              const status = log.deliveryStatus || 'failed';
              return (
                <div key={log.id} className="email-log-item">
                  <div className="email-log-item__top">
                    <div className="email-log-item__subject">
                      <Mail size={16} className="text-primary" />
                      <strong>{log.subject}</strong>
                      <span className={`delivery-status delivery-status--${status}`}>
                        {status === 'sending' && (
                          <>
                            <Loader2 size={12} className="spin" />
                            <span>Sending</span>
                          </>
                        )}
                        {status === 'sent' && (
                          <>
                            <CheckCircle2 size={12} />
                            <span>
                              Sent successfully{log.provider ? ` (${log.provider})` : ''}
                            </span>
                          </>
                        )}
                        {status === 'failed' && (
                          <>
                            <AlertCircle size={12} />
                            <span>Failed</span>
                          </>
                        )}
                      </span>
                    </div>
                    {status === 'failed' && (
                      <button
                        type="button"
                        className="btn btn--secondary btn--xs"
                        onClick={() => retryEmailAlert(log)}
                      >
                        <RefreshCw size={12} />
                        <span>Retry</span>
                      </button>
                    )}
                  </div>
                  <div className="email-log-item__meta">
                    <span>
                      Recipient: <strong>{log.to}</strong>
                    </span>
                    <span>·</span>
                    <span>{new Date(log.sentAt).toLocaleString()}</span>
                  </div>
                  {status === 'failed' && log.errorMessage && (
                    <div className="email-log-error">
                      <AlertCircle size={14} />
                      <span>{log.errorMessage}</span>
                    </div>
                  )}
                  <pre className="email-log-item__body">{log.body}</pre>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

