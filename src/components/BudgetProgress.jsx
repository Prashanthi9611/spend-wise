import { formatCurrency } from '../utils/currency';
import CategoryBadge from './CategoryBadge';

export default function BudgetProgress({
  label,
  category,
  spent,
  limit,
  currency = 'INR',
  showRemaining = true,
}) {
  const safeLimit = Number(limit) || 0;
  const safeSpent = Number(spent) || 0;
  const pct = safeLimit > 0 ? Math.round((safeSpent / safeLimit) * 100) : 0;
  const clampedPct = Math.min(100, Math.max(0, pct));
  const remaining = safeLimit - safeSpent;

  let status = 'healthy';
  if (safeLimit > 0 && pct > 100) status = 'exceeded';
  else if (safeLimit > 0 && pct >= 80) status = 'warning';

  return (
    <div className="budget-progress">
      <div className="budget-progress__header">
        <div className="budget-progress__title-wrap">
          {category ? <CategoryBadge category={category} size="sm" /> : null}
          {label && <span className="budget-progress__label">{label}</span>}
        </div>
        <div className="budget-progress__numbers">
          <strong>{formatCurrency(safeSpent, currency)}</strong>
          <span className="text-muted"> / {formatCurrency(safeLimit, currency)}</span>
          <span className={`budget-pct-pill budget-pct-pill--${status}`}>{pct}%</span>
        </div>
      </div>

      <div className="budget-bar">
        <div
          className={`budget-bar__fill budget-bar__fill--${status}`}
          style={{ width: `${clampedPct}%` }}
        />
      </div>

      {showRemaining && (
        <div className="budget-progress__meta">
          {safeLimit === 0 ? (
            <span className="text-muted">No budget limit set</span>
          ) : remaining >= 0 ? (
            <span className="text-muted">
              {formatCurrency(remaining, currency)} remaining
            </span>
          ) : (
            <span className="text-danger">
              Overspent by {formatCurrency(Math.abs(remaining), currency)}
            </span>
          )}
          {status === 'warning' && (
            <span className="text-warning">Approaching limit (80%+)</span>
          )}
          {status === 'exceeded' && (
            <span className="text-danger">Limit exceeded</span>
          )}
        </div>
      )}
    </div>
  );
}

