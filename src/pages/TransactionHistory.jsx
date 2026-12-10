import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, Loader2, Plus, RotateCcw, Search, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { filterTransactions } from '../services/transactionService';
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  getCategoriesByType,
} from '../utils/categoryUtils';
import { formatCurrency } from '../utils/currency';
import TransactionTable from '../components/TransactionTable';
import EmptyState from '../components/EmptyState';

export default function TransactionHistory() {
  const {
    transactions,
    settings,
    dataLoading,
    editTransaction,
    removeTransaction,
    showToast,
  } = useAuth();
  const currency = settings.currency || 'INR';

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [type, setType] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortBy, setSortBy] = useState('date_desc');

  const [editingTx, setEditingTx] = useState(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const allCategories = useMemo(
    () => Array.from(new Set([...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES])),
    []
  );

  const filtered = useMemo(
    () =>
      filterTransactions(transactions, {
        search,
        category,
        type,
        dateFrom,
        dateTo,
        sortBy,
      }),
    [transactions, search, category, type, dateFrom, dateTo, sortBy]
  );

  const summary = useMemo(() => {
    const income = filtered
      .filter((tx) => tx.type === 'income')
      .reduce((sum, tx) => sum + tx.amount, 0);
    const expense = filtered
      .filter((tx) => tx.type === 'expense')
      .reduce((sum, tx) => sum + tx.amount, 0);
    return { income, expense };
  }, [filtered]);

  const handleResetFilters = () => {
    setSearch('');
    setCategory('all');
    setType('all');
    setDateFrom('');
    setDateTo('');
    setSortBy('date_desc');
  };

  const handleCategoryOverride = async (id, newCategory) => {
    try {
      await editTransaction(id, { category: newCategory });
      showToast(`Category updated to ${newCategory}`);
    } catch (err) {
      showToast(err.message || 'Failed to update category.', 'error');
    }
  };

  const handleDelete = async (tx) => {
    if (window.confirm(`Delete "${tx.title}"? This action cannot be undone.`)) {
      try {
        await removeTransaction(tx.id);
        showToast('Transaction deleted.', 'info');
      } catch (err) {
        showToast(err.message || 'Failed to delete transaction.', 'error');
      }
    }
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingTx || savingEdit) return;
    if (!editingTx.title.trim() || Number(editingTx.amount) <= 0) return;

    setSavingEdit(true);
    try {
      await editTransaction(editingTx.id, {
        title: editingTx.title.trim(),
        merchant: editingTx.merchant.trim() || editingTx.title.trim(),
        amount: Number(editingTx.amount),
        type: editingTx.type,
        category: editingTx.category,
        date: editingTx.date,
        note: editingTx.note,
      });
      showToast('Transaction updated in database!');
      setEditingTx(null);
    } catch (err) {
      showToast(err.message || 'Failed to update transaction.', 'error');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleExportCsv = () => {
    const header = 'Date,Title,Merchant,Category,Type,Amount,Note';
    const rows = filtered.map((tx) =>
      [
        tx.date,
        `"${(tx.title || '').replace(/"/g, '""')}"`,
        `"${(tx.merchant || '').replace(/"/g, '""')}"`,
        tx.category,
        tx.type === 'income' ? 'Credit' : 'Debit',
        tx.amount,
        `"${(tx.note || '').replace(/"/g, '""')}"`,
      ].join(',')
    );
    const csv = [header, ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'spendwise-transactions.csv';
    a.click();
    URL.revokeObjectURL(url);
    showToast('Exported filtered transactions to CSV.');
  };

  return (
    <div className="page-stack">
      <div className="card">
        <div className="filter-toolbar">
          <div className="search-input-wrap">
            <Search size={16} />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search merchant, title, or note..."
              aria-label="Search transactions"
            />
          </div>

          <select
            value={type}
            onChange={(e) => setType(e.target.value)}
            aria-label="Filter by transaction type"
          >
            <option value="all">All Types</option>
            <option value="expense">Expenses Only</option>
            <option value="income">Income Only</option>
          </select>

          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            aria-label="Filter by category"
          >
            <option value="all">All Categories</option>
            {allCategories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            aria-label="Sort transactions"
          >
            <option value="date_desc">Date: Newest First</option>
            <option value="date_asc">Date: Oldest First</option>
            <option value="amount_desc">Amount: High to Low</option>
            <option value="amount_asc">Amount: Low to High</option>
          </select>
        </div>

        <div className="filter-toolbar filter-toolbar--secondary">
          <div className="date-range-group">
            <label>
              <span>From</span>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
              />
            </label>
            <label>
              <span>To</span>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
              />
            </label>
          </div>

          <div className="filter-summary-actions">
            <div className="filter-stats">
              <span>
                Showing <strong>{filtered.length}</strong> entries
              </span>
              <span className="text-teal">
                +{formatCurrency(summary.income, currency)}
              </span>
              <span className="text-danger">
                -{formatCurrency(summary.expense, currency)}
              </span>
            </div>

            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={handleResetFilters}
            >
              <RotateCcw size={14} />
              <span>Reset</span>
            </button>

            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={handleExportCsv}
              disabled={filtered.length === 0}
            >
              <Download size={14} />
              <span>Export CSV</span>
            </button>

            <Link to="/add-transaction" className="btn btn--primary btn--sm">
              <Plus size={14} />
              <span>Add</span>
            </Link>
          </div>
        </div>
      </div>

      <div className="card">
        {dataLoading ? (
          <div className="loading-state">
            <Loader2 size={20} className="spin" />
            <span>Loading transactions from database...</span>
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            title="No matching transactions"
            description="Try clearing your search filters or add a new transaction."
            action={
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={handleResetFilters}
              >
                Clear Filters
              </button>
            }
          />
        ) : (
          <TransactionTable
            transactions={filtered}
            currency={currency}
            onEdit={(tx) => setEditingTx({ ...tx })}
            onDelete={handleDelete}
            onCategoryChange={handleCategoryOverride}
          />
        )}
      </div>

      {editingTx && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-card">
            <div className="modal-card__header">
              <h3>Edit Transaction</h3>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setEditingTx(null)}
                aria-label="Close modal"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="form-stack">
              <div className="form-grid-2">
                <div className="form-group">
                  <label htmlFor="edit-title">Transaction Name</label>
                  <input
                    id="edit-title"
                    type="text"
                    value={editingTx.title}
                    onChange={(e) =>
                      setEditingTx({ ...editingTx, title: e.target.value })
                    }
                    required
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="edit-merchant">Merchant</label>
                  <input
                    id="edit-merchant"
                    type="text"
                    value={editingTx.merchant}
                    onChange={(e) =>
                      setEditingTx({ ...editingTx, merchant: e.target.value })
                    }
                  />
                </div>
              </div>

              <div className="form-grid-2">
                <div className="form-group">
                  <label htmlFor="edit-amount">Amount</label>
                  <input
                    id="edit-amount"
                    type="number"
                    min="1"
                    step="0.01"
                    value={editingTx.amount}
                    onChange={(e) =>
                      setEditingTx({ ...editingTx, amount: e.target.value })
                    }
                    required
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="edit-type">Type</label>
                  <select
                    id="edit-type"
                    value={editingTx.type}
                    onChange={(e) => {
                      const nextType = e.target.value;
                      const avail = getCategoriesByType(nextType);
                      setEditingTx({
                        ...editingTx,
                        type: nextType,
                        category: avail.includes(editingTx.category)
                          ? editingTx.category
                          : avail[0],
                      });
                    }}
                  >
                    <option value="expense">Expense</option>
                    <option value="income">Income</option>
                  </select>
                </div>
              </div>

              <div className="form-grid-2">
                <div className="form-group">
                  <label htmlFor="edit-category">Category</label>
                  <select
                    id="edit-category"
                    value={editingTx.category}
                    onChange={(e) =>
                      setEditingTx({ ...editingTx, category: e.target.value })
                    }
                  >
                    {getCategoriesByType(editingTx.type).map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label htmlFor="edit-date">Date</label>
                  <input
                    id="edit-date"
                    type="date"
                    value={editingTx.date}
                    onChange={(e) =>
                      setEditingTx({ ...editingTx, date: e.target.value })
                    }
                    required
                  />
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="edit-note">Note</label>
                <textarea
                  id="edit-note"
                  rows={2}
                  value={editingTx.note || ''}
                  onChange={(e) =>
                    setEditingTx({ ...editingTx, note: e.target.value })
                  }
                />
              </div>

              <div className="form-actions">
                <button
                  type="button"
                  className="btn btn--secondary"
                  onClick={() => setEditingTx(null)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn--primary" disabled={savingEdit}>
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

