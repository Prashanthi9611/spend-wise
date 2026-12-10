import { createClient } from '@supabase/supabase-js';
import { getBackendConfig } from './env.js';

export function createAnonClient() {
  const { supabaseUrl, supabaseKey } = getBackendConfig();
  if (!supabaseUrl || !supabaseKey) {
    throw new Error('SUPABASE_URL and SUPABASE_KEY must be configured in server .env');
  }
  return createClient(supabaseUrl, supabaseKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

export function createAuthenticatedClient(accessToken) {
  const { supabaseUrl, supabaseKey } = getBackendConfig();
  if (!supabaseUrl || !supabaseKey) {
    throw new Error('SUPABASE_URL and SUPABASE_KEY must be configured in server .env');
  }
  return createClient(supabaseUrl, supabaseKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  });
}

export function extractBearerToken(req) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.toLowerCase().startsWith('bearer ')) {
    return null;
  }
  return authHeader.slice(7).trim() || null;
}

export async function requireAuth(req) {
  const token = extractBearerToken(req);
  if (!token) {
    const err = new Error('Authentication required. Please sign in.');
    err.statusCode = 401;
    throw err;
  }

  const supabase = createAnonClient();
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data?.user) {
    const err = new Error(error?.message || 'Invalid or expired session. Please sign in again.');
    err.statusCode = 401;
    throw err;
  }

  return {
    user: data.user,
    token,
    client: createAuthenticatedClient(token),
  };
}

export async function checkSupabaseHealth() {
  const { supabaseUrl, supabaseKey } = getBackendConfig();
  if (!supabaseUrl || !supabaseKey) {
    return {
      configured: false,
      authReachable: false,
      schemaReady: false,
      message: 'Missing SUPABASE_URL or SUPABASE_KEY in .env',
    };
  }

  try {
    const authRes = await fetch(`${supabaseUrl}/auth/v1/settings`, {
      headers: { apikey: supabaseKey },
    });
    const authSettings = await authRes.json().catch(() => ({}));

    const restRes = await fetch(`${supabaseUrl}/rest/v1/transactions?select=id&limit=1`, {
      headers: {
        apikey: supabaseKey,
        Authorization: `Bearer ${supabaseKey}`,
      },
    });
    const restBody = await restRes.json().catch(() => ({}));
    const missingTransactions = restRes.status === 404 && restBody?.code === 'PGRST205';

    const notifRes = await fetch(`${supabaseUrl}/rest/v1/notifications?select=id&limit=1`, {
      headers: {
        apikey: supabaseKey,
        Authorization: `Bearer ${supabaseKey}`,
      },
    });
    const notifBody = await notifRes.json().catch(() => ({}));
    const missingNotifications = notifRes.status === 404 && notifBody?.code === 'PGRST205';
    const missingSchema = missingTransactions || missingNotifications;

    return {
      configured: true,
      authReachable: authRes.ok,
      emailConfirmRequired: authSettings?.mailer_autoconfirm === false,
      schemaReady: !missingSchema,
      notificationsTableReady: !missingNotifications,
      message: missingTransactions
        ? 'Database tables not found. Run supabase/schema.sql in Supabase SQL Editor.'
        : missingNotifications
        ? 'Run the updated notifications table section in supabase/schema.sql in Supabase SQL Editor.'
        : 'Supabase Auth and database schema are ready.',
    };
  } catch (err) {
    return {
      configured: true,
      authReachable: false,
      schemaReady: false,
      message: err?.message || 'Unable to reach Supabase.',
    };
  }
}

export function mapSupabaseError(error, fallbackMessage = 'Database operation failed') {
  if (!error) return { statusCode: 500, message: fallbackMessage };
  if (error.code === 'PGRST205') {
    return {
      statusCode: 503,
      message:
        'Supabase tables are not initialized yet. Please run spendwise/supabase/schema.sql in your Supabase SQL Editor.',
    };
  }
  if (error.code === '42501') {
    return {
      statusCode: 403,
      message:
        'Database permission denied (42501). Ensure RLS policies and GRANT privileges from supabase/schema.sql are applied for the authenticated role.',
    };
  }
  if (error.status === 401 || error.code === 'PGRST301') {
    return { statusCode: 401, message: 'Session expired. Please sign in again.' };
  }
  return {
    statusCode: error.status && error.status >= 400 ? error.status : 400,
    message: error.message || fallbackMessage,
  };
}
