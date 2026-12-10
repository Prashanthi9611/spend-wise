import { useState } from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes, useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Info, Mail, X } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import Sidebar from './components/Sidebar';
import Navbar from './components/Navbar';
import AiChatbot from './components/AiChatbot';
import Login from './pages/Login';
import Signup from './pages/Signup';
import Dashboard from './pages/Dashboard';
import AddTransaction from './pages/AddTransaction';
import ImportTransactions from './pages/ImportTransactions';
import TransactionHistory from './pages/TransactionHistory';
import Insights from './pages/Insights';
import Budgets from './pages/Budgets';
import Settings from './pages/Settings';

function AppLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { toast, dismissToast, latestEmailAlert, dismissEmailPopup } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="app-shell">
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="app-main">
        <Navbar onMenuClick={() => setSidebarOpen(true)} />
        <main className="app-content">
          <Outlet />
        </main>
      </div>

      <AiChatbot />

      {latestEmailAlert && (
        <div
          className={`email-popup-banner ${
            latestEmailAlert.deliveryStatus === 'sent'
              ? 'email-popup-banner--sent'
              : 'email-popup-banner--failed'
          }`}
          role="alert"
        >
          <div className="email-popup-banner__header">
            <div className="email-popup-banner__title">
              {latestEmailAlert.deliveryStatus === 'sent' ? (
                <Mail size={16} />
              ) : (
                <AlertCircle size={16} />
              )}
              <span>
                {latestEmailAlert.deliveryStatus === 'sent'
                  ? `Email sent successfully to ${latestEmailAlert.to}`
                  : `In-App Alert Saved · Email Not Sent (${latestEmailAlert.to})`}
              </span>
            </div>
            <button
              type="button"
              className="icon-btn"
              onClick={dismissEmailPopup}
              aria-label="Dismiss email alert notification"
            >
              <X size={15} />
            </button>
          </div>
          <div className="email-popup-banner__subject">{latestEmailAlert.subject}</div>
          <p className="email-popup-banner__preview">
            {latestEmailAlert.deliveryStatus === 'sent'
              ? `${latestEmailAlert.alertTitle} · Delivered automatically via ${
                  latestEmailAlert.provider || 'email service'
                }.`
              : latestEmailAlert.errorMessage || 'Automatic email delivery failed.'}
          </p>
          <div className="email-popup-banner__actions">
            <button
              type="button"
              className="btn btn--secondary btn--xs"
              onClick={() => {
                dismissEmailPopup();
                navigate('/budgets');
              }}
            >
              View Outbox
            </button>
          </div>
        </div>
      )}

      {toast && (
        <div className={`toast toast--${toast.type || 'success'}`} role="status">
          {toast.type === 'error' ? (
            <AlertCircle size={16} />
          ) : toast.type === 'info' ? (
            <Info size={16} />
          ) : (
            <CheckCircle2 size={16} />
          )}
          <span>{toast.message}</span>
          <button
            type="button"
            className="toast__close"
            onClick={dismissToast}
            aria-label="Dismiss notification"
          >
            <X size={14} />
          </button>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<Signup />} />

          <Route
            element={
              <ProtectedRoute>
                <AppLayout />
              </ProtectedRoute>
            }
          >
            <Route path="/" element={<Dashboard />} />
            <Route path="/add-transaction" element={<AddTransaction />} />
            <Route path="/import" element={<ImportTransactions />} />
            <Route path="/transactions" element={<TransactionHistory />} />
            <Route path="/insights" element={<Insights />} />
            <Route path="/budgets" element={<Budgets />} />
            <Route path="/settings" element={<Settings />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

