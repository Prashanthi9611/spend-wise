import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CheckCircle2, Loader2, PlusCircle, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { categorizeTransaction } from '../services/categorizationService';
import { getCategoriesByType } from '../utils/categoryUtils';
import { getCurrencySymbol } from '../utils/currency';
import { getTodayISO } from '../utils/dateUtils';
import AlertCard from '../components/AlertCard';
import CategoryBadge from '../components/CategoryBadge';

export default function AddTransaction() {
  const { createTransaction, settings, showToast } = useAuth();
  const navigate = useNavigate();
  const currency = settings.currency || 'INR';

  const [type, setType] = useState('expense');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('Food');
  const [manualCategory, setManualCategory] = useState(false);
  const [autoSuggested, setAutoSuggested] = useState(null);
  const [date, setDate] = useState(getTodayISO());
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [savedTx, setSavedTx] = useState(null);

  const categories = getCategoriesByType(type);

  const handleTypeChange = (nextType) => {
    setType(nextType);
    setManualCategory(false);
    const result = categorizeTransaction(title, nextType);
    const available = getCategoriesByType(nextType);
    const nextCat = available.includes(result.category) ? result.category : available[0];
    setCategory(nextCat);
    setAutoSuggested(result.matchedKeyword ? nextCat : null);
  };

  const handleTitleChange = (val) => {
    setTitle(val);
    if (!manualCategory) {
      const result = categorizeTransaction(val, type);
      if (result.matchedKeyword) {
        setCategory(result.category);
        setAutoSuggested(result.category);
      } else {
        setAutoSuggested(null);
      }
    }
  };

  const handleCategoryChange = (val) => {
    setCategory(val);
    setManualCategory(true);
    setAutoSuggested(null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const numericAmount = Number(amount);

    if (!title.trim()) {
      setError('Please enter a transaction or merchant name.');
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError('Please enter a valid amount greater than 0.');
      return;
    }
    if (!date) {
      setError('Please select a transaction date.');
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      const created = await createTransaction({
        title: title.trim(),
        merchant: title.trim(),
        amount: numericAmount,
        type,
        category,
        date,
        note: note.trim(),
        source: 'manual',
      });

      setSavedTx(created);
      showToast(`${type === 'income' ? 'Income' : 'Expense'} saved to database!`);
      setTitle('');
      setAmount('');
      setNote('');
      setManualCategory(false);
      setAutoSuggested(null);
    } catch (err) {
      setError(err.message || 'Failed to save transaction.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="page-narrow">
      <div className="card">
        <div className="card__header">
          <div>
            <h2 className="card__title">Record New Transaction</h2>
            <p className="card__subtitle">
              Type a merchant name (like Swiggy, Uber, or Amazon) to auto-suggest a category.
            </p>
          </div>
          <Link to="/import" className="btn btn--secondary btn--sm">
            Try SMS / CSV Import
          </Link>
        </div>

        <div className="segmented-control" role="tablist" aria-label="Transaction type">
          <button
            type="button"
            role="tab"
            aria-selected={type === 'expense'}
            className={`segmented-control__btn ${type === 'expense' ? 'is-active' : ''}`}
            onClick={() => handleTypeChange('expense')}
          >
            Expense (Debit)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={type === 'income'}
            className={`segmented-control__btn ${type === 'income' ? 'is-active is-income' : ''}`}
            onClick={() => handleTypeChange('income')}
          >
            Income (Credit)
          </button>
        </div>

        {error && <AlertCard severity="danger" message={error} />}

        {savedTx && (
          <AlertCard
            severity="success"
            title="Transaction Saved!"
            message={`"${savedTx.title}" (${getCurrencySymbol(currency)}${savedTx.amount}) has been added to ${savedTx.category}.`}
            action={
              <button
                type="button"
                className="btn btn--ghost btn--xs"
                onClick={() => navigate('/')}
              >
                View Dashboard
              </button>
            }
          />
        )}

        <form onSubmit={handleSubmit} className="form-stack">
          <div className="form-grid-2">
            <div className="form-group">
              <label htmlFor="tx-title">
                {type === 'income' ? 'Income Source / Title' : 'Merchant / Expense Name'} *
              </label>
              <input
                id="tx-title"
                type="text"
                value={title}
                onChange={(e) => handleTitleChange(e.target.value)}
                placeholder={
                  type === 'income'
                    ? 'e.g., Monthly Salary, Freelance Project'
                    : 'e.g., Swiggy, Uber, BESCOM, BigBasket'
                }
                required
              />
              {autoSuggested && (
                <div className="field-hint">
                  <Sparkles size={13} />
                  <span>Auto-categorized as</span>
                  <CategoryBadge category={autoSuggested} size="sm" />
                </div>
              )}
            </div>

            <div className="form-group">
              <label htmlFor="tx-amount">
                Amount ({getCurrencySymbol(currency)}) *
              </label>
              <input
                id="tx-amount"
                type="number"
                min="1"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="e.g., 250"
                required
              />
            </div>
          </div>

          <div className="form-grid-2">
            <div className="form-group">
              <label htmlFor="tx-category">Category *</label>
              <select
                id="tx-category"
                value={category}
                onChange={(e) => handleCategoryChange(e.target.value)}
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label htmlFor="tx-date">Date *</label>
              <input
                id="tx-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="tx-note">Note (Optional)</label>
            <textarea
              id="tx-note"
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Add any extra context, e.g., Dinner with friends or October electricity bill"
            />
          </div>

          <div className="form-actions">
            <button
              type="button"
              className="btn btn--secondary"
              onClick={() => navigate('/transactions')}
            >
              Cancel
            </button>
            <button type="submit" className="btn btn--primary" disabled={submitting}>
              {submitting ? <Loader2 size={17} className="spin" /> : <PlusCircle size={17} />}
              <span>
                {submitting
                  ? 'Saving...'
                  : `Save ${type === 'income' ? 'Income' : 'Expense'}`}
              </span>
            </button>
          </div>
        </form>
      </div>

      <div className="card card--subtle">
        <div className="tip-row">
          <CheckCircle2 size={18} className="text-teal" />
          <p>
            <strong>Smart Tip:</strong> Dashboard totals, category charts, and budget
            alerts recalculate automatically as soon as you save a transaction.
          </p>
        </div>
      </div>
    </div>
  );
}

