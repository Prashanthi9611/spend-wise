import { ArrowDownLeft, ArrowUpRight, Pencil, Trash2 } from 'lucide-react';
import CategoryBadge from './CategoryBadge';
import { formatCurrency } from '../utils/currency';
import { formatDate } from '../utils/dateUtils';

export default function TransactionCard({
  transaction,
  currency = 'INR',
  onEdit,
  onDelete,
  compact = false,
}) {
  const isIncome = transaction.type === 'income';

  return (
    <div className={`tx-card ${compact ? 'tx-card--compact' : ''}`}>
      <div className="tx-card__left">
        <div className={`tx-card__dir ${isIncome ? 'tx-card__dir--in' : 'tx-card__dir--out'}`}>
          {isIncome ? <ArrowDownLeft size={16} /> : <ArrowUpRight size={16} />}
        </div>
        <div className="tx-card__info">
          <div className="tx-card__title-row">
            <span className="tx-card__title">{transaction.title}</span>
            <CategoryBadge category={transaction.category} size="sm" />
          </div>
          <div className="tx-card__meta">
            <span>{transaction.merchant}</span>
            <span>·</span>
            <span>{formatDate(transaction.date)}</span>
            {transaction.note && !compact && (
              <>
                <span>·</span>
                <span className="tx-card__note">{transaction.note}</span>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="tx-card__right">
        <span className={`tx-amount ${isIncome ? 'tx-amount--in' : 'tx-amount--out'}`}>
          {isIncome ? '+' : '-'}
          {formatCurrency(transaction.amount, currency)}
        </span>
        {(onEdit || onDelete) && (
          <div className="tx-card__actions">
            {onEdit && (
              <button
                type="button"
                className="icon-btn"
                onClick={() => onEdit(transaction)}
                aria-label="Edit transaction"
                title="Edit"
              >
                <Pencil size={15} />
              </button>
            )}
            {onDelete && (
              <button
                type="button"
                className="icon-btn icon-btn--danger"
                onClick={() => onDelete(transaction)}
                aria-label="Delete transaction"
                title="Delete"
              >
                <Trash2 size={15} />
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

