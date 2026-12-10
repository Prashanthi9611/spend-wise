import { AlertTriangle, CheckCircle2, Info, ShieldAlert } from 'lucide-react';

const ICON_BY_SEVERITY = {
  danger: ShieldAlert,
  warning: AlertTriangle,
  success: CheckCircle2,
  info: Info,
};

export default function AlertCard({ title, message, severity = 'info', action }) {
  const Icon = ICON_BY_SEVERITY[severity] || Info;

  return (
    <div className={`alert-card alert-card--${severity}`}>
      <div className="alert-card__icon">
        <Icon size={18} strokeWidth={2.2} />
      </div>
      <div className="alert-card__body">
        {title && <h4 className="alert-card__title">{title}</h4>}
        {message && <p className="alert-card__message">{message}</p>}
      </div>
      {action && <div className="alert-card__action">{action}</div>}
    </div>
  );
}

