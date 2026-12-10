import { categorizeTransaction } from './categorizationService';
import { getTodayISO, normalizeDateToISO } from '../utils/dateUtils';

const SENSITIVE_OTP_PATTERNS = [
  /\botp\b/i,
  /one time password/i,
  /\bpin\b/i,
  /\bcvv\b/i,
  /do not share/i,
];

function stripBalanceText(text) {
  return text
    .replace(/(?:avl\.?\s*bal(?:ance)?|available\s*bal(?:ance)?|bal(?:ance)?)\s*:?\s*(?:rs\.?|inr|₹)?\s*[\d,]+(?:\.\d{1,2})?/gi, '')
    .trim();
}

function detectTransactionType(text) {
  const lower = text.toLowerCase();
  const creditKeywords = ['credited', 'received', 'deposited', 'refund', 'cashback', 'salary credited'];
  const debitKeywords = ['debited', 'spent', 'paid', 'payment to', 'sent', 'withdrawn', 'purchased', 'charged'];

  const hasCredit = creditKeywords.some((kw) => lower.includes(kw));
  const hasDebit = debitKeywords.some((kw) => lower.includes(kw));

  if (hasCredit && !hasDebit) return 'income';
  return 'expense';
}

function extractAmount(cleanedText) {
  const patterns = [
    /(?:rs\.?|inr|₹)\s*([\d,]+(?:\.\d{1,2})?)/i,
    /(?:debited|credited|spent|paid)\s*(?:by|with|of|for)?\s*(?:rs\.?|inr|₹)?\s*([\d,]+(?:\.\d{1,2})?)/i,
  ];

  for (const regex of patterns) {
    const match = cleanedText.match(regex);
    if (match && match[1]) {
      const value = Number(match[1].replace(/,/g, ''));
      if (Number.isFinite(value) && value > 0) {
        return value;
      }
    }
  }
  return null;
}

function extractDate(text) {
  const datePatterns = [
    /(\d{1,2}[-/\s][A-Za-z]{3,9}[-/\s]\d{2,4})/,
    /(\d{4}[-/]\d{1,2}[-/]\d{1,2})/,
    /(\d{1,2}[-/]\d{1,2}[-/]\d{2,4})/,
  ];

  for (const regex of datePatterns) {
    const match = text.match(regex);
    if (match && match[1]) {
      return normalizeDateToISO(match[1]);
    }
  }
  return getTodayISO();
}

function cleanMerchantName(raw) {
  if (!raw) return '';
  let cleaned = raw
    .replace(/\b(?:on|via|using|from|ref\s*no|utr|upi\s*id|txn|avl\s*bal)\b.*$/i, '')
    .replace(/^(?:upi\/|imps\/|neft\/|pos\/|payment\s+to\s+)/i, '')
    .replace(/[.,;:\-]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (cleaned.length > 42) {
    cleaned = cleaned.slice(0, 42).trim();
  }
  return cleaned;
}

function extractMerchant(cleanedText, type) {
  const patterns = [
    /(?:payment\s+to|paid\s+to|via\s+upi\s+to|transferred\s+to|sent\s+to)\s+([A-Za-z0-9&.\-\s/]+?)(?=\s+(?:on|via|using|ref|for|from|$)|[.,])/i,
    /(?:upi\/)([A-Za-z0-9&.\-\s]+?)(?=\s+(?:on|via|ref|$)|[.,/])/i,
    /(?:at)\s+([A-Za-z0-9&.\-\s]+?)(?=\s+(?:on|via|using|ref|with|from|$)|[.,])/i,
    /(?:towards)\s+([A-Za-z0-9&.\-\s]+?)(?=\s+(?:on|via|ref|$)|[.,])/i,
    /(?:to)\s+([A-Za-z0-9&.\-\s]+?)(?=\s+(?:on|via|using|ref|$)|[.,])/i,
  ];

  for (const regex of patterns) {
    const match = cleanedText.match(regex);
    if (match && match[1]) {
      const candidate = cleanMerchantName(match[1]);
      if (candidate && candidate.length >= 2 && !/^(a\/c|account|xx\d+)$/i.test(candidate)) {
        return candidate;
      }
    }
  }

  return type === 'income' ? 'Bank Credit' : 'UPI Merchant';
}

/**
 * Parses a bank or UPI SMS message into structured transaction fields.
 * @param {string} smsText
 * @returns {{ success: boolean, error?: string, data?: object }}
 */
export function parseSmsTransaction(smsText) {
  const raw = String(smsText || '').trim();
  if (!raw) {
    return {
      success: false,
      error: 'Please paste a bank or UPI SMS message to parse.',
    };
  }

  if (SENSITIVE_OTP_PATTERNS.some((pattern) => pattern.test(raw)) && !/(debited|credited|paid|spent)/i.test(raw)) {
    return {
      success: false,
      error: 'This looks like an OTP or security alert, not a transaction SMS. Never paste OTPs or PINs.',
    };
  }

  const cleanedText = stripBalanceText(raw);
  const amount = extractAmount(cleanedText);

  if (!amount) {
    return {
      success: false,
      error: 'Could not detect a valid transaction amount (e.g., Rs. 250 or INR 1,499).',
    };
  }

  const type = detectTransactionType(cleanedText);
  const merchant = extractMerchant(cleanedText, type);
  const date = extractDate(raw);
  const catResult = categorizeTransaction(`${merchant} ${cleanedText}`, type);

  return {
    success: true,
    data: {
      title: merchant,
      merchant,
      amount,
      type,
      transactionKind: type === 'income' ? 'Credit' : 'Debit',
      date,
      category: catResult.category,
      confidence: catResult.confidence,
      matchedKeyword: catResult.matchedKeyword,
      note: `Imported from SMS: "${raw.slice(0, 90)}${raw.length > 90 ? '...' : ''}"`,
      source: 'upi_sms',
    },
  };
}

