import { NavLink } from 'react-router-dom';
import {
  BarChart3,
  FileUp,
  History,
  LayoutDashboard,
  LogOut,
  PiggyBank,
  PlusCircle,
  Settings,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/add-transaction', label: 'Add Transaction', icon: PlusCircle },
  { to: '/import', label: 'Smart Import', icon: FileUp },
  { to: '/transactions', label: 'Transactions', icon: History },
  { to: '/insights', label: 'Monthly Insights', icon: BarChart3 },
  { to: '/budgets', label: 'Budgets', icon: PiggyBank },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export default function Sidebar({ isOpen, onClose }) {
  const { user, logout } = useAuth();

  return (
    <>
      {isOpen && <div className="sidebar-backdrop" onClick={onClose} aria-hidden="true" />}
      <aside className={`sidebar ${isOpen ? 'sidebar--open' : ''}`}>
        <div className="sidebar__header">
          <div className="brand">
            <img src="/logo.svg" alt="SpendWise logo" className="brand__logo" />
            <div>
              <span className="brand__name">SpendWise</span>
              <span className="brand__tag">Smart Expense Tracker</span>
            </div>
          </div>
          <button
            type="button"
            className="sidebar__close icon-btn"
            onClick={onClose}
            aria-label="Close navigation menu"
          >
            <X size={20} />
          </button>
        </div>

        <nav className="sidebar__nav" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                onClick={onClose}
                className={({ isActive }) =>
                  `sidebar__link ${isActive ? 'sidebar__link--active' : ''}`
                }
              >
                <Icon size={18} strokeWidth={2.1} />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="sidebar__footer">
          <div className="sidebar__user">
            <div className="avatar">{user?.avatarInitials || 'SW'}</div>
            <div className="sidebar__user-info">
              <div className="sidebar__user-name">{user?.name || 'SpendWise User'}</div>
              <div className="sidebar__user-email">{user?.email || ''}</div>
            </div>
          </div>
          <button
            type="button"
            className="sidebar__logout"
            onClick={() => {
              onClose();
              logout();
            }}
          >
            <LogOut size={16} />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>
    </>
  );
}

