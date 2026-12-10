import { calculateBudgetStatus } from './budgetService';
import { generateMonthlyInsights } from './insightService';
import { parseSmsTransaction } from './smsParser';
import { EXPENSE_CATEGORIES } from '../utils/categoryUtils';
import { formatCurrency } from '../utils/currency';
import { getCurrentMonthKey, getMonthLabel } from '../utils/dateUtils';

/**
 * Generates an intelligent, context-aware assistant reply using live SpendWise state,
 * or calls Gemini API if the user optionally configures a Gemini API key in Settings.
 */
export async function generateAssistantReply({
  question,
  user,
  transactions,
  budgets,
  settings,
}) {
  const query = String(question || '').trim();
  const lower = query.toLowerCase();
  const currency = settings?.currency || 'INR';
  const monthKey = getCurrentMonthKey();
  const monthLabel = getMonthLabel(monthKey);

  const insights = generateMonthlyInsights(transactions, budgets, monthKey, currency);
  const budgetStatus = calculateBudgetStatus(
    transactions,
    budgets,
    monthKey,
    settings?.alertThreshold || 80
  );

  // Optional live LLM call if user entered their own Gemini API key in Settings
  if (settings?.geminiApiKey?.trim()) {
    try {
      const contextSnapshot = {
        userEmail: user?.email,
        month: monthLabel,
        currency,
        totalIncome: insights.totalIncome,
        totalSpent: insights.totalSpent,
        monthlyBudgetLimit: budgetStatus.overall.limit,
        budgetPercentageUsed: budgetStatus.overall.percentage,
        exceededCategories: budgetStatus.categories
          .filter((c) => c.status === 'exceeded')
          .map((c) => `${c.category} (${c.spent}/${c.limit})`),
        highestCategory: insights.highestCategory,
        savingsEstimate: insights.savingsEstimate,
      };

      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(
          settings.geminiApiKey.trim()
        )}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    text: `You are SpendWise AI Assistant inside an expense tracker app. Keep answers concise (2-4 sentences), helpful, and grounded in this live user data:\n${JSON.stringify(
                      contextSnapshot
                    )}\n\nUser question: ${query}`,
                  },
                ],
              },
            ],
          }),
        }
      );

      if (res.ok) {
        const json = await res.json();
        const aiText = json?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (aiText) {
          return { text: aiText.trim(), actions: [] };
        }
      }
    } catch {
      // Fallback cleanly to built-in SpendWise smart assistant
    }
  }

  // 1. Detect if user pasted an SMS directly in chat to test or troubleshoot
  if (/(debited|credited|rs\.?|inr|₹|upi)/i.test(query) && query.length > 20) {
    const parsed = parseSmsTransaction(query);
    if (parsed.success) {
      const d = parsed.data;
      return {
        text: `I parsed that SMS for you: **${d.merchant}** · **${formatCurrency(
          d.amount,
          currency
        )}** (${d.transactionKind}) on **${d.date}**, auto-categorized as **${
          d.category
        }**. You can paste this in Smart Import to save it directly.`,
        actions: [{ label: 'Open Smart Import', to: '/import' }],
      };
    }
    return {
      text: `I tried parsing that message, but ${parsed.error} Try including an amount like "Rs. 250" and merchant name.`,
      actions: [{ label: 'Try Smart Import', to: '/import' }],
    };
  }

  // 2. Check specific category query (e.g. "how much on food")
  const matchedCat = EXPENSE_CATEGORIES.find((cat) =>
    lower.includes(cat.toLowerCase())
  );
  if (matchedCat) {
    const catInfo = budgetStatus.categories.find((c) => c.category === matchedCat);
    if (catInfo) {
      const statusText =
        catInfo.limit > 0
          ? `out of your ${formatCurrency(catInfo.limit, currency)} ${matchedCat} budget (${catInfo.percentage}% used).`
          : 'with no category budget limit set yet.';
      return {
        text: `In ${monthLabel}, you have spent **${formatCurrency(
          catInfo.spent,
          currency
        )}** on **${matchedCat}** ${statusText}`,
        actions: [
          { label: 'View Transactions', to: '/transactions' },
          { label: 'Adjust Budgets', to: '/budgets' },
        ],
      };
    }
  }

  // 3. Email alert / notification questions
  if (/(email|mail|alert|notification|crossed|cross)/i.test(lower)) {
    const exceeded = budgetStatus.alerts.filter((a) => a.severity === 'danger');
    return {
      text: `Budget alerts are sent to your login email (**${
        user?.email || 'your account email'
      }**) whenever a monthly or category budget is crossed (>100%). Right now you have **${
        exceeded.length
      }** exceeded budget alert${
        exceeded.length === 1 ? '' : 's'
      }. You can inspect sent alerts or test email delivery in Budgets or Settings.`,
      actions: [
        { label: 'Check Budgets & Outbox', to: '/budgets' },
        { label: 'Email Settings', to: '/settings' },
      ],
    };
  }

  // 4. Budget status & overspending help
  if (/(budget|limit|over|exceed|remain|left)/i.test(lower)) {
    const { overall } = budgetStatus;
    const exceededCats = budgetStatus.categories
      .filter((c) => c.status === 'exceeded')
      .map((c) => c.category);

    if (overall.limit === 0) {
      return {
        text: `You haven't set a monthly budget limit yet for ${monthLabel}. Go to the Budgets page to set your overall and category limits.`,
        actions: [{ label: 'Set Budgets', to: '/budgets' }],
      };
    }

    const extra =
      exceededCats.length > 0
        ? ` Crossed categories: **${exceededCats.join(', ')}**.`
        : ' All individual categories are currently within limits.';

    return {
      text: `For ${monthLabel}, you've spent **${formatCurrency(
        overall.spent,
        currency
      )}** of your **${formatCurrency(overall.limit, currency)}** monthly budget (**${
        overall.percentage
      }%** used, ${
        overall.remaining >= 0
          ? `${formatCurrency(overall.remaining, currency)} remaining`
          : `overspent by ${formatCurrency(Math.abs(overall.remaining), currency)}`
      }).${extra}`,
      actions: [{ label: 'Manage Budgets', to: '/budgets' }],
    };
  }

  // 5. Spending / top category / insights
  if (/(spend|spent|most|top|highest|insight|summary|where)/i.test(lower)) {
    if (!insights.highestCategory) {
      return {
        text: `No expenses are recorded for ${monthLabel} yet. Add an expense manually or import an SMS/CSV to see your top spending categories.`,
        actions: [{ label: 'Add Expense', to: '/add-transaction' }],
      };
    }

    return {
      text: `Your highest spending category in ${monthLabel} is **${
        insights.highestCategory.category
      }** at **${formatCurrency(insights.highestCategory.amount, currency)}** (${
        insights.highestCategory.percentage
      }% of expenses). Your average daily spend is **${formatCurrency(
        insights.averageDailySpending,
        currency
      )}**.`,
      actions: [{ label: 'Open Monthly Insights', to: '/insights' }],
    };
  }

  // 6. Savings tips
  if (/(save|saving|tip|reduce|cut|habit)/i.test(lower)) {
    const topCat = insights.highestCategory?.category || 'Food';
    return {
      text: `Your estimated savings for ${monthLabel} are **${formatCurrency(
        insights.savingsEstimate.savings,
        currency
      )}** (${
        insights.savingsEstimate.savingsRate
      }% of income). Since **${topCat}** is your largest expense category, trimming it by 15% could boost your monthly savings noticeably.`,
      actions: [
        { label: 'View Insights', to: '/insights' },
        { label: 'Tune Category Budgets', to: '/budgets' },
      ],
    };
  }

  // 7. CSV / SMS / Import troubleshooting
  if (/(csv|pdf|sms|import|upload|parse|error|problem|not working|help)/i.test(lower)) {
    return {
      text: `Need help importing? For **SMS**, paste a bank/UPI message with "Rs." or "INR" (never OTPs/PINs). For **Statements**, upload a **.csv** file with Date, Description, Amount, and Type columns (PDF isn't supported in the local prototype). You can also click "Load Sample CSV" to test instantly.`,
      actions: [{ label: 'Go to Smart Import', to: '/import' }],
    };
  }

  // 8. Settings / Currency / Dark mode / Clear data / Edit or Delete
  if (/(currency|inr|usd|theme|dark|light|clear|reset|demo|edit|delete)/i.test(lower)) {
    return {
      text: `You can edit or delete any transaction from **Transaction History** (and change its category inline). To switch currency, toggle Dark Mode, or clear/restore demo data, visit **Settings**.`,
      actions: [
        { label: 'Transaction History', to: '/transactions' },
        { label: 'Open Settings', to: '/settings' },
      ],
    };
  }

  // Default helpful overview
  return {
    text: `Hi ${
      user?.name?.split(' ')[0] || 'there'
    }! I can check your live **${monthLabel}** budget (${
      budgetStatus.overall.percentage
    }% used), explain **email alerts** to ${
      user?.email || 'your email'
    }, troubleshoot **SMS/CSV imports**, or analyze your top expenses. Try asking one of the quick questions below!`,
    actions: [
      { label: 'Dashboard', to: '/' },
      { label: 'Smart Import', to: '/import' },
    ],
  };
}

