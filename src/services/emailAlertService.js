import { emailAlertsApi, healthApi, notificationsApi } from './apiClient';
import { formatCurrency } from '../utils/currency';
import { getMonthLabel } from '../utils/dateUtils';

const EMAIL_ALERTS_KEY = 'spendwise_email_alerts';
const SENT_KEYS_STORAGE = 'spendwise_sent_alert_keys';
const BLOCKED_RECIPIENTS_KEY = 'spendwise_resend_blocked_recipients';

export function getEmailAlertLogs() {
  try {
    const raw = localStorage.getItem(EMAIL_ALERTS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveEmailAlertLogs(logs) {
  localStorage.setItem(EMAIL_ALERTS_KEY, JSON.stringify(logs.slice(0, 30)));
  return logs.slice(0, 30);
}

function getSentSignatureMap() {
  try {
    const raw = localStorage.getItem(SENT_KEYS_STORAGE);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveSentSignatureMap(map) {
  localStorage.setItem(SENT_KEYS_STORAGE, JSON.stringify(map));
}

function getBlockedRecipients() {
  try {
    const raw = localStorage.getItem(BLOCKED_RECIPIENTS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveBlockedRecipients(map) {
  localStorage.setItem(BLOCKED_RECIPIENTS_KEY, JSON.stringify(map));
}

export function clearEmailAlertLogs() {
  localStorage.removeItem(EMAIL_ALERTS_KEY);
  localStorage.removeItem(SENT_KEYS_STORAGE);
  localStorage.removeItem(BLOCKED_RECIPIENTS_KEY);
  return [];
}

export const EMAIL_ALERT_TYPES = [
  {
    value: 'planning_and_exceeded',
    label: 'Budget Planning & 100%+ Reached/Exceeded',
    description: 'Send email when planning exceeds monthly cap or spending reaches/exceeds 100%',
  },
  {
    value: 'exceeded',
    label: 'Spending Reached/Exceeded Only (100%+)',
    description: 'Send email only when actual spending reaches or exceeds monthly or category budget',
  },
  {
    value: 'warning_and_exceeded',
    label: '80% Warnings & 100%+ Exceeded',
    description: 'Send email at 80% warning, 100%+ overspending, and planning exceeded',
  },
  {
    value: 'all_thresholds',
    label: 'All Thresholds (50%, 80%, and 100%+)',
    description: 'Send email at 50% halfway, 80% warning, and 100%+ limit reached/exceeded',
  },
];

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getRecommendation(alert) {
  if (alert.alertCategory === 'planning') {
    return 'Review your category budget allocations in SpendWise → Budgets so their combined total fits within your overall monthly budget cap.';
  }
  if (alert.thresholdLevel === 'exceeded') {
    return `Pause non-essential spending in ${alert.budgetCategory || 'this category'} and review recent transactions in SpendWise to rebalance your monthly savings target.`;
  }
  if (alert.thresholdLevel === 'reached_100') {
    return `You have hit 100% of your ${alert.budgetCategory || 'monthly'} budget. Avoid additional expenses in this category for the rest of the month.`;
  }
  if (alert.thresholdPercent === 50) {
    return `You are halfway through your ${alert.budgetCategory || 'monthly'} budget. Pace your remaining spending evenly over the rest of the month.`;
  }
  return `You are approaching your ${alert.budgetCategory || 'monthly'} limit (80%+). Keep an eye on upcoming purchases to finish the month within budget.`;
}

function getAlertTypeLabel(alert) {
  if (alert.alertCategory === 'planning') return 'Budget Planning Exceeded';
  if (alert.thresholdLevel === 'exceeded') return 'Budget Limit Exceeded (100%+)';
  if (alert.thresholdLevel === 'reached_100') return 'Budget Limit Reached (100%)';
  if (alert.thresholdPercent === 50) return 'Halfway Threshold (50%+)';
  if (alert.severity === 'warning' || alert.thresholdPercent === 80) return 'Threshold Warning (80%+)';
  return 'Budget Alert';
}

function getFullMonthYearLabel(monthKey) {
  if (!monthKey || !monthKey.includes('-')) return getMonthLabel(monthKey);
  const [y, m] = monthKey.split('-').map(Number);
  const date = new Date(y, m - 1, 1);
  return date.toLocaleString('en-US', { month: 'long', year: 'numeric' });
}

export function buildBudgetEmailPayload({
  user,
  alert,
  budgetStatus,
  currency = 'INR',
  recipientOverride = '',
}) {
  const recipient = (recipientOverride || user?.email || '').trim().toLowerCase();
  const userName = user?.name || 'SpendWise User';
  const monthYear = getFullMonthYearLabel(budgetStatus.monthKey);
  const alertTypeLabel = getAlertTypeLabel(alert);
  const categoryName = alert.budgetCategory || alert.scope || 'Overall Monthly Budget';

  const plannedAmount =
    alert.plannedBudget !== undefined ? alert.plannedBudget : budgetStatus.overall.limit;
  const actualAmount =
    alert.actualSpending !== undefined ? alert.actualSpending : budgetStatus.overall.spent;
  const delta =
    alert.remainingOrExceeded !== undefined
      ? alert.remainingOrExceeded
      : plannedAmount - actualAmount;

  const remainingOrExceededLabel =
    delta < 0
      ? `Exceeded by ${formatCurrency(Math.abs(delta), currency)}`
      : `${formatCurrency(delta, currency)} remaining`;

  const recommendation = getRecommendation(alert);
  const subject = `[SpendWise] ${alertTypeLabel}: ${categoryName} (${monthYear})`;

  const text = [
    `Hi ${userName},`,
    '',
    `SpendWise detected a budget alert for ${monthYear}:`,
    '',
    `• Alert Type: ${alertTypeLabel}`,
    `• Budget Category: ${categoryName}`,
    `• Planned Monthly Budget: ${formatCurrency(plannedAmount, currency)}`,
    `• ${alert.alertCategory === 'planning' ? 'Planned Category Total' : 'Actual Spending'}: ${formatCurrency(actualAmount, currency)}`,
    `• Status: ${remainingOrExceededLabel}`,
    `• Month & Year: ${monthYear}`,
    '',
    `Recommendation: ${recommendation}`,
    '',
    '— SpendWise Smart Expense Tracker',
  ].join('\n');

  const accentBadgeBg =
    alert.severity === 'info' ? '#DBEAFE' : alert.severity === 'warning' ? '#FEF3C7' : '#FEE2E2';
  const accentBadgeText =
    alert.severity === 'info' ? '#1D4ED8' : alert.severity === 'warning' ? '#B45309' : '#B91C1C';

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:24px;background-color:#F1F5F9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0F172A;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;margin:0 auto;background:#FFFFFF;border-radius:16px;overflow:hidden;border:1px solid #E2E8F0;">
    <tr>
      <td style="padding:24px 28px;background:linear-gradient(135deg,#1E1B4B 0%,#4F46E5 55%,#0D9488 100%);color:#FFFFFF;">
        <div style="font-size:20px;font-weight:800;letter-spacing:-0.02em;">SpendWise</div>
        <div style="font-size:12px;opacity:0.85;margin-top:2px;">Smart Expense Tracker · Automated Budget Alert</div>
      </td>
    </tr>
    <tr>
      <td style="padding:26px 28px;">
        <span style="display:inline-block;padding:5px 12px;border-radius:999px;background:${accentBadgeBg};color:${accentBadgeText};font-size:12px;font-weight:700;">
          ${escapeHtml(alertTypeLabel)}
        </span>
        <h2 style="margin:14px 0 8px;font-size:20px;line-height:1.3;color:#0F172A;">
          ${escapeHtml(alert.title)}
        </h2>
        <p style="margin:0 0 20px;font-size:14px;line-height:1.55;color:#475569;">
          Hi <strong>${escapeHtml(userName)}</strong>, ${escapeHtml(alert.message)}
        </p>

        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:12px;">
          <tr>
            <td style="padding:11px 16px;border-bottom:1px solid #E2E8F0;font-size:13px;color:#64748B;">Budget Category</td>
            <td style="padding:11px 16px;border-bottom:1px solid #E2E8F0;font-size:13px;font-weight:700;text-align:right;color:#0F172A;">${escapeHtml(categoryName)}</td>
          </tr>
          <tr>
            <td style="padding:11px 16px;border-bottom:1px solid #E2E8F0;font-size:13px;color:#64748B;">Month &amp; Year</td>
            <td style="padding:11px 16px;border-bottom:1px solid #E2E8F0;font-size:13px;font-weight:700;text-align:right;color:#0F172A;">${escapeHtml(monthYear)}</td>
          </tr>
          <tr>
            <td style="padding:11px 16px;border-bottom:1px solid #E2E8F0;font-size:13px;color:#64748B;">Planned Monthly Budget</td>
            <td style="padding:11px 16px;border-bottom:1px solid #E2E8F0;font-size:13px;font-weight:700;text-align:right;color:#0F172A;">${escapeHtml(formatCurrency(plannedAmount, currency))}</td>
          </tr>
          <tr>
            <td style="padding:11px 16px;border-bottom:1px solid #E2E8F0;font-size:13px;color:#64748B;">${alert.alertCategory === 'planning' ? 'Planned Category Total' : 'Actual Spending'}</td>
            <td style="padding:11px 16px;border-bottom:1px solid #E2E8F0;font-size:13px;font-weight:700;text-align:right;color:#0F172A;">${escapeHtml(formatCurrency(actualAmount, currency))}</td>
          </tr>
          <tr>
            <td style="padding:11px 16px;font-size:13px;color:#64748B;">Remaining / Exceeded</td>
            <td style="padding:11px 16px;font-size:13px;font-weight:800;text-align:right;color:${delta < 0 ? '#DC2626' : '#059669'};">${escapeHtml(remainingOrExceededLabel)}</td>
          </tr>
        </table>

        <div style="margin-top:20px;padding:14px 16px;border-radius:10px;background:#EEF2FF;border-left:4px solid #4F46E5;">
          <div style="font-size:12px;font-weight:700;color:#4338CA;text-transform:uppercase;letter-spacing:0.04em;margin-bottom:4px;">Recommendation</div>
          <div style="font-size:13px;line-height:1.5;color:#1E293B;">${escapeHtml(recommendation)}</div>
        </div>
      </td>
    </tr>
    <tr>
      <td style="padding:16px 28px;background:#F8FAFC;border-top:1px solid #E2E8F0;font-size:12px;color:#64748B;text-align:center;">
        Sent automatically to ${escapeHtml(recipient)} by SpendWise – Smart Expense Tracker.
      </td>
    </tr>
  </table>
</body>
</html>`;

  return {
    to: recipient,
    subject,
    text,
    html,
  };
}

export async function checkEmailServerHealth() {
  try {
    const data = await healthApi.check();
    return {
      connected: Boolean(data.ok),
      configured: Boolean(data.configured),
      provider: data.provider || null,
      senderLabel: data.senderLabel || null,
      resendSandboxMode: Boolean(data.resendSandboxMode),
      supabase: data.supabase || null,
    };
  } catch {
    return {
      connected: false,
      configured: false,
      provider: null,
      senderLabel: null,
      resendSandboxMode: false,
      supabase: null,
    };
  }
}

async function sendEmailViaBackend(payload, alertMeta = {}) {
  try {
    const data = await emailAlertsApi.send({
      to: payload.to,
      subject: payload.subject,
      text: payload.text,
      html: payload.html,
      scope: alertMeta.scope,
      alertCategory: alertMeta.alertCategory,
      alertTitle: alertMeta.alertTitle,
      forceTest: Boolean(alertMeta.forceTest),
    });

    return {
      success: true,
      deliveryStatus: 'sent',
      provider: data.provider || 'resend',
      messageId: data.messageId || null,
      logId: data.logId || null,
      retryable: true,
      code: null,
      errorMessage: null,
    };
  } catch (err) {
    const code = err?.data?.code || null;
    const isRestriction =
      code === 'RESEND_DOMAIN_RESTRICTION' ||
      err?.data?.status === 'skipped_unverified_domain';

    return {
      success: false,
      deliveryStatus: isRestriction ? 'skipped_unverified_domain' : 'failed',
      provider: null,
      messageId: null,
      logId: err?.data?.logId || null,
      retryable: err?.data?.retryable !== false && !isRestriction,
      code,
      errorMessage:
        err?.message ||
        'Unable to deliver alert email through SpendWise backend.',
    };
  }
}

function upsertAlertLog(entry) {
  const existing = getEmailAlertLogs();
  const idx = existing.findIndex((item) => item.id === entry.id);
  const next =
    idx !== -1
      ? existing.map((item, i) => (i === idx ? entry : item))
      : [entry, ...existing];
  return saveEmailAlertLogs(next);
}

function isAlertEligibleForEmail(alert, emailAlertType) {
  if (emailAlertType === 'all_thresholds') {
    return true;
  }
  if (emailAlertType === 'warning_and_exceeded') {
    return alert.severity === 'danger' || alert.severity === 'warning';
  }
  if (emailAlertType === 'exceeded') {
    return alert.severity === 'danger' && alert.alertCategory !== 'planning';
  }
  // Default: 'planning_and_exceeded'
  return alert.severity === 'danger';
}

/**
 * Evaluates 50%, 80%, and 100%+ budget threshold notifications:
 * 1) Persists in-app notifications for every registered user in Supabase `notifications`.
 * 2) Sends automatic emails via Resend for eligible alerts (skipping repeated attempts if Resend rejected an unverified recipient).
 */
export async function processBudgetNotificationsAndEmails({
  user,
  budgetStatus,
  settings,
  emailServerStatus,
  forceTest = false,
  recipientOverride = '',
  onLogsChange,
}) {
  if (!user?.email) return { notifications: [], emailResults: [] };

  const monthKey = budgetStatus.monthKey;
  const emailAlertType = settings?.emailAlertType || 'planning_and_exceeded';
  const emailEnabled = settings?.emailAlertsEnabled !== false;
  const resendSandboxMode = Boolean(emailServerStatus?.resendSandboxMode);

  // If Resend moved to a verified custom domain, lift any old sandbox recipient blocks
  const blockedRecipients = getBlockedRecipients();
  if (!resendSandboxMode && Object.keys(blockedRecipients).length > 0) {
    saveBlockedRecipients({});
  }

  const sentMap = getSentSignatureMap();
  const activePrefix = `${monthKey}:${user.email}:`;
  const activeKeys = new Set(
    budgetStatus.alerts.map((a) => `${activePrefix}${a.id}:${a.thresholdLevel}`)
  );

  // Prune resolved threshold signatures so re-crossing triggers cleanly
  let pruned = false;
  for (const key of Object.keys(sentMap)) {
    if (key.startsWith(activePrefix) && !activeKeys.has(key)) {
      delete sentMap[key];
      pruned = true;
    }
  }
  if (pruned) {
    saveSentSignatureMap(sentMap);
  }

  const targetAlerts = forceTest
    ? [
        budgetStatus.alerts.find((a) => a.severity === 'danger') ||
          budgetStatus.alerts[0] || {
            id: 'test_alert',
            scope: 'Monthly Budget',
            budgetCategory: 'Overall Monthly Budget',
            alertCategory: 'spending',
            thresholdPercent: 100,
            thresholdLevel: 'test',
            severity: 'danger',
            plannedBudget: budgetStatus.overall.limit,
            actualSpending: budgetStatus.overall.spent,
            remainingOrExceeded: budgetStatus.overall.remaining,
            title: 'SpendWise Automatic Email Test',
            message: `Test alert confirming Resend email delivery for ${getFullMonthYearLabel(
              monthKey
            )}.`,
          },
      ]
    : budgetStatus.alerts;

  const emailResults = [];
  const notificationsToSave = [];

  for (const alert of targetAlerts) {
    const signature = `${monthKey}:${user.email}:${alert.id}:${alert.thresholdLevel}`;
    const alreadyProcessed = !forceTest && Boolean(sentMap[signature]);
    if (alreadyProcessed) continue;

    const shouldSendEmail = forceTest || (emailEnabled && isAlertEligibleForEmail(alert, emailAlertType));
    const recipient = (recipientOverride || user.email).trim().toLowerCase();

    let emailStatus = 'not_sent';
    let emailError = null;

    if (!emailEnabled && !forceTest) {
      emailStatus = 'disabled';
    } else if (shouldSendEmail) {
      const cachedRejection = !forceTest && resendSandboxMode ? blockedRecipients[recipient] : null;
      if (cachedRejection) {
        emailStatus = 'skipped_unverified_domain';
        emailError = cachedRejection;
      } else {
        const payload = buildBudgetEmailPayload({
          user,
          alert,
          budgetStatus,
          currency: settings?.currency || 'INR',
          recipientOverride,
        });

        const entryId = `mail_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const pendingEntry = {
          id: entryId,
          to: payload.to,
          subject: payload.subject,
          body: payload.text,
          html: payload.html,
          scope: alert.scope,
          alertCategory: alert.alertCategory || 'spending',
          alertTitle: alert.title,
          deliveryStatus: 'sending',
          provider: 'resend',
          messageId: null,
          errorMessage: null,
          sentAt: new Date().toISOString(),
        };

        const logsAfterPending = upsertAlertLog(pendingEntry);
        if (onLogsChange) onLogsChange(logsAfterPending);

        const result = await sendEmailViaBackend(payload, {
          scope: alert.scope,
          alertCategory: alert.alertCategory || 'spending',
          alertTitle: alert.title,
          forceTest,
        });

        if (result.code === 'RESEND_DOMAIN_RESTRICTION' && resendSandboxMode) {
          blockedRecipients[recipient] = result.errorMessage;
          saveBlockedRecipients(blockedRecipients);
        }

        const finalEntry = {
          ...pendingEntry,
          id: result.logId || pendingEntry.id,
          deliveryStatus:
            result.deliveryStatus === 'skipped_unverified_domain'
              ? 'failed'
              : result.deliveryStatus,
          uiStatus: result.deliveryStatus,
          provider: result.provider,
          messageId: result.messageId,
          errorMessage: result.errorMessage,
          sentAt: new Date().toISOString(),
        };

        const logsAfterFinish = upsertAlertLog(finalEntry);
        if (onLogsChange) onLogsChange(logsAfterFinish);
        emailResults.push(finalEntry);

        emailStatus = result.deliveryStatus;
        emailError = result.errorMessage;
      }
    }

    if (!forceTest) {
      sentMap[signature] = { emailStatus, at: new Date().toISOString() };
      saveSentSignatureMap(sentMap);

      notificationsToSave.push({
        alertKey: `${monthKey}:${alert.id}:${alert.thresholdLevel}`,
        title: alert.title,
        message: alert.message,
        category: alert.budgetCategory || alert.scope || 'Overall Monthly Budget',
        thresholdLevel: alert.thresholdPercent || (alert.severity === 'warning' ? 80 : 100),
        alertType: alert.thresholdLevel || 'threshold_100',
        emailStatus,
        emailError,
        isRead: false,
      });
    }
  }

  let savedNotifications = [];
  if (notificationsToSave.length > 0) {
    try {
      const res = await notificationsApi.upsert(notificationsToSave);
      savedNotifications = res.notifications || [];
    } catch {
      // Non-blocking if notifications table has not been migrated yet
    }
  }

  return { notifications: savedNotifications, emailResults };
}

export async function retryEmailAlertLog(logEntry, onLogsChange) {
  if (!logEntry) return null;

  const sendingEntry = {
    ...logEntry,
    deliveryStatus: 'sending',
    errorMessage: null,
    sentAt: new Date().toISOString(),
  };
  const logsPending = upsertAlertLog(sendingEntry);
  if (onLogsChange) onLogsChange(logsPending);

  const result = await sendEmailViaBackend(
    {
      to: logEntry.to,
      subject: logEntry.subject,
      text: logEntry.body,
      html: logEntry.html || `<pre>${logEntry.body}</pre>`,
    },
    {
      scope: logEntry.scope,
      alertCategory: logEntry.alertCategory,
      alertTitle: logEntry.alertTitle,
      forceTest: true,
    }
  );

  const finalEntry = {
    ...sendingEntry,
    id: result.logId || sendingEntry.id,
    deliveryStatus:
      result.deliveryStatus === 'skipped_unverified_domain'
        ? 'failed'
        : result.deliveryStatus,
    uiStatus: result.deliveryStatus,
    provider: result.provider,
    messageId: result.messageId,
    errorMessage: result.errorMessage,
    sentAt: new Date().toISOString(),
  };

  const logsFinished = upsertAlertLog(finalEntry);
  if (onLogsChange) onLogsChange(logsFinished);
  return finalEntry;
}
