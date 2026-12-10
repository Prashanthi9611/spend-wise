const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '');
const DIRECT_API_FALLBACK = 'http://127.0.0.1:5001/api';
const SESSION_KEY = 'spendwise_session';

let onAuthExpiredCallback = null;
let refreshPromise = null;

export function setAuthExpiredHandler(cb) {
  onAuthExpiredCallback = cb;
}

export function getStoredSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveStoredSession(session) {
  if (!session) {
    localStorage.removeItem(SESSION_KEY);
    return;
  }
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function clearStoredSession() {
  localStorage.removeItem(SESSION_KEY);
}

async function rawFetch(url, options) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    const text = await res.text();
    let data = {};
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = { __nonJson: true };
      }
    }
    return { res, data };
  } finally {
    clearTimeout(timeoutId);
  }
}

async function requestWithFallback(path, options) {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  try {
    const first = await rawFetch(`${API_BASE_URL}${normalizedPath}`, options);
    if (first.res.status === 500 && first.data?.__nonJson) {
      throw new Error('Proxy returned non-JSON 500');
    }
    return first;
  } catch {
    if (API_BASE_URL.startsWith('/')) {
      return rawFetch(`${DIRECT_API_FALLBACK}${normalizedPath}`, options);
    }
    throw new Error('Unable to connect to SpendWise backend server.');
  }
}

async function attemptSessionRefresh() {
  if (refreshPromise) return refreshPromise;
  const current = getStoredSession();
  if (!current?.refreshToken) return null;

  refreshPromise = (async () => {
    try {
      const { res, data } = await requestWithFallback('/auth/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: current.refreshToken }),
      });

      if (!res.ok || !data?.session?.accessToken) {
        clearStoredSession();
        return null;
      }

      saveStoredSession(data.session);
      return data.session;
    } catch {
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

export async function apiRequest(path, { method = 'GET', body, auth = true } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (auth) {
    const session = getStoredSession();
    if (!session?.accessToken) {
      const err = new Error('Please sign in to continue.');
      err.status = 401;
      throw err;
    }
    headers.Authorization = `Bearer ${session.accessToken}`;
  }

  const fetchOpts = {
    method,
    headers,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  };

  let { res, data } = await requestWithFallback(path, fetchOpts);

  if (auth && res.status === 401) {
    const refreshed = await attemptSessionRefresh();
    if (refreshed?.accessToken) {
      fetchOpts.headers = {
        ...headers,
        Authorization: `Bearer ${refreshed.accessToken}`,
      };
      ({ res, data } = await requestWithFallback(path, fetchOpts));
    } else {
      clearStoredSession();
      if (onAuthExpiredCallback) onAuthExpiredCallback();
    }
  }

  if (!res.ok || data?.ok === false) {
    const err = new Error(
      data?.error || `Request failed with status ${res.status}`
    );
    err.status = res.status;
    err.data = data;
    throw err;
  }

  return data;
}

export const authApi = {
  signup: (payload) => apiRequest('/auth/signup', { method: 'POST', body: payload, auth: false }),
  login: (payload) => apiRequest('/auth/login', { method: 'POST', body: payload, auth: false }),
  logout: () => apiRequest('/auth/logout', { method: 'POST' }),
  me: () => apiRequest('/auth/me'),
  updateProfile: (payload) => apiRequest('/profile', { method: 'PATCH', body: payload }),
};

export const transactionsApi = {
  list: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return apiRequest(`/transactions${qs ? `?${qs}` : ''}`);
  },
  create: (payload) => apiRequest('/transactions', { method: 'POST', body: payload }),
  bulkCreate: (transactions) =>
    apiRequest('/transactions/bulk', { method: 'POST', body: { transactions } }),
  update: (id, payload) => apiRequest(`/transactions/${id}`, { method: 'PATCH', body: payload }),
  remove: (id) => apiRequest(`/transactions/${id}`, { method: 'DELETE' }),
  clearAll: () => apiRequest('/transactions', { method: 'DELETE' }),
};

export const budgetsApi = {
  get: (month) => apiRequest(`/budgets${month ? `?month=${encodeURIComponent(month)}` : ''}`),
  save: (payload) => apiRequest('/budgets', { method: 'PUT', body: payload }),
};

export const analyticsApi = {
  getDashboard: (month) =>
    apiRequest(`/dashboard${month ? `?month=${encodeURIComponent(month)}` : ''}`),
  getInsights: (month) =>
    apiRequest(`/insights${month ? `?month=${encodeURIComponent(month)}` : ''}`),
};

export const settingsApi = {
  get: () => apiRequest('/settings'),
  update: (payload) => apiRequest('/settings', { method: 'PATCH', body: payload }),
};

export const emailAlertsApi = {
  list: () => apiRequest('/email-alerts'),
  send: (payload) => apiRequest('/send-alert', { method: 'POST', body: payload }),
  clear: () => apiRequest('/email-alerts', { method: 'DELETE' }),
};

export const notificationsApi = {
  list: () => apiRequest('/notifications'),
  upsert: (notifications) =>
    apiRequest('/notifications', { method: 'POST', body: { notifications } }),
  markRead: (id) => apiRequest(`/notifications/${id}/read`, { method: 'PATCH' }),
  markAllRead: () => apiRequest('/notifications/read-all', { method: 'POST' }),
  clear: () => apiRequest('/notifications', { method: 'DELETE' }),
};

export const healthApi = {
  check: () => apiRequest('/health', { auth: false }),
};
