import { ArrowDownLeft, ArrowUpRight, Pencil, Trash2 } from 'lucide-react';
import CategoryBadge from './CategoryBadge';
import { getCategoriesByType } from '../utils/categoryUtils';
import { formatCurrency } from '../utils/currency';
import { formatDate } from '../utils/dateUtils';

export default function TransactionTable({
  transactions = [],
  currency = 'INR',
  onEdit,
  onDelete,
  onCategoryChange,
}) {
  return (
    <div className="table-wrap">
      <table className="tx-table">
        <thead>
          <tr>
            <th>Transaction</th>
            <th>Category</th>
            <th>Date</th>
            <th>Source</th>
            <th className="text-right">Amount</th>
            {(onEdit || onDelete) && <th className="text-right">Actions</th>}
          </tr>
        </thead>
        <tbody>
          {transactions.map((tx) => {
            const isIncome = tx.type === 'income';
            const sourceLabel =
              tx.source === 'upi_sms'
                ? 'UPI SMS'
                : tx.source === 'bank_sms'
                ? 'Bank SMS'
                : tx.source === 'csv'
                ? 'CSV Import'
                : 'Manual';

            return (
              <tr key={tx.id}>
                <td>
                  <div className="tx-table__main">
                    <span
                      className={`tx-table__icon ${
                        isIncome ? 'tx-card__dir--in' : 'tx-card__dir--out'
                      }`}
                    >
                      {isIncome ? <ArrowDownLeft size={15} /> : <ArrowUpRight size={15} />}
                    </span>
                    <div>
                      <div className="tx-table__title">{tx.title}</div>
                      <div className="tx-table__sub">
                        {tx.merchant}
                        {tx.note ? ` · ${tx.note}` : ''}
                      </div>
                    </div>
                  </div>
                </td>
                <td>
                  {onCategoryChange ? (
                    <select
                      className="inline-cat-select"
                      value={tx.category}
                      onChange={(e) => onCategoryChange(tx.id, e.target.value)}
                      aria-label={`Change category for ${tx.title}`}
                    >
                      {getCategoriesByType(tx.type).map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <CategoryBadge category={tx.category} size="sm" />
                  )}
                </td>
                <td className="text-muted nowrap">{formatDate(tx.date)}</td>
                <td>
                  <span className="source-pill">{sourceLabel}</span>
                </td>
                <td className="text-right nowrap">
                  <span className={`tx-amount ${isIncome ? 'tx-amount--in' : 'tx-amount--out'}`}>
                    {isIncome ? '+' : '-'}
                    {formatCurrency(tx.amount, currency)}
                  </span>
                </td>
                {(onEdit || onDelete) && (
                  <td className="text-right nowrap">
                    <div className="table-actions">
                      {onEdit && (
                        <button
                          type="button"
                          className="icon-btn"
                          onClick={() => onEdit(tx)}
                          title="Edit transaction"
                          aria-label={`Edit ${tx.title}`}
                        >
                          <Pencil size={15} />
                        </button>
                      )}
                      {onDelete && (
                        <button
                          type="button"
                          className="icon-btn icon-btn--danger"
                          onClick={() => onDelete(tx)}
                          title="Delete transaction"
                          aria-label={`Delete ${tx.title}`}
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </div>
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

