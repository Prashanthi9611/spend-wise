import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { formatCurrency } from '../utils/currency';
import EmptyState from './EmptyState';
import { PieChart as PieIcon } from 'lucide-react';

export default function SpendingChart({ data = [], currency = 'INR' }) {
  if (!data || data.length === 0) {
    return (
      <EmptyState
        icon={PieIcon}
        title="No spending data yet"
        description="Add an expense or import a statement to view your category breakdown."
      />
    );
  }

  const total = data.reduce((sum, item) => sum + item.amount, 0);

  return (
    <div className="spending-chart-layout">
      <div className="spending-chart-canvas">
        <ResponsiveContainer width="100%" height={240}>
          <PieChart>
            <Pie
              data={data}
              dataKey="amount"
              nameKey="category"
              cx="50%"
              cy="50%"
              innerRadius={58}
              outerRadius={92}
              paddingAngle={3}
              stroke="none"
            >
              {data.map((entry) => (
                <Cell key={entry.category} fill={entry.color} />
              ))}
            </Pie>
            <Tooltip
              formatter={(value, name) => [formatCurrency(value, currency), name]}
              contentStyle={{
                borderRadius: '10px',
                border: '1px solid var(--border)',
                background: 'var(--surface)',
                color: 'var(--text-primary)',
                boxShadow: 'var(--shadow-md)',
              }}
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="donut-center">
          <span className="donut-center__label">Total</span>
          <strong className="donut-center__value">{formatCurrency(total, currency)}</strong>
        </div>
      </div>

      <div className="chart-legend-list">
        {data.slice(0, 6).map((item) => (
          <div key={item.category} className="chart-legend-item">
            <div className="chart-legend-item__left">
              <span
                className="legend-dot"
                style={{ backgroundColor: item.color }}
              />
              <span className="legend-name">{item.category}</span>
            </div>
            <div className="chart-legend-item__right">
              <strong>{formatCurrency(item.amount, currency)}</strong>
              <span className="text-muted">{item.percentage}%</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

