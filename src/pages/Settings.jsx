import { useState } from 'react';
import {
  Bot,
  Check,
  Coins,
  Mail,
  Moon,
  Send,
  Sun,
  Trash2,
  User,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { SUPPORTED_CURRENCIES } from '../utils/currency';
import { EMAIL_ALERT_TYPES } from '../services/emailAlertService';
import AlertCard from '../components/AlertCard';

export default function Settings() {
  const {
    user,
    settings,
    emailServerStatus,
    transactions,
    updateProfile,
    updateSettings,
    clearAllAccountData,
    sendTestEmailAlert,
    showToast,
  } = useAuth();

  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [role, setRole] = useState(user?.role || '');

  const [currency, setCurrency] = useState(settings.currency || 'INR');
  const [monthlyBudget, setMonthlyBudget] = useState(settings.monthlyBudget || 25000);
  const [alertThreshold, setAlertThreshold] = useState(settings.alertThreshold || 80);
  const [emailAlertsEnabled, setEmailAlertsEnabled] = useState(
    settings.emailAlertsEnabled !== false
  );
  const [emailAlertType, setEmailAlertType] = useState(
    settings.emailAlertType || 'planning_and_exceeded'
  );
  const [testRecipient, setTestRecipient] = useState(user?.email || '');
  const [geminiApiKey, setGeminiApiKey] = useState(settings.geminiApiKey || '');

  const handleProfileSave = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      await updateProfile({ name, role });
    } catch (err) {
      showToast(err.message || 'Failed to update profile.', 'error');
    }
  };

  const handlePreferencesSave = async (e) => {
    e.preventDefault();
    try {
      await updateSettings({
        currency,
        monthlyBudget: Math.max(0, Number(monthlyBudget) || 0),
        alertThreshold: Math.min(100, Math.max(50, Number(alertThreshold) || 80)),
      });
    } catch (err) {
      showToast(err.message || 'Failed to save preferences.', 'error');
    }
  };

  const handleIntegrationsSave = async (e) => {
    e.preventDefault();
    try {
      await updateSettings({
        emailAlertsEnabled,
        emailAlertType,
        geminiApiKey: geminiApiKey.trim(),
      });
    } catch (err) {
      showToast(err.message || 'Failed to save alert settings.', 'error');
    }
  };

  const handleClearData = async () => {
    if (
      window.confirm(
        'Permanently delete all your transactions and reset your budgets to zero in the database?'
      )
    ) {
      try {
        await clearAllAccountData();
        setMonthlyBudget(0);
      } catch (err) {
        showToast(err.message || 'Failed to clear account data.', 'error');
      }
    }
  };

  return (
    <div className="page-narrow page-stack">
      <section className="card">
        <div className="card__header">
          <div>
            <h3 className="card__title">User Profile</h3>
            <p className="card__subtitle">Manage your display name and account info</p>
          </div>
          <div className="avatar">{user?.avatarInitials || 'SW'}</div>
        </div>

        <form onSubmit={handleProfileSave} className="form-stack">
          <div className="form-grid-2">
            <div className="form-group">
              <label htmlFor="set-name">Full Name</label>
              <input
                id="set-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="set-email">Registered Email (Read-only)</label>
              <input
                id="set-email"
                type="email"
                value={email}
                readOnly
                disabled
              />
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="set-role">Title / Location</label>
            <input
              id="set-role"
              type="text"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              placeholder="e.g., Computer Science Student · Bengaluru"
            />
          </div>

          <div className="form-actions">
            <button type="submit" className="btn btn--primary btn--sm">
              <User size={15} />
              <span>Update Profile</span>
            </button>
          </div>
        </form>
      </section>

      <section className="card">
        <div className="card__header">
          <div>
            <h3 className="card__title">Currency, Budget &amp; Appearance</h3>
            <p className="card__subtitle">
              INR is enabled by default; changes update across all charts immediately
            </p>
          </div>
        </div>

        <form onSubmit={handlePreferencesSave} className="form-stack">
          <div className="form-grid-3">
            <div className="form-group">
              <label htmlFor="set-currency">Default Currency</label>
              <select
                id="set-currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
              >
                {SUPPORTED_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.symbol} · {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label htmlFor="set-budget">Monthly Budget</label>
              <input
                id="set-budget"
                type="number"
                min="0"
                step="500"
                value={monthlyBudget}
                onChange={(e) => setMonthlyBudget(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label htmlFor="set-threshold">Alert Threshold (%)</label>
              <input
                id="set-threshold"
                type="number"
                min="50"
                max="100"
                value={alertThreshold}
                onChange={(e) => setAlertThreshold(e.target.value)}
              />
            </div>
          </div>

          <div className="theme-toggle-row">
            <div>
              <strong>Interface Theme</strong>
              <p className="text-muted">Switch between clean Light mode and sleek Dark mode</p>
            </div>
            <div className="theme-buttons">
              <button
                type="button"
                className={`btn btn--sm ${
                  settings.theme !== 'dark' ? 'btn--primary' : 'btn--secondary'
                }`}
                onClick={() => updateSettings({ theme: 'light' })}
              >
                <Sun size={15} />
                <span>Light</span>
              </button>
              <button
                type="button"
                className={`btn btn--sm ${
                  settings.theme === 'dark' ? 'btn--primary' : 'btn--secondary'
                }`}
                onClick={() => updateSettings({ theme: 'dark' })}
              >
                <Moon size={15} />
                <span>Dark</span>
              </button>
            </div>
          </div>

          <div className="form-actions">
            <button type="submit" className="btn btn--primary btn--sm">
              <Check size={15} />
              <span>Save Preferences</span>
            </button>
          </div>
        </form>
      </section>

      <section className="card">
        <div className="card__header">
          <div>
            <h3 className="card__title">Email Alerts &amp; AI Assistant</h3>
            <p className="card__subtitle">
              Automatic alerts sent to <strong>{user?.email || 'your login email'}</strong>{' '}
              via secure backend API (secrets are never stored in browser code)
            </p>
          </div>
          <Mail size={20} className="text-primary" />
        </div>

        <form onSubmit={handleIntegrationsSave} className="form-stack">
          <div className="theme-toggle-row">
            <div>
              <strong>Budget Crossed Email Alerts</strong>
              <p className="text-muted">
                Automatically notify {user?.email || 'your login email'} when budget
                planning or spending exceeds limits
              </p>
            </div>
            <label className="switch-label">
              <input
                type="checkbox"
                checked={emailAlertsEnabled}
                onChange={(e) => setEmailAlertsEnabled(e.target.checked)}
              />
              <span>{emailAlertsEnabled ? 'Enabled' : 'Paused'}</span>
            </label>
          </div>

          <div className="form-group">
            <label htmlFor="email-alert-type">Email Alert Trigger Type</label>
            <select
              id="email-alert-type"
              value={emailAlertType}
              onChange={(e) => setEmailAlertType(e.target.value)}
            >
              {EMAIL_ALERT_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label} — {t.description}
                </option>
              ))}
            </select>
          </div>

          <AlertCard
            severity={emailServerStatus.configured ? 'success' : 'warning'}
            title={
              emailServerStatus.configured
                ? emailServerStatus.resendSandboxMode
                  ? `Resend Testing Mode (${emailServerStatus.senderLabel})`
                  : `Backend Email Provider Active (${emailServerStatus.provider})`
                : emailServerStatus.connected
                ? 'Backend Email Provider Not Configured'
                : 'Email Backend Offline'
            }
            message={
              emailServerStatus.configured
                ? emailServerStatus.resendSandboxMode
                  ? 'Resend is configured for development testing (verified Resend account email only). Other registered users receive persistent in-app notifications (50%, 80%, 100%) in the dashboard bell. Verify a custom domain in Resend and update EMAIL_FROM in .env for production delivery to all users.'
                  : `Emails are dispatched server-side from ${emailServerStatus.senderLabel} directly to ${
                      user?.email || 'your login email'
                    }.`
                : 'Configure RESEND_API_KEY in spendwise/.env on the server to enable automatic email delivery.'
            }
          />

          <div className="form-group">
            <label htmlFor="test-recipient">Test Email Recipient (Use your verified Resend email in dev mode)</label>
            <input
              id="test-recipient"
              type="email"
              value={testRecipient}
              onChange={(e) => setTestRecipient(e.target.value)}
              placeholder="verified-resend-account@example.com"
            />
          </div>

          <div className="form-group">
            <label htmlFor="gemini-key">
              <Bot size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} />
              Gemini API Key for AI Chatbot (Optional)
            </label>
            <input
              id="gemini-key"
              type="password"
              value={geminiApiKey}
              onChange={(e) => setGeminiApiKey(e.target.value)}
              placeholder="Leave blank to use built-in SpendWise Smart Assistant"
            />
          </div>

          <div className="form-actions">
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => sendTestEmailAlert(testRecipient)}
            >
              <Send size={14} />
              <span>Send Test Alert</span>
            </button>
            <button type="submit" className="btn btn--primary btn--sm">
              <Check size={15} />
              <span>Save Alert &amp; AI Settings</span>
            </button>
          </div>
        </form>
      </section>

      <section className="card">
        <div className="card__header">
          <div>
            <h3 className="card__title">Account Data &amp; Database Status</h3>
            <p className="card__subtitle">
              Currently storing <strong>{transactions.length}</strong> transactions in
              your Supabase database
            </p>
          </div>
          <Coins size={20} className="text-muted" />
        </div>

        <AlertCard
          severity={emailServerStatus.supabase?.schemaReady ? 'success' : 'warning'}
          title={
            emailServerStatus.supabase?.schemaReady
              ? 'Connected to Supabase Postgres'
              : 'Supabase Schema Setup Needed'
          }
          message={
            emailServerStatus.supabase?.message ||
            'All expenses, budgets, and settings are isolated per authenticated user via Row Level Security.'
          }
        />

        <div className="demo-actions-row">
          <button
            type="button"
            className="btn btn--danger"
            onClick={handleClearData}
          >
            <Trash2 size={16} />
            <span>Clear All My Transactions</span>
          </button>
        </div>
      </section>
    </div>
  );
}

