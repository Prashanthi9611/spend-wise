export default function DashboardCard({
  title,
  value,
  subtitle,
  icon: Icon,
  trend,
  trendType = 'neutral',
  accent = 'indigo',
}) {
  return (
    <div className={`stat-card stat-card--${accent}`}>
      <div className="stat-card__top">
        <div>
          <p className="stat-card__label">{title}</p>
          <h3 className="stat-card__value">{value}</h3>
        </div>
        {Icon && (
          <div className={`stat-card__icon stat-card__icon--${accent}`}>
            <Icon size={20} strokeWidth={2.1} />
          </div>
        )}
      </div>

      {(subtitle || trend) && (
        <div className="stat-card__footer">
          {trend && (
            <span className={`stat-trend stat-trend--${trendType}`}>{trend}</span>
          )}
          {subtitle && <span className="stat-card__subtitle">{subtitle}</span>}
        </div>
      )}
    </div>
  );
}

