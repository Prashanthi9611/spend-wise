# SpendWise – Smart Expense Tracker & Auto Expense Categorizer

> A modern fintech web application that helps young earners understand where their money goes by automatically parsing UPI/bank SMS messages and CSV statements, categorizing transactions, and alerting them before budgets overflow.

---

## 1. Problem Statement

Young earners and college students frequently make dozens of small UPI payments every week across food delivery, cab rides, subscriptions, and online shopping. Because transaction alerts are scattered across SMS inboxes and bank statements without clear categorization, many users only realize they have overspent at the end of the month.

## 2. Proposed Solution

**SpendWise** solves this with a clean, privacy-first web dashboard that:
- Parses bank and UPI SMS messages locally to extract amount, merchant, date, transaction type, and suggested category.
- Imports `.csv` bank statements with automatic rule-based categorization and pre-save review.
- Tracks monthly and category-wise budgets with automatic warnings at **80%** usage, **overspending alerts**, and email notifications to your login email when crossed.
- Includes a built-in **SpendWise AI Assistant** chatbot that answers questions using your live budget and transaction data and helps troubleshoot SMS/CSV imports.
- Delivers monthly spending insights, daily averages, month-over-month comparisons, and interactive charts.

*All demo data runs locally in the browser using `localStorage`—no bank passwords, PINs, or OTPs are ever requested.*

---

## 3. Features

- **Financial Dashboard**: Live KPIs for Monthly Expenses, Total Income, Remaining Budget, Transaction Count, Savings Overview, interactive Donut & Bar charts, Budget Progress bars, and Recent Transactions.
- **Manual Transaction Entry**: Add expenses or income with live auto-category suggestion as you type the merchant name.
- **Smart SMS / UPI Parser**: Paste any bank/UPI SMS (or click 6 built-in sample SMS alerts) to preview extracted merchant, amount, date, debit/credit type, and suggested category before saving.
- **CSV Bank Statement Upload**: Upload `.csv` bank statements (or load `public/sample-transactions.csv` in one click), review auto-categorized rows, override categories if needed, and bulk import.
- **Rule-Based Auto Categorization**: Automatically classifies transactions into **Food, Shopping, Travel, Bills, Entertainment, Education, Healthcare, Groceries, and Others** (plus income categories), with manual override anytime.
- **Monthly Insights**: Highlights highest spending category, most expensive transaction, average daily spend, month-over-month comparison, savings estimate, and personalized observations.
- **In-App Budget Notifications & Resend Email Alerts**: Detects **50%**, **80%**, and **100%+** budget thresholds (plus **Budget Planning Exceeded**), stores persistent per-user notifications in Supabase (`public.notifications`) accessible from the **Dashboard Notification Bell**, and sends automatic HTML emails via **Resend** (`RESEND_API_KEY`). In development testing mode (`onboarding@resend.dev`), emails deliver to your verified Resend account email while skipping repeated retries for unverified recipients—and works for all users as soon as a custom domain is verified in Resend.
- **SpendWise AI Assistant Chatbot**: Floating **AI Help** assistant available on every page to answer budget and spending questions from live data, parse pasted SMS snippets, troubleshoot CSV imports, and optionally connect to a **Gemini API** key.
- **Transaction History**: Search by merchant/title/note, filter by category, type, or date range, sort by date or amount, edit inline or in a modal, delete entries, and export filtered CSVs.
- **Settings & Profile**: Edit user profile, switch currency (INR default, USD, EUR, GBP), toggle Light/Dark mode, check Supabase/email backend status, and clear account transactions.

---

## 4. Technology Stack

- **Frontend**: React 18, Vite 6, React Router DOM v6
- **Charts**: Recharts
- **Icons**: Lucide React
- **Backend & Database**: Node.js REST API (`server/emailServer.js` + `server/supabaseClient.js`) connected to **Supabase Auth & Postgres** (Row Level Security per user), plus Resend / SendGrid / Nodemailer SMTP email delivery
- **Frontend API Layer**: Centralized `src/services/apiClient.js` configured via `VITE_API_BASE_URL` (zero secrets in browser code)
- **Styling**: Modular CSS with CSS Custom Properties (Light & Dark theme + responsive breakpoints)

---

## 5. Folder Structure

```text
spendwise/
├── public/
│   ├── logo.svg
│   └── sample-transactions.csv
├── docs/
│   ├── presentation-outline.md
│   └── team-contribution-sheet.md
├── scripts/
│   └── dev.mjs
├── server/
│   ├── analytics.js
│   ├── categorizer.js
│   ├── emailDelivery.js
│   ├── emailServer.js
│   ├── env.js
│   └── supabaseClient.js
├── supabase/
│   └── schema.sql
├── src/
│   ├── components/
│   │   ├── AiChatbot.jsx
│   │   ├── AlertCard.jsx
│   │   ├── BudgetProgress.jsx
│   │   ├── CategoryBadge.jsx
│   │   ├── DashboardCard.jsx
│   │   ├── EmptyState.jsx
│   │   ├── MonthlyChart.jsx
│   │   ├── Navbar.jsx
│   │   ├── ProtectedRoute.jsx
│   │   ├── Sidebar.jsx
│   │   ├── SpendingChart.jsx
│   │   ├── TransactionCard.jsx
│   │   └── TransactionTable.jsx
│   ├── context/
│   │   └── AuthContext.jsx
│   ├── data/
│   │   └── sampleData.js
│   ├── pages/
│   │   ├── AddTransaction.jsx
│   │   ├── Budgets.jsx
│   │   ├── Dashboard.jsx
│   │   ├── ImportTransactions.jsx
│   │   ├── Insights.jsx
│   │   ├── Login.jsx
│   │   ├── Settings.jsx
│   │   ├── Signup.jsx
│   │   └── TransactionHistory.jsx
│   ├── services/
│   │   ├── aiAssistantService.js
│   │   ├── apiClient.js
│   │   ├── budgetService.js
│   │   ├── categorizationService.js
│   │   ├── csvImportService.js
│   │   ├── emailAlertService.js
│   │   ├── insightService.js
│   │   ├── smsParser.js
│   │   └── transactionService.js
│   ├── styles/
│   │   ├── dashboard.css
│   │   ├── global.css
│   │   ├── responsive.css
│   │   └── transactions.css
│   ├── utils/
│   │   ├── categoryUtils.js
│   │   ├── currency.js
│   │   └── dateUtils.js
│   ├── App.jsx
│   ├── index.css
│   └── main.jsx
├── .env.example
├── .gitignore
├── index.html
├── package.json
└── README.md
```

---

## 6. Installation & Running Locally

### Prerequisites
- Node.js 18+ and npm

### Steps
```bash
# 1. Navigate to the project folder
cd spendwise

# 2. Install dependencies
npm install

# 3. Configure Supabase & optional email provider in .env
cp .env.example .env
# Set SUPABASE_URL, SUPABASE_KEY (and optional RESEND_API_KEY / SENDGRID_API_KEY / SMTP_*)

# 4. Run supabase/schema.sql once in your Supabase Dashboard -> SQL Editor

# 5. Start both the frontend and SpendWise backend API server
npm run dev
```

Open the local URL printed in the terminal (typically `http://localhost:5173`). The backend API server runs on `http://127.0.0.1:5001` (proxied via `/api`) and connects to Supabase Auth & Postgres using per-user JWT tokens and Row Level Security.

### Production Build
```bash
npm run build
npm run preview
```

---

## 7. Team Member Roles & Contributions

| Member | Role | Assigned Files & Responsibilities |
|---|---|---|
| **Member A** | Core Logic / Services | `categorizationService.js`, `smsParser.js`, `transactionService.js`, `budgetService.js`, `insightService.js`, `emailAlertService.js`, `aiAssistantService.js` |
| **Member B** | Data & Integration | `csvImportService.js`, `AuthContext.jsx`, `sampleData.js`, `categoryUtils.js`, `dateUtils.js` |
| **Member C** | UI / Visualization / Testing | `DashboardCard.jsx`, `TransactionCard.jsx`, `TransactionTable.jsx`, `SpendingChart.jsx`, `MonthlyChart.jsx`, `BudgetProgress.jsx`, `AiChatbot.jsx`, `dashboard.css`, `responsive.css` |
| **Member D** | Documentation / Research / Demo | `README.md`, `public/sample-transactions.csv`, `docs/presentation-outline.md`, `docs/team-contribution-sheet.md`, screenshots & final demo |

---

## 8. Screenshots (For Final Submission)

Capture and link screenshots of these key screens before submitting:
1. **Dashboard Overview** (`docs/screenshots/01-dashboard.png`)
2. **Smart SMS Parser Preview** (`docs/screenshots/02-sms-parser.png`)
3. **CSV Statement Import Preview** (`docs/screenshots/03-csv-import.png`)
4. **Monthly Insights & Charts** (`docs/screenshots/04-insights.png`)
5. **Budget Management, Overspending & Email Alerts** (`docs/screenshots/05-budgets.png`)
6. **Transaction History & Filters** (`docs/screenshots/06-history.png`)
7. **SpendWise AI Assistant Chatbot** (`docs/screenshots/07-ai-chatbot.png`)

