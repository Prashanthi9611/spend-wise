import {
  Briefcase,
  Car,
  Film,
  GraduationCap,
  HeartPulse,
  Laptop,
  Layers,
  Receipt,
  RotateCcw,
  ShoppingBag,
  ShoppingCart,
  TrendingUp,
  Utensils,
  Wallet,
} from 'lucide-react';
import { getCategoryMeta } from '../utils/categoryUtils';

const ICON_MAP = {
  Utensils,
  ShoppingBag,
  Car,
  Receipt,
  Film,
  GraduationCap,
  HeartPulse,
  ShoppingCart,
  Layers,
  Briefcase,
  Laptop,
  Wallet,
  RotateCcw,
  TrendingUp,
};

export default function CategoryBadge({ category, size = 'md' }) {
  const meta = getCategoryMeta(category);
  const Icon = ICON_MAP[meta.icon] || Layers;

  return (
    <span
      className={`category-badge category-badge--${size}`}
      style={{
        backgroundColor: meta.bgLight,
        color: meta.textColor,
        borderColor: meta.borderColor,
      }}
    >
      <Icon size={size === 'sm' ? 12 : 14} strokeWidth={2.2} />
      <span>{meta.name}</span>
    </span>
  );
}

