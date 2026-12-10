import { categorizeTransaction } from './categorizationService';
import { normalizeDateToISO } from '../utils/dateUtils';

function splitCsvLine(line) {
  const values = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      values.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  values.push(current.trim());
  return values;
}

function findColumnIndex(headers, aliases) {
  const normalized = headers.map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
  for (const alias of aliases) {
    const idx = normalized.findIndex((h) => h === alias || h.includes(alias));
    if (idx !== -1) return idx;
  }
  return -1;
}

function parseAmountValue(raw) {
  if (raw === undefined || raw === null) return NaN;
  const cleaned = String(raw).replace(/[₹$€£,\s]/g, '').replace(/cr|dr/gi, '');
  return Number(cleaned);
}

/**
 * Parses bank statement CSV text into categorized transaction previews.
 * Supports standard columns: Date, Description/Merchant/Narration, Amount, Type (or Debit/Credit).
 * @param {string} csvText
 */
export function parseCsvStatement(csvText) {
  const raw = String(csvText || '').trim();
  if (!raw) {
    return {
      success: false,
      rows: [],
      errors: ['The uploaded CSV file is empty.'],
    };
  }

  const lines = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    return {
      success: false,
      rows: [],
      errors: ['CSV must include a header row and at least one transaction row.'],
    };
  }

  const headers = splitCsvLine(lines[0]);
  const dateIdx = findColumnIndex(headers, ['date', 'txndate', 'valuedate', 'transactiondate']);
  const descIdx = findColumnIndex(headers, [
    'description',
    'narration',
    'merchant',
    'particulars',
    'details',
    'title',
  ]);
  const amountIdx = findColumnIndex(headers, ['amount', 'amt', 'value']);
  const typeIdx = findColumnIndex(headers, ['type', 'txntype', 'drcr', 'mode']);
  const debitIdx = findColumnIndex(headers, ['debit', 'withdrawal', 'dr']);
  const creditIdx = findColumnIndex(headers, ['credit', 'deposit', 'cr']);
  const categoryIdx = findColumnIndex(headers, ['category']);

  if (dateIdx === -1 || descIdx === -1 || (amountIdx === -1 && debitIdx === -1 && creditIdx === -1)) {
    return {
      success: false,
      rows: [],
      errors: [
        'Missing required CSV columns. Expected columns like Date, Description, Amount (and optional Type).',
      ],
    };
  }

  const rows = [];
  const errors = [];

  for (let i = 1; i < lines.length; i += 1) {
    const cols = splitCsvLine(lines[i]);
    const rawDate = cols[dateIdx] || '';
    const rawDesc = cols[descIdx] || '';

    let amount = NaN;
    let txType = 'expense';

    if (amountIdx !== -1) {
      const rawAmt = cols[amountIdx];
      amount = parseAmountValue(rawAmt);
      if (amount < 0) {
        amount = Math.abs(amount);
        txType = 'expense';
      } else if (typeIdx !== -1) {
        const typeStr = (cols[typeIdx] || '').toLowerCase();
        txType =
          typeStr.includes('credit') || typeStr === 'cr' || typeStr === 'income'
            ? 'income'
            : 'expense';
      } else if (/credit|salary|refund|cashback/i.test(rawDesc)) {
        txType = 'income';
      }
    } else {
      const debitVal = debitIdx !== -1 ? parseAmountValue(cols[debitIdx]) : NaN;
      const creditVal = creditIdx !== -1 ? parseAmountValue(cols[creditIdx]) : NaN;
      if (Number.isFinite(creditVal) && creditVal > 0) {
        amount = creditVal;
        txType = 'income';
      } else if (Number.isFinite(debitVal) && debitVal > 0) {
        amount = debitVal;
        txType = 'expense';
      }
    }

    if (!rawDesc || !Number.isFinite(amount) || amount <= 0) {
      errors.push(`Row ${i + 1}: Invalid description or amount skipped.`);
      continue;
    }

    const cleanedMerchant = rawDesc.replace(/^(UPI\/|NEFT\s+|IMPS\/|POS\/)/i, '').trim();
    const catResult = categorizeTransaction(rawDesc, txType);
    const providedCategory = categoryIdx !== -1 && cols[categoryIdx] ? cols[categoryIdx] : null;

    rows.push({
      tempId: `csv_row_${i}`,
      title: cleanedMerchant || rawDesc,
      merchant: cleanedMerchant.split(/\s+/).slice(0, 3).join(' ') || rawDesc,
      amount,
      type: txType,
      date: normalizeDateToISO(rawDate),
      category: providedCategory || catResult.category,
      note: `CSV Import: ${rawDesc}`,
      source: 'csv',
    });
  }

  if (rows.length === 0) {
    return {
      success: false,
      rows: [],
      errors: errors.length > 0 ? errors : ['No valid transaction rows found in CSV.'],
    };
  }

  return {
    success: true,
    rows,
    errors,
  };
}

