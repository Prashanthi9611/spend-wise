import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Briefcase, Loader2, Lock, Mail, Sparkles, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import AlertCard from '../components/AlertCard';

export default function Signup() {
  const { signup } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [confirmationMsg, setConfirmationMsg] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (!email.trim() || !email.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setError('');
    setConfirmationMsg('');
    setSubmitting(true);
    try {
      const result = await signup({ name, email, role, password });
      if (result.requiresEmailConfirmation) {
        setConfirmationMsg(result.message);
      } else {
        navigate('/', { replace: true });
      }
    } catch (err) {
      setError(err.message || 'Unable to create account. Please try again.');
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
              <Sparkles size={14} /> Secure Supabase Storage
            </span>
            <h2>Build smarter money habits in minutes.</h2>
            <p>
              No bank passwords or OTPs required. Track expenses manually, via SMS
              snippets, or CSV statements—stored securely in your personal account.
            </p>
          </div>
        </div>

        <div className="auth-form-panel">
          <div className="auth-card">
            <h1>Create your account</h1>
            <p className="text-muted">Start tracking your monthly budget with SpendWise</p>

            {error && <AlertCard severity="danger" message={error} />}
            {confirmationMsg && (
              <AlertCard
                severity="success"
                title="Confirm Your Email"
                message={confirmationMsg}
                action={
                  <Link to="/login" className="btn btn--primary btn--xs">
                    Go to Sign In
                  </Link>
                }
              />
            )}

            <form onSubmit={handleSubmit} className="form-stack">
              <div className="form-group">
                <label htmlFor="signup-name">Full Name</label>
                <div className="input-icon-wrap">
                  <User size={16} />
                  <input
                    id="signup-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g., Priya Nair"
                    required
                  />
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="signup-email">Email Address</label>
                <div className="input-icon-wrap">
                  <Mail size={16} />
                  <input
                    id="signup-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="priya@example.com"
                    required
                  />
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="signup-role">Role / City (Optional)</label>
                <div className="input-icon-wrap">
                  <Briefcase size={16} />
                  <input
                    id="signup-role"
                    type="text"
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    placeholder="e.g., Software Engineer · Pune"
                  />
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="signup-password">Password</label>
                <div className="input-icon-wrap">
                  <Lock size={16} />
                  <input
                    id="signup-password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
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
                    <span>Creating Account...</span>
                  </>
                ) : (
                  <>
                    <span>Create Account</span>
                    <ArrowRight size={16} />
                  </>
                )}
              </button>
            </form>

            <p className="auth-switch">
              Already have an account? <Link to="/login">Sign in</Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
