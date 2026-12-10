import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  analyticsApi,
  authApi,
  budgetsApi,
  clearStoredSession,
  emailAlertsApi,
  getStoredSession,
  healthApi,
  notificationsApi,
  saveStoredSession,
  setAuthExpiredHandler,
  settingsApi,
  transactionsApi,
} from '../services/apiClient';
import * as budgetService from '../services/budgetService';
import * as emailAlertService from '../services/emailAlertService';
import { getCurrentMonthKey } from '../utils/dateUtils';

const DEFAULT_PREFS = {
  currency: 'INR',
  theme: 'light',
  monthlyBudget: 25000,
  alertThreshold: 80,
  emailAlertsEnabled: true,
  emailAlertType: 'planning_and_exceeded',
  geminiApiKey: '',
};

const DEFAULT_BUDGET_CONFIG = {
  monthlyLimit: 25000,
  categoryLimits: {
    Food: 4500,
    Shopping: 4000,
    Travel: 2500,
    Bills: 3500,
    Entertainment: 2000,
    Education: 2500,
    Healthcare: 1500,
    Groceries: 3500,
    Others: 1000,
  },
};

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [dataLoading, setDataLoading] = useState(false);
  const [backendError, setBackendError] = useState('');

  const [settings, setSettings] = useState(DEFAULT_PREFS);
  const [transactions, setTransactions] = useState([]);
  const [budgets, setBudgets] = useState(DEFAULT_BUDGET_CONFIG);
  const [emailAlerts, setEmailAlerts] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [latestEmailAlert, setLatestEmailAlert] = useState(null);
  const [emailServerStatus, setEmailServerStatus] = useState({
    connected: false,
    configured: false,
    provider: null,
    senderLabel: null,
    resendSandboxMode: false,
    supabase: null,
  });
  const [toast, setToast] = useState(null);

  const inFlightSignaturesRef = useRef(new Set());

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', settings.theme || 'light');
  }, [settings.theme]);

  const showToast = useCallback((message, type = 'success') => {
    setToast({ id: Date.now(), message, type });
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  const refreshEmailServerHealth = useCallback(async () => {
    try {
      const data = await healthApi.check();
      const next = {
        connected: Boolean(data.ok),
        configured: Boolean(data.configured),
        provider: data.provider || null,
        senderLabel: data.senderLabel || null,
        resendSandboxMode: Boolean(data.resendSandboxMode),
        supabase: data.supabase || null,
      };
      setEmailServerStatus(next);
      return next;
    } catch {
      const offline = {
        connected: false,
        configured: false,
        provider: null,
        senderLabel: null,
        resendSandboxMode: false,
        supabase: null,
      };
      setEmailServerStatus(offline);
      return offline;
    }
  }, []);

  const refreshNotifications = useCallback(async () => {
    try {
      const res = await notificationsApi.list();
      setNotifications(res.notifications || []);
      return res.notifications || [];
    } catch {
      return [];
    }
  }, []);

  const userRef = useRef(user);
  const settingsRef = useRef(settings);
  const emailServerStatusRef = useRef(emailServerStatus);
  userRef.current = user;
  settingsRef.current = settings;
  emailServerStatusRef.current = emailServerStatus;

  const evaluateBudgetAlertsAndNotify = useCallback(
    async (
      nextTransactions,
      nextBudgets,
      { forceTest = false, recipientOverride = '', activeUser, activeSettings } = {}
    ) => {
      const targetUser = activeUser || userRef.current;
      const targetSettings = activeSettings || settingsRef.current;
      if (!targetUser?.email) return { notifications: [], emailResults: [] };
      const monthKey = getCurrentMonthKey();
      const budgetStatus = budgetService.calculateBudgetStatus(
        nextTransactions,
        nextBudgets,
        monthKey,
        targetSettings.alertThreshold || 80
      );

      const lockKey = `${monthKey}:${targetUser.email}:${budgetStatus.alerts
        .map((a) => `${a.id}:${a.thresholdLevel}`)
        .join('|')}`;
      if (!forceTest && inFlightSignaturesRef.current.has(lockKey)) {
        return { notifications: [], emailResults: [] };
      }
      inFlightSignaturesRef.current.add(lockKey);

      try {
        const result = await emailAlertService.processBudgetNotificationsAndEmails({
          user: targetUser,
          budgetStatus,
          settings: targetSettings,
          emailServerStatus: emailServerStatusRef.current,
          forceTest,
          recipientOverride,
          onLogsChange: (logs) => setEmailAlerts(logs),
        });

        if (result.notifications.length > 0) {
          await refreshNotifications();
        }

        if (result.emailResults.length > 0) {
          const refreshedLogs = await emailAlertsApi.list().catch(() => null);
          if (refreshedLogs?.alerts) {
            setEmailAlerts(refreshedLogs.alerts);
          }

          const first = result.emailResults[0];
          setLatestEmailAlert(first);

          if (first.deliveryStatus === 'sent') {
            showToast(`Email sent successfully to ${first.to}: ${first.alertTitle}`, 'success');
          } else {
            showToast(
              `In-app budget alert saved. Email not delivered to ${first.to}: ${first.errorMessage}`,
              'error'
            );
          }
        } else if (result.notifications.length > 0) {
          const firstNotif = result.notifications[0];
          showToast(`Budget Alert (${firstNotif.thresholdLevel}%): ${firstNotif.title}`, 'info');
        }

        return result;
      } finally {
        inFlightSignaturesRef.current.delete(lockKey);
      }
    },
    [refreshNotifications, showToast]
  );

  const loadWorkspaceData = useCallback(
    async (activeUser = null) => {
      setDataLoading(true);
      setBackendError('');
      try {
        const [txRes, budgetRes, settingsRes, alertRes, notifRes] = await Promise.all([
          transactionsApi.list(),
          budgetsApi.get(getCurrentMonthKey()),
          settingsApi.get(),
          emailAlertsApi.list(),
          notificationsApi.list().catch(() => ({ notifications: [] })),
        ]);

        const loadedTxs = txRes.transactions || [];
        const loadedBudgets = budgetRes.budgets || DEFAULT_BUDGET_CONFIG;
        const loadedSettings = settingsRes.settings
          ? {
              ...DEFAULT_PREFS,
              ...settingsRes.settings,
              monthlyBudget: loadedBudgets.monthlyLimit ?? DEFAULT_PREFS.monthlyBudget,
            }
          : DEFAULT_PREFS;

        setTransactions(loadedTxs);
        setBudgets(loadedBudgets);
        setSettings(loadedSettings);
        setEmailAlerts(alertRes.alerts || []);
        setNotifications(notifRes.notifications || []);

        if (activeUser?.email) {
          evaluateBudgetAlertsAndNotify(loadedTxs, loadedBudgets, {
            activeUser,
            activeSettings: loadedSettings,
          }).catch(() => {});
        }
      } catch (err) {
        setBackendError(err.message || 'Failed to load account data from database.');
        showToast(err.message || 'Failed to load workspace data.', 'error');
      } finally {
        setDataLoading(false);
      }
    },
    [evaluateBudgetAlertsAndNotify, showToast]
  );

  const resetLocalState = useCallback(() => {
    setUser(null);
    setTransactions([]);
    setBudgets(DEFAULT_BUDGET_CONFIG);
    setEmailAlerts([]);
    setNotifications([]);
    setLatestEmailAlert(null);
    setBackendError('');
  }, []);

  useEffect(() => {
    setAuthExpiredHandler(() => {
      resetLocalState();
      showToast('Your session expired. Please sign in again.', 'info');
    });
  }, [resetLocalState, showToast]);

  const bootedRef = useRef(false);

  useEffect(() => {
    if (bootedRef.current) return;
    bootedRef.current = true;

    (async () => {
      try {
        refreshEmailServerHealth();
        const session = getStoredSession();
        if (!session?.accessToken) {
          setAuthLoading(false);
          return;
        }

        const meRes = await authApi.me();
        setUser(meRes.user);
        setAuthLoading(false);
        await loadWorkspaceData(meRes.user);
      } catch {
        clearStoredSession();
        resetLocalState();
        setAuthLoading(false);
      }
    })();
    // Run once on mount to verify initial session cleanly without re-running on state updates
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auth Actions
  const login = async ({ email, password }) => {
    const res = await authApi.login({ email, password });
    saveStoredSession(res.session);
    setUser(res.user);
    await loadWorkspaceData(res.user);
    showToast(`Welcome back, ${res.user.name}!`);
    return res.user;
  };

  const signup = async ({ name, email, role, password }) => {
    const res = await authApi.signup({ name, email, role, password });
    if (res.requiresEmailConfirmation) {
      return { requiresEmailConfirmation: true, message: res.message };
    }
    saveStoredSession(res.session);
    setUser(res.user);
    await loadWorkspaceData(res.user);
    showToast('Account created and connected to SpendWise database!');
    return { requiresEmailConfirmation: false, user: res.user };
  };

  const logout = async () => {
    await authApi.logout().catch(() => {});
    clearStoredSession();
    resetLocalState();
  };

  const updateProfile = async (profileUpdates) => {
    const res = await authApi.updateProfile(profileUpdates);
    setUser(res.user);
    showToast('Profile updated in database.');
    return res.user;
  };

  const updateSettings = async (updates) => {
    const localOnly = {};
    const dbPayload = {};

    for (const [k, v] of Object.entries(updates)) {
      if (k === 'geminiApiKey') localOnly[k] = v;
      else dbPayload[k] = v;
    }

    const merged = { ...settings, ...updates };
    setSettings(merged);

    if (Object.keys(dbPayload).length > 0) {
      const res = await settingsApi.update(dbPayload);
      if (res.settings) {
        setSettings((prev) => ({
          ...prev,
          ...res.settings,
          ...localOnly,
          monthlyBudget:
            dbPayload.monthlyBudget !== undefined
              ? dbPayload.monthlyBudget
              : prev.monthlyBudget,
        }));
      }
      if (dbPayload.monthlyBudget !== undefined) {
        const nextBudgets = { ...budgets, monthlyLimit: dbPayload.monthlyBudget };
        setBudgets(nextBudgets);
        await evaluateBudgetAlertsAndNotify(transactions, nextBudgets, {
          activeSettings: merged,
        });
      }
    }
    showToast('Settings saved.');
  };

  // Transaction CRUD
  const createTransaction = async (txInput) => {
    const res = await transactionsApi.create(txInput);
    const created = res.transaction;
    const nextTxs = [created, ...transactions];
    setTransactions(nextTxs);
    await evaluateBudgetAlertsAndNotify(nextTxs, budgets);
    return created;
  };

  const importTransactions = async (txList) => {
    const res = await transactionsApi.bulkCreate(txList);
    const added = res.transactions || [];
    const nextTxs = [...added, ...transactions];
    setTransactions(nextTxs);
    await evaluateBudgetAlertsAndNotify(nextTxs, budgets);
    return added;
  };

  const editTransaction = async (id, updates) => {
    const res = await transactionsApi.update(id, updates);
    const updated = res.transaction;
    const nextTxs = transactions.map((tx) => (tx.id === id ? updated : tx));
    setTransactions(nextTxs);
    await evaluateBudgetAlertsAndNotify(nextTxs, budgets);
    return updated;
  };

  const removeTransaction = async (id) => {
    await transactionsApi.remove(id);
    const nextTxs = transactions.filter((tx) => tx.id !== id);
    setTransactions(nextTxs);
  };

  // Budgets
  const saveBudgetConfig = async (nextBudgets) => {
    const res = await budgetsApi.save(nextBudgets);
    const saved = res.budgets;
    setBudgets(saved);
    setSettings((prev) => ({ ...prev, monthlyBudget: saved.monthlyLimit }));
    showToast('Budget targets saved to database.');
    await evaluateBudgetAlertsAndNotify(transactions, saved);
    return saved;
  };

  const clearAllAccountData = async () => {
    await Promise.all([
      transactionsApi.clearAll(),
      emailAlertsApi.clear(),
      notificationsApi.clear().catch(() => {}),
    ]);
    const zeroLimits = Object.keys(budgets.categoryLimits || {}).reduce((acc, k) => {
      acc[k] = 0;
      return acc;
    }, {});
    const budgetRes = await budgetsApi.save({ monthlyLimit: 0, categoryLimits: zeroLimits });
    setTransactions([]);
    setEmailAlerts([]);
    setNotifications([]);
    setBudgets(budgetRes.budgets);
    setLatestEmailAlert(null);
    emailAlertService.clearEmailAlertLogs();
    showToast('All your stored transactions and budgets were cleared.', 'info');
  };

  // Notifications Actions
  const markNotificationRead = async (id) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
    );
    await notificationsApi.markRead(id).catch(() => {});
  };

  const markAllNotificationsRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    await notificationsApi.markAllRead().catch(() => {});
  };

  const clearNotifications = async () => {
    await notificationsApi.clear().catch(() => {});
    setNotifications([]);
    showToast('In-app notifications cleared.', 'info');
  };

  const sendTestEmailAlert = async (recipientOverride = '') => {
    const result = await evaluateBudgetAlertsAndNotify(transactions, budgets, {
      forceTest: true,
      recipientOverride,
    });
    if (result.emailResults.length === 0) {
      showToast('Please enter a valid recipient email address.', 'info');
    }
    return result.emailResults;
  };

  const retryEmailAlert = async (logEntry) => {
    const updated = await emailAlertService.retryEmailAlertLog(logEntry, setEmailAlerts);
    if (updated) {
      setLatestEmailAlert(updated);
      if (updated.deliveryStatus === 'sent') {
        showToast(`Email sent successfully to ${updated.to}`, 'success');
      } else {
        showToast(`Email not delivered: ${updated.errorMessage}`, 'error');
      }
    }
    return updated;
  };

  const clearEmailAlerts = async () => {
    await emailAlertsApi.clear();
    emailAlertService.clearEmailAlertLogs();
    setEmailAlerts([]);
    setLatestEmailAlert(null);
    showToast('Email alert log cleared.', 'info');
  };

  const fetchDashboardData = useCallback((monthKey) => {
    return analyticsApi.getDashboard(monthKey);
  }, []);

  const fetchInsightsData = useCallback((monthKey) => {
    return analyticsApi.getInsights(monthKey);
  }, []);

  const unreadNotificationCount = notifications.filter((n) => !n.isRead).length;

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        authLoading,
        dataLoading,
        backendError,
        settings,
        transactions,
        budgets,
        emailAlerts,
        notifications,
        unreadNotificationCount,
        emailServerStatus,
        refreshEmailServerHealth,
        latestEmailAlert,
        dismissEmailPopup: () => setLatestEmailAlert(null),
        toast,
        showToast,
        dismissToast: () => setToast(null),
        login,
        signup,
        logout,
        updateProfile,
        updateSettings,
        createTransaction,
        importTransactions,
        editTransaction,
        removeTransaction,
        saveBudgetConfig,
        clearAllAccountData,
        markNotificationRead,
        markAllNotificationsRead,
        clearNotifications,
        sendTestEmailAlert,
        retryEmailAlert,
        clearEmailAlerts,
        refreshWorkspace: () => loadWorkspaceData(user),
        fetchDashboardData,
        fetchInsightsData,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return ctx;
}
