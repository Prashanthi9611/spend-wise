import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  FileSpreadsheet,
  Loader2,
  MessageSquareText,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { SAMPLE_SMS_MESSAGES } from '../data/sampleData';
import { parseSmsTransaction } from '../services/smsParser';
import { parseCsvStatement } from '../services/csvImportService';
import { getCategoriesByType } from '../utils/categoryUtils';
import { formatCurrency } from '../utils/currency';
import { formatDate } from '../utils/dateUtils';
import AlertCard from '../components/AlertCard';
import CategoryBadge from '../components/CategoryBadge';

export default function ImportTransactions() {
  const { createTransaction, importTransactions, settings, showToast } = useAuth();
  const navigate = useNavigate();
  const currency = settings.currency || 'INR';

  const [activeTab, setActiveTab] = useState('sms');

  // SMS Parser state
  const [smsText, setSmsText] = useState(SAMPLE_SMS_MESSAGES[0].text);
  const [smsPreview, setSmsPreview] = useState(null);
  const [smsError, setSmsError] = useState('');
  const [smsSuccess, setSmsSuccess] = useState('');

  const [smsSaving, setSmsSaving] = useState(false);

  // CSV Import state
  const [csvRows, setCsvRows] = useState([]);
  const [csvErrors, setCsvErrors] = useState([]);
  const [csvFileName, setCsvFileName] = useState('');
  const [csvLoading, setCsvLoading] = useState(false);
  const [csvImporting, setCsvImporting] = useState(false);
  const [csvSuccess, setCsvSuccess] = useState('');

  const handleParseSms = (textToParse = smsText) => {
    setSmsError('');
    setSmsSuccess('');
    const result = parseSmsTransaction(textToParse);
    if (!result.success) {
      setSmsPreview(null);
      setSmsError(result.error);
      return;
    }
    setSmsPreview(result.data);
  };

  const handleSaveSmsPreview = async () => {
    if (!smsPreview || smsSaving) return;
    setSmsSaving(true);
    setSmsError('');
    try {
      await createTransaction({
        title: smsPreview.merchant,
        merchant: smsPreview.merchant,
        amount: smsPreview.amount,
        type: smsPreview.type,
        category: smsPreview.category,
        date: smsPreview.date,
        note: smsPreview.note,
        source: 'upi_sms',
      });
      setSmsSuccess(
        `Saved ${smsPreview.merchant} (${formatCurrency(smsPreview.amount, currency)}) to ${smsPreview.category}.`
      );
      showToast('SMS transaction saved to database!');
      setSmsPreview(null);
    } catch (err) {
      setSmsError(err.message || 'Failed to save SMS transaction.');
    } finally {
      setSmsSaving(false);
    }
  };

  const processCsvContent = (content, fileName) => {
    setCsvLoading(true);
    setCsvSuccess('');
    setCsvErrors([]);
    setCsvFileName(fileName);

    setTimeout(() => {
      const result = parseCsvStatement(content);
      setCsvLoading(false);
      if (!result.success) {
        setCsvRows([]);
        setCsvErrors(result.errors);
        return;
      }
      setCsvRows(result.rows);
      setCsvErrors(result.errors);
    }, 250);
  };

  const handleCsvUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.name.toLowerCase().endsWith('.csv')) {
      setCsvRows([]);
      setCsvErrors([
        'Unsupported file type. Only .csv bank statements are supported in this prototype.',
      ]);
      return;
    }

    const reader = new FileReader();
    reader.onload = (evt) => {
      processCsvContent(String(evt.target?.result || ''), file.name);
    };
    reader.onerror = () => {
      setCsvErrors(['Failed to read the selected CSV file.']);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleLoadSampleCsv = async () => {
    setCsvLoading(true);
    setCsvErrors([]);
    setCsvSuccess('');
    try {
      const response = await fetch('/sample-transactions.csv');
      if (!response.ok) throw new Error('Unable to fetch sample CSV');
      const text = await response.text();
      processCsvContent(text, 'sample-transactions.csv');
    } catch {
      const fallback = `Date,Description,Amount,Type
08-Dec-2026,UPI/Swiggy Food Delivery,345,Debit
07-Dec-2026,UPI/Uber Trip Indiranagar,240,Debit
06-Dec-2026,Amazon Pay India Order,1599,Debit
05-Dec-2026,BigBasket Fresh Groceries,1180,Debit
04-Dec-2026,BESCOM Electricity Bill Payment,1350,Debit
01-Dec-2026,NEFT Salary Credit TechCorp,48000,Credit`;
      processCsvContent(fallback, 'sample-transactions.csv');
    }
  };

  const handleCsvRowCategoryChange = (tempId, newCategory) => {
    setCsvRows((prev) =>
      prev.map((row) => (row.tempId === tempId ? { ...row, category: newCategory } : row))
    );
  };

  const handleRemoveCsvRow = (tempId) => {
    setCsvRows((prev) => prev.filter((row) => row.tempId !== tempId));
  };

  const handleImportCsvRows = async () => {
    if (csvRows.length === 0 || csvImporting) return;
    setCsvImporting(true);
    setCsvErrors([]);
    try {
      const added = await importTransactions(csvRows);
      setCsvSuccess(
        `Successfully imported ${added.length} transactions from ${csvFileName} to your database.`
      );
      showToast(`Imported ${added.length} transactions!`);
      setCsvRows([]);
    } catch (err) {
      setCsvErrors([err.message || 'Failed to import CSV rows to database.']);
    } finally {
      setCsvImporting(false);
    }
  };

  return (
    <div className="page-stack">
      <div className="card">
        <div className="import-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'sms'}
            className={`import-tab ${activeTab === 'sms' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('sms')}
          >
            <MessageSquareText size={18} />
            <span>Smart SMS / UPI Parser</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'csv'}
            className={`import-tab ${activeTab === 'csv' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('csv')}
          >
            <FileSpreadsheet size={18} />
            <span>CSV Bank Statement Upload</span>
          </button>
        </div>

        {activeTab === 'sms' ? (
          <div className="import-panel">
            <AlertCard
              severity="info"
              title="Privacy-First Local Parsing"
              message="Paste bank or UPI transaction SMS alerts below. Never enter bank passwords, PINs, or OTPs."
            />

            <div className="sample-pills-section">
              <span className="sample-pills-label">Try sample SMS messages:</span>
              <div className="sample-pills">
                {SAMPLE_SMS_MESSAGES.map((sample) => (
                  <button
                    key={sample.id}
                    type="button"
                    className={`sample-pill ${smsText === sample.text ? 'is-selected' : ''}`}
                    onClick={() => {
                      setSmsText(sample.text);
                      handleParseSms(sample.text);
                    }}
                  >
                    {sample.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="sms-input">Bank / UPI SMS Message</label>
              <textarea
                id="sms-input"
                rows={4}
                value={smsText}
                onChange={(e) => setSmsText(e.target.value)}
                placeholder='e.g., "Your account has been debited by Rs. 250 for payment to Swiggy on 08-Dec-2026."'
              />
            </div>

            <div className="form-actions">
              <button
                type="button"
                className="btn btn--secondary"
                onClick={() => {
                  setSmsText('');
                  setSmsPreview(null);
                  setSmsError('');
                  setSmsSuccess('');
                }}
              >
                Clear
              </button>
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => handleParseSms(smsText)}
              >
                <Sparkles size={16} />
                <span>Parse SMS</span>
              </button>
            </div>

            {smsError && <AlertCard severity="danger" title="Parsing Error" message={smsError} />}
            {smsSuccess && (
              <AlertCard
                severity="success"
                title="Imported Successfully"
                message={smsSuccess}
                action={
                  <button
                    type="button"
                    className="btn btn--ghost btn--xs"
                    onClick={() => navigate('/transactions')}
                  >
                    View History
                  </button>
                }
              />
            )}

            {smsPreview && (
              <div className="preview-box">
                <div className="preview-box__header">
                  <div>
                    <span className="pill-badge">
                      <ShieldCheck size={14} /> Parsed Preview
                    </span>
                    <h3>Review Extracted Details Before Saving</h3>
                  </div>
                  <CategoryBadge category={smsPreview.category} />
                </div>

                <div className="preview-grid">
                  <div className="form-group">
                    <label htmlFor="prev-merchant">Merchant Name</label>
                    <input
                      id="prev-merchant"
                      type="text"
                      value={smsPreview.merchant}
                      onChange={(e) =>
                        setSmsPreview({ ...smsPreview, merchant: e.target.value })
                      }
                    />
                  </div>

                  <div className="form-group">
                    <label htmlFor="prev-amount">Amount</label>
                    <input
                      id="prev-amount"
                      type="number"
                      min="1"
                      step="0.01"
                      value={smsPreview.amount}
                      onChange={(e) =>
                        setSmsPreview({ ...smsPreview, amount: Number(e.target.value) })
                      }
                    />
                  </div>

                  <div className="form-group">
                    <label htmlFor="prev-type">Transaction Type</label>
                    <select
                      id="prev-type"
                      value={smsPreview.type}
                      onChange={(e) => {
                        const nextType = e.target.value;
                        const avail = getCategoriesByType(nextType);
                        setSmsPreview({
                          ...smsPreview,
                          type: nextType,
                          category: avail.includes(smsPreview.category)
                            ? smsPreview.category
                            : avail[0],
                        });
                      }}
                    >
                      <option value="expense">Debit (Expense)</option>
                      <option value="income">Credit (Income)</option>
                    </select>
                  </div>

                  <div className="form-group">
                    <label htmlFor="prev-date">Date</label>
                    <input
                      id="prev-date"
                      type="date"
                      value={smsPreview.date}
                      onChange={(e) =>
                        setSmsPreview({ ...smsPreview, date: e.target.value })
                      }
                    />
                  </div>

                  <div className="form-group">
                    <label htmlFor="prev-category">
                      Suggested Category (Editable)
                    </label>
                    <select
                      id="prev-category"
                      value={smsPreview.category}
                      onChange={(e) =>
                        setSmsPreview({ ...smsPreview, category: e.target.value })
                      }
                    >
                      {getCategoriesByType(smsPreview.type).map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="form-actions">
                  <button
                    type="button"
                    className="btn btn--secondary"
                    onClick={() => setSmsPreview(null)}
                  >
                    Discard
                  </button>
                  <button
                    type="button"
                    className="btn btn--primary"
                    onClick={handleSaveSmsPreview}
                    disabled={smsSaving}
                  >
                    {smsSaving ? <Loader2 size={16} className="spin" /> : <CheckCircle2 size={16} />}
                    <span>{smsSaving ? 'Saving...' : 'Confirm & Save Transaction'}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="import-panel">
            <AlertCard
              severity="info"
              title="Supported Statement Format: CSV"
              message="Upload a .csv bank statement with Date, Description, Amount, and Type (Debit/Credit) columns. PDF statements are not supported in this local prototype."
            />

            <div className="upload-dropzone">
              <Upload size={28} className="upload-dropzone__icon" />
              <h3>Upload Bank Statement (.CSV)</h3>
              <p className="text-muted">
                Transactions are parsed, categorized automatically, and previewed before saving.
              </p>
              <div className="upload-dropzone__actions">
                <label className="btn btn--primary">
                  <Upload size={16} />
                  <span>Choose CSV File</span>
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    onChange={handleCsvUpload}
                    hidden
                  />
                </label>
                <button
                  type="button"
                  className="btn btn--secondary"
                  onClick={handleLoadSampleCsv}
                >
                  <FileSpreadsheet size={16} />
                  <span>Load Sample CSV</span>
                </button>
                <a
                  href="/sample-transactions.csv"
                  download="sample-transactions.csv"
                  className="btn btn--ghost"
                >
                  Download Sample CSV
                </a>
              </div>
            </div>

            {csvLoading && (
              <div className="loading-state">
                <Loader2 size={20} className="spin" />
                <span>Parsing and categorizing CSV rows...</span>
              </div>
            )}

            {csvErrors.length > 0 && (
              <AlertCard
                severity="warning"
                title="Import Notices"
                message={csvErrors.join(' ')}
              />
            )}

            {csvSuccess && (
              <AlertCard
                severity="success"
                title="CSV Imported"
                message={csvSuccess}
                action={
                  <button
                    type="button"
                    className="btn btn--ghost btn--xs"
                    onClick={() => navigate('/transactions')}
                  >
                    View Transactions
                  </button>
                }
              />
            )}

            {csvRows.length > 0 && (
              <div className="preview-box">
                <div className="preview-box__header">
                  <div>
                    <h3>
                      Preview: {csvRows.length} Transactions from {csvFileName}
                    </h3>
                    <p className="text-muted">
                      Review auto-assigned categories and adjust any row before importing.
                    </p>
                  </div>
                  <div className="preview-box__cta">
                    <button
                      type="button"
                      className="btn btn--secondary btn--sm"
                      onClick={() => setCsvRows([])}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      className="btn btn--primary btn--sm"
                      onClick={handleImportCsvRows}
                      disabled={csvImporting}
                    >
                      {csvImporting ? <Loader2 size={15} className="spin" /> : <CheckCircle2 size={15} />}
                      <span>
                        {csvImporting
                          ? 'Importing...'
                          : `Import ${csvRows.length} Transactions`}
                      </span>
                    </button>
                  </div>
                </div>

                <div className="table-wrap">
                  <table className="tx-table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Description</th>
                        <th>Type</th>
                        <th>Auto Category</th>
                        <th className="text-right">Amount</th>
                        <th className="text-right">Remove</th>
                      </tr>
                    </thead>
                    <tbody>
                      {csvRows.map((row) => (
                        <tr key={row.tempId}>
                          <td className="nowrap text-muted">{formatDate(row.date)}</td>
                          <td>
                            <div className="tx-table__title">{row.title}</div>
                          </td>
                          <td>
                            <span
                              className={`type-pill ${
                                row.type === 'income' ? 'type-pill--in' : 'type-pill--out'
                              }`}
                            >
                              {row.type === 'income' ? 'Credit' : 'Debit'}
                            </span>
                          </td>
                          <td>
                            <select
                              className="inline-cat-select"
                              value={row.category}
                              onChange={(e) =>
                                handleCsvRowCategoryChange(row.tempId, e.target.value)
                              }
                            >
                              {getCategoriesByType(row.type).map((cat) => (
                                <option key={cat} value={cat}>
                                  {cat}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="text-right nowrap">
                            <span
                              className={`tx-amount ${
                                row.type === 'income' ? 'tx-amount--in' : 'tx-amount--out'
                              }`}
                            >
                              {row.type === 'income' ? '+' : '-'}
                              {formatCurrency(row.amount, currency)}
                            </span>
                          </td>
                          <td className="text-right">
                            <button
                              type="button"
                              className="icon-btn icon-btn--danger"
                              onClick={() => handleRemoveCsvRow(row.tempId)}
                              title="Remove row"
                            >
                              <Trash2 size={15} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

