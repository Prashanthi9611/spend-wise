import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Bell, CheckCheck, Menu, Moon, Plus, Sun, Trash2, UploadCloud } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const PAGE_TITLES = {
  '/': {
    title: 'Financial Overview',
    subtitle: 'Track expenses, income, and monthly budget health in real time',
  },
  '/add-transaction': {
    title: 'Add Transaction',
    subtitle: 'Record an expense or income entry with instant categorization',
  },
  '/import': {
    title: 'Smart SMS & CSV Import',
    subtitle: 'Extract transactions from UPI/bank SMS messages or CSV statements',
  },
  '/transactions': {
    title: 'Transaction History',
    subtitle: 'Search, filter, sort, and edit your categorized transactions',
  },
  '/insights': {
    title: 'Monthly Insights',
    subtitle: 'Discover spending patterns, daily averages, and savings trends',
  },
  '/budgets': {
    title: 'Budget Management',
    subtitle: 'Configure monthly and category spending limits with live alerts',
  },
  '/settings': {
    title: 'Settings & Profile',
    subtitle: 'Customize profile details, currency, appearance, and notifications',
  },
};

function getEmailBadgeMeta(emailStatus) {
  switch (emailStatus) {
    case 'sent':
      return { label: 'Email: Sent', cls: 'notif-pill--sent' };
    case 'failed':
      return { label: 'Email: Failed', cls: 'notif-pill--failed' };
    case 'skipped_unverified_domain':
      return { label: 'Email: Resend Sandbox Skipped', cls: 'notif-pill--warn' };
    case 'disabled':
      return { label: 'Email: Paused', cls: 'notif-pill--muted' };
    default:
      return { label: 'In-App Only', cls: 'notif-pill--muted' };
  }
}

export default function Navbar({ onMenuClick }) {
  const location = useLocation();
  const {
    settings,
    updateSettings,
    user,
    notifications,
    unreadNotificationCount,
    markNotificationRead,
    markAllNotificationsRead,
    clearNotifications,
  } = useAuth();
  const meta = PAGE_TITLES[location.pathname] || PAGE_TITLES['/'];

  const [bellOpen, setBellOpen] = useState(false);
  const bellRef = useRef(null);

  useEffect(() => {
    const handleOutside = (e) => {
      if (bellRef.current && !bellRef.current.contains(e.target)) {
        setBellOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const toggleTheme = () => {
    updateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' });
  };

  return (
    <header className="topbar">
      <div className="topbar__left">
        <button
          type="button"
          className="topbar__menu-btn icon-btn"
          onClick={onMenuClick}
          aria-label="Open navigation menu"
        >
          <Menu size={22} />
        </button>
        <div>
          <h1 className="topbar__title">{meta.title}</h1>
          <p className="topbar__subtitle">{meta.subtitle}</p>
        </div>
      </div>

      <div className="topbar__actions">
        <div className="notif-wrapper" ref={bellRef}>
          <button
            type="button"
            className="icon-btn icon-btn--bordered notif-bell-btn"
            onClick={() => setBellOpen((prev) => !prev)}
            title="Budget Notifications"
            aria-label="Open budget notifications"
          >
            <Bell size={18} />
            {unreadNotificationCount > 0 && (
              <span className="notif-badge">
                {unreadNotificationCount > 9 ? '9+' : unreadNotificationCount}
              </span>
            )}
          </button>

          {bellOpen && (
            <div className="notif-dropdown" role="dialog" aria-label="In-App Budget Notifications">
              <div className="notif-dropdown__header">
                <div>
                  <strong>Budget Notifications</strong>
                  <span className="text-muted">
                    {unreadNotificationCount} unread · 50%, 80%, 100% alerts
                  </span>
                </div>
                <div className="notif-dropdown__actions">
                  {unreadNotificationCount > 0 && (
                    <button
                      type="button"
                      className="btn btn--ghost btn--xs"
                      onClick={markAllNotificationsRead}
                      title="Mark all as read"
                    >
                      <CheckCheck size={13} />
                      <span>Read all</span>
                    </button>
                  )}
                  {notifications.length > 0 && (
                    <button
                      type="button"
                      className="btn btn--ghost btn--xs"
                      onClick={clearNotifications}
                      title="Clear notifications"
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
              </div>

              <div className="notif-dropdown__list">
                {notifications.length === 0 ? (
                  <div className="notif-empty">
                    No budget threshold notifications yet. Alerts appear here automatically at 50%, 80%, and 100% usage.
                  </div>
                ) : (
                  notifications.map((n) => {
                    const emailMeta = getEmailBadgeMeta(n.emailStatus);
                    return (
                      <div
                        key={n.id}
                        className={`notif-item ${n.isRead ? 'is-read' : 'is-unread'}`}
                        onClick={() => !n.isRead && markNotificationRead(n.id)}
                      >
                        <div className="notif-item__top">
                          <span
                            className={`notif-threshold notif-threshold--${
                              n.thresholdLevel >= 100
                                ? '100'
                                : n.thresholdLevel >= 80
                                ? '80'
                                : '50'
                            }`}
                          >
                            {n.thresholdLevel}% Alert
                          </span>
                          <span className={`notif-pill ${emailMeta.cls}`}>
                            {emailMeta.label}
                          </span>
                        </div>
                        <div className="notif-item__title">{n.title}</div>
                        <p className="notif-item__msg">{n.message}</p>
                        {n.emailError && (
                          <p className="notif-item__email-err">{n.emailError}</p>
                        )}
                        <div className="notif-item__meta">
                          <span>In-App: {n.isRead ? 'Read' : 'Unread'}</span>
                          <span>·</span>
                          <span>{new Date(n.createdAt).toLocaleString()}</span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="notif-dropdown__footer">
                <Link
                  to="/budgets"
                  className="link-inline"
                  onClick={() => setBellOpen(false)}
                >
                  Open Budgets &amp; Email Outbox →
                </Link>
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          className="icon-btn icon-btn--bordered"
          onClick={toggleTheme}
          title={settings.theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          aria-label="Toggle color theme"
        >
          {settings.theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
        </button>

        <Link to="/import" className="btn btn--secondary btn--sm hide-xs">
          <UploadCloud size={16} />
          <span>Import SMS / CSV</span>
        </Link>

        <Link to="/add-transaction" className="btn btn--primary btn--sm">
          <Plus size={16} />
          <span>Add Entry</span>
        </Link>

        <Link to="/settings" className="avatar avatar--sm hide-sm" title={user?.name}>
          {user?.avatarInitials || 'SW'}
        </Link>
      </div>
    </header>
  );
}
