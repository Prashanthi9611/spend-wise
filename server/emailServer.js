import http from 'node:http';
import { getBackendConfig } from './env.js';
import {
  checkSupabaseHealth,
  createAnonClient,
  extractBearerToken,
  mapSupabaseError,
  requireAuth,
} from './supabaseClient.js';
import { getProviderMeta, sendEmailMessage } from './emailDelivery.js';
import { categorizeServerTransaction } from './categorizer.js';
import { computeBudgetStatus, computeMonthlyAnalytics, getCurrentMonthKey } from './analytics.js';

const DEFAULT_CATEGORY_LIMITS = {
  Food: 4500,
  Shopping: 4000,
  Travel: 2500,
  Bills: 3500,
  Entertainment: 2000,
  Education: 2500,
  Healthcare: 1500,
  Groceries: 3500,
  Others: 1000,
};

function sendJson(res, statusCode, data) {
  const { corsOrigin } = getBackendConfig();
  res.writeHead(statusCode, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': corsOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  });
  res.end(JSON.stringify(data));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 2e6) {
        reject(new Error('Request payload too large'));
      }
    });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('Invalid JSON request body'));
      }
    });
    req.on('error', reject);
  });
}

function buildInitials(name, email) {
  const base = (name || email || 'SW').trim();
  const parts = base.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return base.slice(0, 2).toUpperCase();
}

function formatUserResponse(authUser, profileRow) {
  const name =
    profileRow?.name ||
    authUser?.user_metadata?.name ||
    (authUser?.email ? authUser.email.split('@')[0] : 'SpendWise User');
  const email = profileRow?.email || authUser?.email || '';
  const role = profileRow?.role || authUser?.user_metadata?.role || 'SpendWise Member';

  return {
    id: authUser.id,
    name,
    email,
    role,
    avatarInitials: buildInitials(name, email),
  };
}

function formatTransactionRow(row) {
  return {
    id: row.id,
    title: row.title,
    merchant: row.merchant,
    amount: Number(row.amount),
    type: row.type,
    category: row.category,
    date: String(row.date).slice(0, 10),
    note: row.note || '',
    source: row.source || 'manual',
    createdAt: row.created_at,
  };
}

function formatBudgetRow(row) {
  return {
    monthlyLimit: Number(row?.monthly_limit ?? 25000),
    categoryLimits: {
      ...DEFAULT_CATEGORY_LIMITS,
      ...(row?.category_limits || {}),
    },
  };
}

function formatSettingsRow(row) {
  return {
    currency: row?.currency || 'INR',
    theme: row?.theme || 'light',
    alertThreshold: Number(row?.alert_threshold ?? 80),
    emailAlertsEnabled: row?.email_alerts_enabled !== false,
    emailAlertType: row?.email_alert_type || 'planning_and_exceeded',
  };
}

const rejectedSandboxRecipients = new Map();

function formatEmailAlertRow(row) {
  return {
    id: row.id,
    to: row.recipient_email,
    subject: row.subject,
    body: row.body,
    scope: row.scope,
    alertCategory: row.alert_category,
    alertTitle: row.alert_title,
    deliveryStatus: row.delivery_status,
    provider: row.provider,
    messageId: row.message_id,
    errorMessage: row.error_message,
    sentAt: row.sent_at,
  };
}

function formatNotificationRow(row) {
  return {
    id: row.id,
    alertKey: row.alert_key,
    title: row.title,
    message: row.message,
    category: row.category,
    thresholdLevel: Number(row.threshold_level || 100),
    alertType: row.alert_type,
    emailStatus: row.email_status,
    emailError: row.email_error || null,
    isRead: Boolean(row.is_read),
    createdAt: row.created_at,
  };
}

async function ensureUserDefaults(client, authUser) {
  const name =
    authUser?.user_metadata?.name ||
    (authUser?.email ? authUser.email.split('@')[0] : 'SpendWise User');
  const role = authUser?.user_metadata?.role || 'SpendWise Member';

  const { data: profile } = await client
    .from('profiles')
    .select('*')
    .eq('id', authUser.id)
    .maybeSingle();

  let activeProfile = profile;
  if (!activeProfile) {
    const { data: inserted } = await client
      .from('profiles')
      .upsert(
        { id: authUser.id, name, email: authUser.email, role },
        { onConflict: 'id' }
      )
      .select()
      .maybeSingle();
    activeProfile = inserted;
  }

  const { data: budget } = await client
    .from('budgets')
    .select('*')
    .eq('user_id', authUser.id)
    .maybeSingle();

  if (!budget) {
    await client
      .from('budgets')
      .upsert(
        {
          user_id: authUser.id,
          monthly_limit: 25000,
          category_limits: DEFAULT_CATEGORY_LIMITS,
        },
        { onConflict: 'user_id' }
      );
  }

  const { data: userSettings } = await client
    .from('user_settings')
    .select('*')
    .eq('user_id', authUser.id)
    .maybeSingle();

  if (!userSettings) {
    await client
      .from('user_settings')
      .upsert(
        {
          user_id: authUser.id,
          currency: 'INR',
          theme: 'light',
          alert_threshold: 80,
          email_alerts_enabled: true,
          email_alert_type: 'planning_and_exceeded',
        },
        { onConflict: 'user_id' }
      );
  }

  return activeProfile;
}

function validateTransactionInput(body) {
  const title = String(body.title || body.merchant || '').trim();
  const merchant = String(body.merchant || title || '').trim();
  const amount = Number(body.amount);
  const type = body.type === 'income' ? 'income' : 'expense';
  const date = String(body.date || '').slice(0, 10);
  const note = String(body.note || '').trim();
  const source = String(body.source || 'manual').trim();

  if (!title) {
    return { error: 'Transaction title or merchant name is required.' };
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    return { error: 'Amount must be a positive number greater than 0.' };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return { error: 'Valid transaction date (YYYY-MM-DD) is required.' };
  }

  const rawCategory = String(body.category || '').trim();
  const category =
    !rawCategory || rawCategory.toLowerCase() === 'auto'
      ? categorizeServerTransaction(`${title} ${merchant} ${note}`, type)
      : rawCategory;

  return {
    value: {
      title,
      merchant: merchant || title,
      amount: Number(amount.toFixed(2)),
      type,
      category,
      date,
      note,
      source,
    },
  };
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    sendJson(res, 204, {});
    return;
  }

  const parsedUrl = new URL(req.url, 'http://127.0.0.1');
  const pathname = parsedUrl.pathname;

  try {
    // Health endpoint
    if (req.method === 'GET' && pathname === '/api/health') {
      const [emailMeta, supabaseMeta] = await Promise.all([
        Promise.resolve(getProviderMeta()),
        checkSupabaseHealth(),
      ]);
      sendJson(res, 200, {
        ok: true,
        configured: emailMeta.configured,
        provider: emailMeta.provider,
        senderLabel: emailMeta.senderLabel,
        resendSandboxMode: emailMeta.resendSandboxMode,
        supabase: supabaseMeta,
      });
      return;
    }

    // AUTH ROUTES
    if (req.method === 'POST' && pathname === '/api/auth/signup') {
      const body = await readJsonBody(req);
      const name = String(body.name || '').trim();
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      const role = String(body.role || 'SpendWise Member').trim();

      if (name.length < 2) {
        sendJson(res, 400, { ok: false, error: 'Full name must be at least 2 characters.' });
        return;
      }
      if (!email || !email.includes('@')) {
        sendJson(res, 400, { ok: false, error: 'Valid email address is required.' });
        return;
      }
      if (password.length < 6) {
        sendJson(res, 400, { ok: false, error: 'Password must be at least 6 characters.' });
        return;
      }

      const supabase = createAnonClient();
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { name, role },
        },
      });

      if (error) {
        sendJson(res, 400, { ok: false, error: error.message });
        return;
      }

      if (!data.session) {
        sendJson(res, 201, {
          ok: true,
          requiresEmailConfirmation: true,
          message:
            'Account created! Please check your email inbox and click the confirmation link before signing in.',
          user: data.user ? formatUserResponse(data.user, { name, email, role }) : null,
        });
        return;
      }

      const { createAuthenticatedClient } = await import('./supabaseClient.js');
      const authClient = createAuthenticatedClient(data.session.access_token);
      const profile = await ensureUserDefaults(authClient, data.user);

      sendJson(res, 201, {
        ok: true,
        requiresEmailConfirmation: false,
        user: formatUserResponse(data.user, profile),
        session: {
          accessToken: data.session.access_token,
          refreshToken: data.session.refresh_token,
          expiresAt: data.session.expires_at,
        },
      });
      return;
    }

    if (req.method === 'POST' && pathname === '/api/auth/login') {
      const body = await readJsonBody(req);
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');

      if (!email || !email.includes('@') || !password) {
        sendJson(res, 400, { ok: false, error: 'Email and password are required.' });
        return;
      }

      const supabase = createAnonClient();
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });

      if (error || !data?.session || !data?.user) {
        sendJson(res, 401, {
          ok: false,
          error: error?.message || 'Invalid email or password.',
        });
        return;
      }

      const { createAuthenticatedClient } = await import('./supabaseClient.js');
      const authClient = createAuthenticatedClient(data.session.access_token);
      const profile = await ensureUserDefaults(authClient, data.user);

      sendJson(res, 200, {
        ok: true,
        user: formatUserResponse(data.user, profile),
        session: {
          accessToken: data.session.access_token,
          refreshToken: data.session.refresh_token,
          expiresAt: data.session.expires_at,
        },
      });
      return;
    }

    if (req.method === 'POST' && pathname === '/api/auth/refresh') {
      const body = await readJsonBody(req);
      const refreshToken = String(body.refreshToken || '').trim();
      if (!refreshToken) {
        sendJson(res, 400, { ok: false, error: 'Refresh token is required.' });
        return;
      }

      const supabase = createAnonClient();
      const { data, error } = await supabase.auth.refreshSession({ refresh_token: refreshToken });
      if (error || !data?.session || !data?.user) {
        sendJson(res, 401, { ok: false, error: error?.message || 'Unable to refresh session.' });
        return;
      }

      const { createAuthenticatedClient } = await import('./supabaseClient.js');
      const authClient = createAuthenticatedClient(data.session.access_token);
      const profile = await ensureUserDefaults(authClient, data.user);

      sendJson(res, 200, {
        ok: true,
        user: formatUserResponse(data.user, profile),
        session: {
          accessToken: data.session.access_token,
          refreshToken: data.session.refresh_token,
          expiresAt: data.session.expires_at,
        },
      });
      return;
    }

    if (req.method === 'POST' && pathname === '/api/auth/logout') {
      const token = extractBearerToken(req);
      if (token) {
        const { createAuthenticatedClient } = await import('./supabaseClient.js');
        const authClient = createAuthenticatedClient(token);
        await authClient.auth.signOut().catch(() => { });
      }
      sendJson(res, 200, { ok: true });
      return;
    }

    if (req.method === 'GET' && pathname === '/api/auth/me') {
      const { user, client } = await requireAuth(req);
      const profile = await ensureUserDefaults(client, user);
      sendJson(res, 200, { ok: true, user: formatUserResponse(user, profile) });
      return;
    }

    // PROFILE UPDATE
    if (req.method === 'PATCH' && pathname === '/api/profile') {
      const { user, client } = await requireAuth(req);
      const body = await readJsonBody(req);
      const name = String(body.name || '').trim();
      const role = String(body.role || '').trim();

      if (name.length < 2) {
        sendJson(res, 400, { ok: false, error: 'Name must be at least 2 characters.' });
        return;
      }

      const { data, error } = await client
        .from('profiles')
        .upsert(
          {
            id: user.id,
            name,
            email: user.email,
            role: role || 'SpendWise Member',
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'id' }
        )
        .select()
        .single();

      if (error) {
        const mapped = mapSupabaseError(error, 'Failed to update profile');
        sendJson(res, mapped.statusCode, { ok: false, error: mapped.message });
        return;
      }

      await client.auth.updateUser({ data: { name, role: data.role } }).catch(() => { });
      sendJson(res, 200, { ok: true, user: formatUserResponse(user, data) });
      return;
    }

    // TRANSACTIONS CRUD
    if (req.method === 'GET' && pathname === '/api/transactions') {
      const { user, client } = await requireAuth(req);
      const month = parsedUrl.searchParams.get('month');
      const type = parsedUrl.searchParams.get('type');
      const category = parsedUrl.searchParams.get('category');

      let query = client
        .from('transactions')
        .select('*')
        .eq('user_id', user.id)
        .order('date', { ascending: false })
        .order('created_at', { ascending: false });

      if (type && type !== 'all') query = query.eq('type', type);
      if (category && category !== 'all') query = query.eq('category', category);
      if (month && /^\d{4}-\d{2}$/.test(month)) {
        const [y, m] = month.split('-').map(Number);
        const endDate = new Date(y, m, 0).toISOString().slice(0, 10);
        query = query.gte('date', `${month}-01`).lte('date', endDate);
      }

      const { data, error } = await query;
      if (error) {
        const mapped = mapSupabaseError(error, 'Failed to load transactions');
        sendJson(res, mapped.statusCode, { ok: false, error: mapped.message });
        return;
      }

      sendJson(res, 200, {
        ok: true,
        transactions: (data || []).map(formatTransactionRow),
      });
      return;
    }

    if (req.method === 'POST' && pathname === '/api/transactions') {
      const { user, client } = await requireAuth(req);
      const body = await readJsonBody(req);
      const validated = validateTransactionInput(body);
      if (validated.error) {
        sendJson(res, 400, { ok: false, error: validated.error });
        return;
      }

      const { data, error } = await client
        .from('transactions')
        .insert({ user_id: user.id, ...validated.value })
        .select()
        .single();

      if (error) {
        const mapped = mapSupabaseError(error, 'Failed to save transaction');
        sendJson(res, mapped.statusCode, { ok: false, error: mapped.message });
        return;
      }

      sendJson(res, 201, { ok: true, transaction: formatTransactionRow(data) });
      return;
    }

    if (req.method === 'POST' && pathname === '/api/transactions/bulk') {
      const { user, client } = await requireAuth(req);
      const body = await readJsonBody(req);
      const list = Array.isArray(body.transactions) ? body.transactions : [];
      if (list.length === 0) {
        sendJson(res, 400, { ok: false, error: 'No transactions provided for import.' });
        return;
      }

      const rowsToInsert = [];
      for (const item of list) {
        const validated = validateTransactionInput(item);
        if (validated.error) {
          sendJson(res, 400, { ok: false, error: validated.error });
          return;
        }
        rowsToInsert.push({ user_id: user.id, ...validated.value });
      }

      const { data, error } = await client
        .from('transactions')
        .insert(rowsToInsert)
        .select();

      if (error) {
        const mapped = mapSupabaseError(error, 'Failed to import transactions');
        sendJson(res, mapped.statusCode, { ok: false, error: mapped.message });
        return;
      }

      sendJson(res, 201, {
        ok: true,
        transactions: (data || []).map(formatTransactionRow),
      });
      return;
    }

    const txMatch = pathname.match(/^\/api\/transactions\/([^/]+)$/);
    if (txMatch && req.method === 'PATCH') {
      const txId = txMatch[1];
      const { user, client } = await requireAuth(req);
      const body = await readJsonBody(req);

      const updates = { updated_at: new Date().toISOString() };
      if (body.title !== undefined) updates.title = String(body.title).trim();
      if (body.merchant !== undefined) updates.merchant = String(body.merchant).trim();
      if (body.amount !== undefined) {
        const amt = Number(body.amount);
        if (!Number.isFinite(amt) || amt <= 0) {
          sendJson(res, 400, { ok: false, error: 'Amount must be greater than 0.' });
          return;
        }
        updates.amount = Number(amt.toFixed(2));
      }
      if (body.type !== undefined) updates.type = body.type === 'income' ? 'income' : 'expense';
      if (body.category !== undefined) updates.category = String(body.category).trim();
      if (body.date !== undefined) {
        const d = String(body.date).slice(0, 10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) {
          sendJson(res, 400, { ok: false, error: 'Invalid date format (YYYY-MM-DD).' });
          return;
        }
        updates.date = d;
      }
      if (body.note !== undefined) updates.note = String(body.note).trim();

      const { data, error } = await client
        .from('transactions')
        .update(updates)
        .eq('id', txId)
        .eq('user_id', user.id)
        .select()
        .single();

      if (error) {
        const mapped = mapSupabaseError(error, 'Failed to update transaction');
        sendJson(res, mapped.statusCode, { ok: false, error: mapped.message });
        return;
      }

      sendJson(res, 200, { ok: true, transaction: formatTransactionRow(data) });
      return;
    }

    if (txMatch && req.method === 'DELETE') {
      const txId = txMatch[1];
      const { user, client } = await requireAuth(req);
      const { error } = await client
        .from('transactions')
        .delete()
        .eq('id', txId)
        .eq('user_id', user.id);

      if (error) {
        const mapped = mapSupabaseError(error, 'Failed to delete transaction');
        sendJson(res, mapped.statusCode, { ok: false, error: mapped.message });
        return;
      }

      sendJson(res, 200, { ok: true, deletedId: txId });
      return;
    }

    if (req.method === 'DELETE' && pathname === '/api/transactions') {
      const { user, client } = await requireAuth(req);
      const { error } = await client
        .from('transactions')
        .delete()
        .eq('user_id', user.id);

      if (error) {
        const mapped = mapSupabaseError(error, 'Failed to clear transactions');
        sendJson(res, mapped.statusCode, { ok: false, error: mapped.message });
        return;
      }

      sendJson(res, 200, { ok: true });
      return;
    }

    // BUDGETS
    if (req.method === 'GET' && pathname === '/api/budgets') {
      const { user, client } = await requireAuth(req);
      const monthKey = parsedUrl.searchParams.get('month') || getCurrentMonthKey();

      const [{ data: budgetRow, error: bErr }, { data: txRows, error: tErr }, { data: settingsRow }] =
        await Promise.all([
          client.from('budgets').select('*').eq('user_id', user.id).maybeSingle(),
          client.from('transactions').select('*').eq('user_id', user.id),
          client.from('user_settings').select('*').eq('user_id', user.id).maybeSingle(),
        ]);

      if (bErr || tErr) {
        const mapped = mapSupabaseError(bErr || tErr, 'Failed to load budgets');
        sendJson(res, mapped.statusCode, { ok: false, error: mapped.message });
        return;
      }

      const budgets = formatBudgetRow(budgetRow);
      const settings = formatSettingsRow(settingsRow);
      const status = computeBudgetStatus(
        (txRows || []).map(formatTransactionRow),
        budgets,
        monthKey,
        settings.alertThreshold
      );

      sendJson(res, 200, { ok: true, budgets, status });
      return;
    }

    if (req.method === 'PUT' && pathname === '/api/budgets') {
      const { user, client } = await requireAuth(req);
      const body = await readJsonBody(req);
      const monthlyLimit = Math.max(0, Number(body.monthlyLimit) || 0);
      const categoryLimits = { ...DEFAULT_CATEGORY_LIMITS, ...(body.categoryLimits || {}) };

      const { data, error } = await client
        .from('budgets')
        .upsert(
          {
            user_id: user.id,
            monthly_limit: monthlyLimit,
            category_limits: categoryLimits,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'user_id' }
        )
        .select()
        .single();

      if (error) {
        const mapped = mapSupabaseError(error, 'Failed to save budgets');
        sendJson(res, mapped.statusCode, { ok: false, error: mapped.message });
        return;
      }

      sendJson(res, 200, { ok: true, budgets: formatBudgetRow(data) });
      return;
    }

    // DASHBOARD & INSIGHTS ANALYTICS
    if (req.method === 'GET' && (pathname === '/api/dashboard' || pathname === '/api/insights')) {
      const { user, client } = await requireAuth(req);
      const monthKey = parsedUrl.searchParams.get('month') || getCurrentMonthKey();

      const [{ data: txRows, error: tErr }, { data: budgetRow, error: bErr }, { data: settingsRow }] =
        await Promise.all([
          client.from('transactions').select('*').eq('user_id', user.id).order('date', { ascending: false }),
          client.from('budgets').select('*').eq('user_id', user.id).maybeSingle(),
          client.from('user_settings').select('*').eq('user_id', user.id).maybeSingle(),
        ]);

      if (tErr || bErr) {
        const mapped = mapSupabaseError(tErr || bErr, 'Failed to load analytics');
        sendJson(res, mapped.statusCode, { ok: false, error: mapped.message });
        return;
      }

      const transactions = (txRows || []).map(formatTransactionRow);
      const budgets = formatBudgetRow(budgetRow);
      const settings = formatSettingsRow(settingsRow);
      const analytics = computeMonthlyAnalytics(transactions, budgets, monthKey);
      const budgetStatus = computeBudgetStatus(
        transactions,
        budgets,
        monthKey,
        settings.alertThreshold
      );

      sendJson(res, 200, {
        ok: true,
        monthKey,
        analytics,
        budgetStatus,
        recentTransactions: transactions
          .filter((tx) => String(tx.date).slice(0, 7) === monthKey)
          .slice(0, 6),
      });
      return;
    }

    // SETTINGS
    if (req.method === 'GET' && pathname === '/api/settings') {
      const { user, client } = await requireAuth(req);
      const { data, error } = await client
        .from('user_settings')
        .select('*')
        .eq('user_id', user.id)
        .maybeSingle();

      if (error) {
        const mapped = mapSupabaseError(error, 'Failed to load settings');
        sendJson(res, mapped.statusCode, { ok: false, error: mapped.message });
        return;
      }

      sendJson(res, 200, { ok: true, settings: formatSettingsRow(data) });
      return;
    }

    if (req.method === 'PATCH' && pathname === '/api/settings') {
      const { user, client } = await requireAuth(req);
      const body = await readJsonBody(req);

      const updates = { user_id: user.id, updated_at: new Date().toISOString() };
      if (body.currency !== undefined) updates.currency = String(body.currency);
      if (body.theme !== undefined) updates.theme = body.theme === 'dark' ? 'dark' : 'light';
      if (body.alertThreshold !== undefined) {
        updates.alert_threshold = Math.min(100, Math.max(50, Number(body.alertThreshold) || 80));
      }
      if (body.emailAlertsEnabled !== undefined) {
        updates.email_alerts_enabled = Boolean(body.emailAlertsEnabled);
      }
      if (body.emailAlertType !== undefined) {
        updates.email_alert_type = String(body.emailAlertType);
      }

      const { data, error } = await client
        .from('user_settings')
        .upsert(updates, { onConflict: 'user_id' })
        .select()
        .single();

      if (error) {
        const mapped = mapSupabaseError(error, 'Failed to save settings');
        sendJson(res, mapped.statusCode, { ok: false, error: mapped.message });
        return;
      }

      if (body.monthlyBudget !== undefined) {
        await client
          .from('budgets')
          .upsert(
            {
              user_id: user.id,
              monthly_limit: Math.max(0, Number(body.monthlyBudget) || 0),
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'user_id' }
          );
      }

      sendJson(res, 200, { ok: true, settings: formatSettingsRow(data) });
      return;
    }

    // IN-APP NOTIFICATIONS
    if (req.method === 'GET' && pathname === '/api/notifications') {
      const { user, client } = await requireAuth(req);
      const { data, error } = await client
        .from('notifications')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(50);

      if (error) {
        const mapped = mapSupabaseError(error, 'Failed to load notifications');
        sendJson(res, mapped.statusCode, { ok: false, error: mapped.message });
        return;
      }

      const notifications = (data || []).map(formatNotificationRow);
      sendJson(res, 200, {
        ok: true,
        notifications,
        unreadCount: notifications.filter((n) => !n.isRead).length,
      });
      return;
    }

    if (req.method === 'POST' && pathname === '/api/notifications') {
      const { user, client } = await requireAuth(req);
      const body = await readJsonBody(req);
      const items = Array.isArray(body.notifications) ? body.notifications : [body];
      if (items.length === 0) {
        sendJson(res, 400, { ok: false, error: 'At least one notification is required.' });
        return;
      }

      const rows = items
        .filter((item) => item && item.alertKey && item.title && item.message)
        .map((item) => ({
          user_id: user.id,
          alert_key: String(item.alertKey),
          title: String(item.title),
          message: String(item.message),
          category: String(item.category || 'Overall Monthly Budget'),
          threshold_level: Number(item.thresholdLevel || 100),
          alert_type: String(item.alertType || 'threshold_100'),
          email_status: String(item.emailStatus || 'not_sent'),
          email_error: item.emailError ? String(item.emailError) : null,
          is_read: Boolean(item.isRead),
        }));

      if (rows.length === 0) {
        sendJson(res, 400, { ok: false, error: 'Valid notification fields are required.' });
        return;
      }

      const { data, error } = await client
        .from('notifications')
        .upsert(rows, { onConflict: 'user_id,alert_key' })
        .select();

      if (error) {
        const mapped = mapSupabaseError(error, 'Failed to save notification');
        sendJson(res, mapped.statusCode, { ok: false, error: mapped.message });
        return;
      }

      sendJson(res, 201, {
        ok: true,
        notifications: (data || []).map(formatNotificationRow),
      });
      return;
    }

    const notifReadMatch = pathname.match(/^\/api\/notifications\/([^/]+)\/read$/);
    if (notifReadMatch && req.method === 'PATCH') {
      const notifId = notifReadMatch[1];
      const { user, client } = await requireAuth(req);
      const { data, error } = await client
        .from('notifications')
        .update({ is_read: true })
        .eq('id', notifId)
        .eq('user_id', user.id)
        .select()
        .single();

      if (error) {
        const mapped = mapSupabaseError(error, 'Failed to mark notification as read');
        sendJson(res, mapped.statusCode, { ok: false, error: mapped.message });
        return;
      }

      sendJson(res, 200, { ok: true, notification: formatNotificationRow(data) });
      return;
    }

    if (req.method === 'POST' && pathname === '/api/notifications/read-all') {
      const { user, client } = await requireAuth(req);
      const { error } = await client
        .from('notifications')
        .update({ is_read: true })
        .eq('user_id', user.id)
        .eq('is_read', false);

      if (error) {
        const mapped = mapSupabaseError(error, 'Failed to mark notifications as read');
        sendJson(res, mapped.statusCode, { ok: false, error: mapped.message });
        return;
      }

      sendJson(res, 200, { ok: true });
      return;
    }

    if (req.method === 'DELETE' && pathname === '/api/notifications') {
      const { user, client } = await requireAuth(req);
      const { error } = await client
        .from('notifications')
        .delete()
        .eq('user_id', user.id);

      if (error) {
        const mapped = mapSupabaseError(error, 'Failed to clear notifications');
        sendJson(res, mapped.statusCode, { ok: false, error: mapped.message });
        return;
      }

      sendJson(res, 200, { ok: true });
      return;
    }

    // EMAIL ALERTS LOGS & DELIVERY
    if (req.method === 'GET' && pathname === '/api/email-alerts') {
      const { user, client } = await requireAuth(req);
      const { data, error } = await client
        .from('email_alerts')
        .select('*')
        .eq('user_id', user.id)
        .order('sent_at', { ascending: false })
        .limit(30);

      if (error) {
        const mapped = mapSupabaseError(error, 'Failed to load email alerts');
        sendJson(res, mapped.statusCode, { ok: false, error: mapped.message });
        return;
      }

      sendJson(res, 200, {
        ok: true,
        alerts: (data || []).map(formatEmailAlertRow),
      });
      return;
    }

    if (req.method === 'DELETE' && pathname === '/api/email-alerts') {
      const { user, client } = await requireAuth(req);
      const { error } = await client
        .from('email_alerts')
        .delete()
        .eq('user_id', user.id);

      if (error) {
        const mapped = mapSupabaseError(error, 'Failed to clear email alerts');
        sendJson(res, mapped.statusCode, { ok: false, error: mapped.message });
        return;
      }

      sendJson(res, 200, { ok: true });
      return;
    }

    if (req.method === 'POST' && pathname === '/api/send-alert') {
      const body = await readJsonBody(req);
      const to = String(body.to || '').trim().toLowerCase();
      const subject = String(body.subject || '').trim();
      const text = String(body.text || '').trim();
      const html = String(body.html || '').trim() || `<pre>${text}</pre>`;
      const forceTest = Boolean(body.forceTest);

      if (!to || !to.includes('@') || !subject || !text) {
        sendJson(res, 400, {
          ok: false,
          status: 'failed',
          retryable: false,
          error: 'Missing required email fields (valid recipient email, subject, and body).',
        });
        return;
      }

      // Optional authenticated DB persistence of email log
      let authCtx = null;
      if (extractBearerToken(req)) {
        try {
          authCtx = await requireAuth(req);
        } catch {
          authCtx = null;
        }
      }

      const providerMeta = getProviderMeta();
      if (!providerMeta.resendSandboxMode) {
        rejectedSandboxRecipients.clear();
      }

      // Do not repeatedly call Resend when recipient was already rejected under onboarding@resend.dev
      if (!forceTest && providerMeta.resendSandboxMode) {
        let cachedRestriction = rejectedSandboxRecipients.get(to) || null;
        if (!cachedRestriction && authCtx) {
          const { data: priorFailed } = await authCtx.client
            .from('email_alerts')
            .select('error_message')
            .eq('user_id', authCtx.user.id)
            .eq('recipient_email', to)
            .eq('delivery_status', 'failed')
            .ilike('error_message', '%Resend testing mode%')
            .limit(1);
          if (priorFailed && priorFailed.length > 0) {
            cachedRestriction = priorFailed[0].error_message;
            rejectedSandboxRecipients.set(to, cachedRestriction);
          }
        }

        if (cachedRestriction) {
          sendJson(res, 422, {
            ok: false,
            status: 'skipped_unverified_domain',
            code: 'RESEND_DOMAIN_RESTRICTION',
            retryable: false,
            error: cachedRestriction,
          });
          return;
        }
      }

      let dbLogId = body.logId || null;
      if (authCtx && !dbLogId) {
        const { data: insertedLog } = await authCtx.client
          .from('email_alerts')
          .insert({
            user_id: authCtx.user.id,
            recipient_email: to,
            subject,
            body: text,
            scope: body.scope || 'Budget Alert',
            alert_category: body.alertCategory || 'spending',
            alert_title: body.alertTitle || subject,
            delivery_status: 'sending',
          })
          .select()
          .maybeSingle();
        if (insertedLog) dbLogId = insertedLog.id;
      }

      try {
        const result = await sendEmailMessage({ to, subject, html, text });

        if (authCtx && dbLogId) {
          await authCtx.client
            .from('email_alerts')
            .update({
              delivery_status: 'sent',
              provider: result.provider,
              message_id: result.messageId,
              error_message: null,
              sent_at: new Date().toISOString(),
            })
            .eq('id', dbLogId)
            .eq('user_id', authCtx.user.id);
        }

        sendJson(res, 200, {
          ok: true,
          status: 'sent',
          provider: result.provider,
          messageId: result.messageId,
          logId: dbLogId,
        });
        return;
      } catch (err) {
        const safeErr = err?.message || 'Email provider failed to deliver the alert.';
        const isResendRestriction = err?.code === 'RESEND_DOMAIN_RESTRICTION';
        if (isResendRestriction && providerMeta.resendSandboxMode) {
          rejectedSandboxRecipients.set(to, safeErr);
        }
        console.error(`[SpendWise Email Server] Delivery failed: ${safeErr}`);

        if (authCtx && dbLogId) {
          await authCtx.client
            .from('email_alerts')
            .update({
              delivery_status: 'failed',
              error_message: safeErr,
              sent_at: new Date().toISOString(),
            })
            .eq('id', dbLogId)
            .eq('user_id', authCtx.user.id);
        }

        sendJson(res, err.statusCode || 502, {
          ok: false,
          status: isResendRestriction ? 'skipped_unverified_domain' : 'failed',
          code: err.code || null,
          retryable: err.retryable !== false,
          error: safeErr,
          logId: dbLogId,
        });
        return;
      }
    }

    sendJson(res, 404, { ok: false, error: `Endpoint not found: ${req.method} ${pathname}` });
  } catch (err) {
    const statusCode = err.statusCode || 500;
    if (statusCode >= 500) {
      console.error(`[SpendWise API] ${req.method} ${pathname} error:`, err.message);
    }
    sendJson(res, statusCode, { ok: false, error: err.message || 'Internal server error' });
  }
});

const port = Number(process.env.PORT || getBackendConfig().port);
server.listen(port, '0.0.0.0', () => {
  const emailMeta = getProviderMeta();
  console.log(
    `[SpendWise API Server] Listening on http://127.0.0.1:${port} (Email provider: ${emailMeta.provider || 'not configured'
    })`
  );
});
