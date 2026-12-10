import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, Loader2, Lock, Mail, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import AlertCard from '../components/AlertCard';

export default function Login() {
  const { login, emailServerStatus } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from?.pathname || '/';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email.trim() || !email.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!password || password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      await login({ email, password });
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(err.message || 'Unable to sign in. Please check your credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-shell">
        <div className="auth-brand-panel">
          <div className="brand">
            <img src="/logo.svg" alt="SpendWise logo" className="brand__logo" />
            <div>
              <span className="brand__name">SpendWise</span>
              <span className="brand__tag">Smart Expense Tracker</span>
            </div>
          </div>

          <div className="auth-hero">
            <span className="pill-badge">
              <Sparkles size={14} /> Built for young earners
            </span>
            <h2>Know where every rupee goes, automatically.</h2>
            <p>
              Paste UPI SMS alerts or upload CSV bank statements to auto-categorize
              expenses, spot overspending early, and hit your monthly savings goals.
            </p>
            <ul className="auth-highlights">
              <li>Secure Supabase authentication &amp; personal expense isolation</li>
              <li>Smart rule-based categorization across 9 categories</li>
              <li>Real-time 80% &amp; overspending budget email alerts</li>
            </ul>
          </div>
        </div>

        <div className="auth-form-panel">
          <div className="auth-card">
            <h1>Welcome back</h1>
            <p className="text-muted">Sign in to your SpendWise account</p>

            {emailServerStatus.supabase && !emailServerStatus.supabase.schemaReady && (
              <AlertCard
                severity="warning"
                title="Database Setup Required"
                message={emailServerStatus.supabase.message}
              />
            )}

            {error && <AlertCard severity="danger" message={error} />}

            <form onSubmit={handleSubmit} className="form-stack">
              <div className="form-group">
                <label htmlFor="login-email">Email Address</label>
                <div className="input-icon-wrap">
                  <Mail size={16} />
                  <input
                    id="login-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    required
                  />
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="login-password">Password</label>
                <div className="input-icon-wrap">
                  <Lock size={16} />
                  <input
                    id="login-password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password (min 6 chars)"
                    required
                  />
                </div>
              </div>

              <button
                type="submit"
                className="btn btn--primary btn--full"
                disabled={submitting}
              >
                {submitting ? (
                  <>
                    <Loader2 size={16} className="spin" />
                    <span>Signing In...</span>
                  </>
                ) : (
                  <>
                    <span>Sign In</span>
                    <ArrowRight size={16} />
                  </>
                )}
              </button>
            </form>

            <p className="auth-switch">
              New to SpendWise? <Link to="/signup">Create an account</Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
