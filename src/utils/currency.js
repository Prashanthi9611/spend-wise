export const SUPPORTED_CURRENCIES = [
  { code: 'INR', symbol: '₹', name: 'Indian Rupee (INR)', locale: 'en-IN' },
  { code: 'USD', symbol: '$', name: 'US Dollar (USD)', locale: 'en-US' },
  { code: 'EUR', symbol: '€', name: 'Euro (EUR)', locale: 'de-DE' },
  { code: 'GBP', symbol: '£', name: 'British Pound (GBP)', locale: 'en-GB' },
];

export function getCurrencyMeta(currencyCode = 'INR') {
  return (
    SUPPORTED_CURRENCIES.find((c) => c.code === currencyCode) ||
    SUPPORTED_CURRENCIES[0]
  );
}

export function getCurrencySymbol(currencyCode = 'INR') {
  return getCurrencyMeta(currencyCode).symbol;
}

export function formatCurrency(amount, currencyCode = 'INR', options = {}) {
  const numeric = Number(amount);
  const safeAmount = Number.isFinite(numeric) ? numeric : 0;
  const meta = getCurrencyMeta(currencyCode);

  const maximumFractionDigits =
    options.decimals !== undefined
      ? options.decimals
      : Math.abs(safeAmount % 1) > 0.001
      ? 2
      : 0;

  try {
    return new Intl.NumberFormat(meta.locale, {
      style: 'currency',
      currency: meta.code,
      minimumFractionDigits: options.decimals !== undefined ? options.decimals : 0,
      maximumFractionDigits,
    }).format(safeAmount);
  } catch {
    return `${meta.symbol}${safeAmount.toFixed(maximumFractionDigits)}`;
  }
}

export function formatCompactCurrency(amount, currencyCode = 'INR') {
  const numeric = Number(amount) || 0;
  const symbol = getCurrencySymbol(currencyCode);
  if (Math.abs(numeric) >= 100000) {
    return `${symbol}${(numeric / 100000).toFixed(1)}L`;
  }
  if (Math.abs(numeric) >= 1000) {
    return `${symbol}${(numeric / 1000).toFixed(1)}k`;
  }
  return formatCurrency(numeric, currencyCode);
}

