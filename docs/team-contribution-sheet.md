# SpendWise – Team Contribution Sheet

**Project Title:** SpendWise – Smart Expense Tracker & Auto Expense Categorizer  
**Team Size:** 4 Students

| Team Member | Name (Fill In) | Roll No. (Fill In) | Primary Module | Key Files Owned | Sign-off |
|---|---|---|---|---|---|
| **Member A** | _________________ | _________ | Core Logic & Services | `categorizationService.js`, `smsParser.js`, `transactionService.js`, `budgetService.js`, `insightService.js` | [ ] |
| **Member B** | _________________ | _________ | Integration & Data Layer | `csvImportService.js`, `AuthContext.jsx`, `sampleData.js`, `categoryUtils.js`, `dateUtils.js` | [ ] |
| **Member C** | _________________ | _________ | UI Components & Responsive Design | `DashboardCard.jsx`, `TransactionCard.jsx`, `TransactionTable.jsx`, `SpendingChart.jsx`, `MonthlyChart.jsx`, `BudgetProgress.jsx`, `dashboard.css`, `responsive.css` | [ ] |
| **Member D** | _________________ | _________ | Documentation, Sample Data & Presentation | `README.md`, `public/sample-transactions.csv`, `docs/presentation-outline.md`, `docs/team-contribution-sheet.md` | [ ] |

## Testing Checklist Before Submission
- [ ] Dashboard KPIs update immediately after adding an expense or income
- [ ] SMS parser extracts amount, merchant, date, type, and category from sample SMS
- [ ] CSV upload parses `public/sample-transactions.csv` and allows category edits before saving
- [ ] Budget alerts trigger at >= 80% (warning) and > 100% (exceeded)
- [ ] Search, category filter, date filter, sort, edit, and delete all work in Transaction History
- [ ] Data persists after browser refresh (`localStorage`)
- [ ] Responsive layout verified on desktop, tablet, and mobile viewports

