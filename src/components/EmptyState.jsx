import { Inbox } from 'lucide-react';

export default function EmptyState({
  icon: Icon = Inbox,
  title = 'Nothing here yet',
  description = 'Get started by adding your first item.',
  action,
}) {
  return (
    <div className="empty-state">
      <div className="empty-state__icon">
        <Icon size={28} strokeWidth={1.8} />
      </div>
      <h4 className="empty-state__title">{title}</h4>
      <p className="empty-state__desc">{description}</p>
      {action && <div className="empty-state__action">{action}</div>}
    </div>
  );
}

