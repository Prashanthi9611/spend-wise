import nodemailer from 'nodemailer';
import { loadEnvFile } from './env.js';

loadEnvFile();

function getSmtpPassword() {
  return process.env.SMTP_PASS || process.env.SMTP_PASSWORD || '';
}

function getFromEmail(fallback) {
  return (
    process.env.EMAIL_FROM ||
    process.env.SMTP_FROM ||
    process.env.RESEND_FROM ||
    process.env.SENDGRID_FROM ||
    fallback
  );
}

export function isResendSandboxSender() {
  const from = getFromEmail('onboarding@resend.dev').toLowerCase();
  return from.includes('onboarding@resend.dev') || from.endsWith('@resend.dev') || from.includes('@resend.dev>');
}

export function getActiveProvider() {
  if (process.env.RESEND_API_KEY) return 'resend';
  if (process.env.SENDGRID_API_KEY && getFromEmail('')) return 'sendgrid';
  if (process.env.SMTP_USER && getSmtpPassword()) return 'smtp';
  return null;
}

export function getProviderMeta() {
  const provider = getActiveProvider();
  let senderLabel = null;
  if (provider === 'resend') {
    senderLabel = getFromEmail('onboarding@resend.dev');
  } else if (provider === 'sendgrid') {
    senderLabel = getFromEmail('');
  } else if (provider === 'smtp') {
    senderLabel = getFromEmail(process.env.SMTP_USER);
  }
  return {
    configured: Boolean(provider),
    provider,
    senderLabel,
    resendSandboxMode: provider === 'resend' && isResendSandboxSender(),
  };
}

function isResendRecipientRestriction(status, message = '') {
  const lower = String(message).toLowerCase();
  return (
    lower.includes('only send testing emails to your own email') ||
    lower.includes('use our testing email address') ||
    lower.includes('verify a domain') ||
    (status === 403 && lower.includes('validation_error'))
  );
}

async function sendViaResend({ to, subject, html, text }) {
  const from = getFromEmail('SpendWise Alerts <onboarding@resend.dev>');
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject,
      html,
      text,
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const rawMessage = data?.message || data?.error || `Resend responded with HTTP ${res.status}`;
    const err = new Error(rawMessage);
    if (isResendRecipientRestriction(res.status, rawMessage)) {
      err.statusCode = 403;
      err.code = 'RESEND_DOMAIN_RESTRICTION';
      err.retryable = false;
      err.message =
        'Resend testing mode (onboarding@resend.dev) only permits emails to your verified Resend account email. Verify a custom domain in Resend to email other users.';
    } else {
      err.statusCode = res.status >= 400 ? res.status : 502;
      err.retryable = res.status >= 500;
    }
    throw err;
  }

  return { provider: 'resend', messageId: data.id || null };
}

async function sendViaSendGrid({ to, subject, html, text }) {
  const fromEmail = getFromEmail('');
  const res = await fetch('https://api.sendgrid.com/v3/mail/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.SENDGRID_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      personalizations: [{ to: [{ email: to }] }],
      from: { email: fromEmail, name: 'SpendWise Alerts' },
      subject,
      content: [
        { type: 'text/plain', value: text },
        { type: 'text/html', value: html },
      ],
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    let parsedMsg = `SendGrid responded with HTTP ${res.status}`;
    try {
      const parsed = JSON.parse(errText);
      if (parsed?.errors?.[0]?.message) parsedMsg = parsed.errors[0].message;
    } catch {
      // Keep default HTTP error message
    }
    const err = new Error(parsedMsg);
    err.statusCode = 502;
    err.retryable = res.status >= 500;
    throw err;
  }

  return {
    provider: 'sendgrid',
    messageId: res.headers.get('x-message-id') || null,
  };
}

async function sendViaSmtp({ to, subject, html, text }) {
  const host = process.env.SMTP_HOST || 'smtp.gmail.com';
  const port = Number(process.env.SMTP_PORT || 465);
  const secure = process.env.SMTP_SECURE ? process.env.SMTP_SECURE === 'true' : port === 465;

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure,
    auth: {
      user: process.env.SMTP_USER,
      pass: getSmtpPassword(),
    },
  });

  const fromAddress = getFromEmail(`SpendWise Alerts <${process.env.SMTP_USER}>`);
  const info = await transporter.sendMail({
    from: fromAddress,
    to,
    subject,
    text,
    html,
  });

  return { provider: 'smtp', messageId: info.messageId || null };
}

export async function sendEmailMessage({ to, subject, html, text }) {
  const provider = getActiveProvider();
  if (!provider) {
    const err = new Error(
      'Email provider is not configured on the backend. Add RESEND_API_KEY in spendwise/.env.'
    );
    err.statusCode = 503;
    err.code = 'EMAIL_NOT_CONFIGURED';
    err.retryable = false;
    throw err;
  }

  if (provider === 'resend') return sendViaResend({ to, subject, html, text });
  if (provider === 'sendgrid') return sendViaSendGrid({ to, subject, html, text });
  return sendViaSmtp({ to, subject, html, text });
}
