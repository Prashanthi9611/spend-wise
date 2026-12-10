const MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const MONTH_MAP = MONTHS_SHORT.reduce((acc, m, idx) => {
  acc[m.toLowerCase()] = idx + 1;
  return acc;
}, {});

function pad2(n) {
  return String(n).padStart(2, '0');
}

export function getTodayISO() {
  const now = new Date();
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

export function getRelativeISO(monthsAgo = 0, day = 1) {
  const now = new Date();
  const target = new Date(now.getFullYear(), now.getMonth() - monthsAgo, 1);
  const maxDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  const safeDay = Math.min(Math.max(1, day), maxDay);
  return `${target.getFullYear()}-${pad2(target.getMonth() + 1)}-${pad2(safeDay)}`;
}

export function getDaysAgoISO(daysAgo = 0) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function normalizeDateToISO(rawDate) {
  if (!rawDate) return getTodayISO();
  const str = String(rawDate).trim();

  // YYYY-MM-DD or YYYY/MM/DD
  let match = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (match) {
    const [, y, m, d] = match;
    return `${y}-${pad2(m)}-${pad2(d)}`;
  }

  // DD-MMM-YYYY or DD MMM YYYY or DD-MMM-YY (e.g., 08-Dec-2026)
  match = str.match(/^(\d{1,2})[-\s/]([A-Za-z]{3,9})[-\s/](\d{2,4})$/);
  if (match) {
    const day = Number(match[1]);
    const monthKey = match[2].slice(0, 3).toLowerCase();
    const month = MONTH_MAP[monthKey];
    let year = Number(match[3]);
    if (year < 100) year += 2000;
    if (month && day >= 1 && day <= 31) {
      return `${year}-${pad2(month)}-${pad2(day)}`;
    }
  }

  // DD/MM/YYYY or DD-MM-YYYY or DD/MM/YY
  match = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})$/);
  if (match) {
    const first = Number(match[1]);
    const second = Number(match[2]);
    let year = Number(match[3]);
    if (year < 100) year += 2000;
    // Assume DD/MM/YYYY for Indian banking SMS/CSV unless second > 12
    const day = second > 12 ? second : first;
    const month = second > 12 ? first : second;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${pad2(month)}-${pad2(day)}`;
    }
  }

  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime())) {
    return `${parsed.getFullYear()}-${pad2(parsed.getMonth() + 1)}-${pad2(parsed.getDate())}`;
  }

  return getTodayISO();
}

export function formatDate(dateStr) {
  const iso = normalizeDateToISO(dateStr);
  const [year, month, day] = iso.split('-').map(Number);
  if (!year || !month || !day) return dateStr || '';
  return `${pad2(day)} ${MONTHS_SHORT[month - 1]} ${year}`;
}

export function formatShortDate(dateStr) {
  const iso = normalizeDateToISO(dateStr);
  const [, month, day] = iso.split('-').map(Number);
  if (!month || !day) return dateStr || '';
  return `${pad2(day)} ${MONTHS_SHORT[month - 1]}`;
}

export function getMonthKey(dateStr) {
  const iso = normalizeDateToISO(dateStr);
  return iso.slice(0, 7);
}

export function getCurrentMonthKey() {
  return getTodayISO().slice(0, 7);
}

export function getPreviousMonthKey(monthKey) {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, m - 2, 1);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
}

export function getMonthLabel(monthKey) {
  if (!monthKey || !monthKey.includes('-')) return monthKey || '';
  const [y, m] = monthKey.split('-').map(Number);
  return `${MONTHS_SHORT[m - 1]} ${y}`;
}

export function getRecentMonthKeys(count = 6, fromMonthKey = getCurrentMonthKey()) {
  const [y, m] = fromMonthKey.split('-').map(Number);
  const keys = [];
  for (let i = count - 1; i >= 0; i -= 1) {
    const d = new Date(y, m - 1 - i, 1);
    keys.push(`${d.getFullYear()}-${pad2(d.getMonth() + 1)}`);
  }
  return keys;
}

