import React, { useState } from 'react';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';

const TARGET_FIELDS = [
  'teamSize',
  'founderExperienceYears',
  'priorStartups',
  'hasTechCofounder',
  'hasPrototype',
  'hasIP',
  'monthlyRevenueINR',
  'monthlyBurnINR',
  'cashOnHandINR',
  'customers',
  'monthlyGrowthPct',
  'marketSizeCroresINR',
  'outcome',
  'evaluationAverage',
];

export default function AdminImportPage() {
  const { addToast } = useToast();
  const [csvText, setCsvText] = useState('');
  const [headers, setHeaders] = useState([]);
  const [previewRows, setPreviewRows] = useState([]);
  const [mapping, setMapping] = useState({});
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    loadCsvPreview(text);
  };

  const loadCsvPreview = (text) => {
    setCsvText(text);
    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length === 0) return;
    const cols = lines[0].split(',').map((c) => c.trim());
    setHeaders(cols);
    const initialMap = {};
    for (const f of TARGET_FIELDS) {
      if (cols.includes(f)) initialMap[f] = f;
    }
    setMapping(initialMap);
    setPreviewRows(lines.slice(1, 6).map((l) => l.split(',')));
  };

  const handleImport = async () => {
    setBusy(true);
    try {
      const res = await api.post('/api/historical/import', {
        csv: csvText,
        mapping,
      });
      setResult(res);
      addToast(`Imported ${res.importedCount} records`, 'success');
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="container">
      <h1>Historical Data CSV Import</h1>
      <p style={{ color: 'var(--text-muted)' }}>
        Import labeled historical startup records (up to 1 MB / 5,000 total records). Imported records are tagged{' '}
        <span className="badge badge-healthy">source: imported</span>.
      </p>

      <div className="card" style={{ marginBottom: '1rem' }}>
        <label className="label" htmlFor="csv-file">Upload CSV File</label>
        <input id="csv-file" type="file" accept=".csv,text/csv" onChange={handleFile} />
        <label className="label" htmlFor="csv-paste" style={{ marginTop: '0.75rem' }}>Or Paste CSV Content</label>
        <textarea
          id="csv-paste"
          className="textarea mono"
          rows={5}
          value={csvText}
          onChange={(e) => loadCsvPreview(e.target.value)}
        />
      </div>

      {headers.length > 0 && (
        <div className="card" style={{ marginBottom: '1rem' }}>
          <h3>Column Mapping</h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '0.6rem' }}>
            {TARGET_FIELDS.map((field) => (
              <div key={field}>
                <label className="label" htmlFor={`map-${field}`}>{field}</label>
                <select
                  id={`map-${field}`}
                  className="select"
                  value={mapping[field] || ''}
                  onChange={(e) => setMapping({ ...mapping, [field]: e.target.value })}
                >
                  <option value="">-- unmapped --</option>
                  {headers.map((h) => (
                    <option key={h} value={h}>{h}</option>
                  ))}
                </select>
              </div>
            ))}
          </div>

          <h4 style={{ marginTop: '1rem' }}>Preview (first {previewRows.length} rows)</h4>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>{headers.map((h) => <th key={h}>{h}</th>)}</tr>
              </thead>
              <tbody>
                {previewRows.map((r, i) => (
                  <tr key={i}>{r.map((c, j) => <td key={j} className="mono">{c}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>

          <button
            type="button"
            className="btn btn-primary"
            style={{ marginTop: '0.8rem' }}
            disabled={busy}
            onClick={handleImport}
          >
            {busy ? 'Importing...' : 'Confirm & Import'}
          </button>
        </div>
      )}

      {result && (
        <div className="card">
          <h3>Import Summary</h3>
          <p className="mono">
            Imported: {result.importedCount} · Skipped: {result.skippedCount}
          </p>
          {result.errors?.length > 0 && (
            <ul>
              {result.errors.slice(0, 20).map((err, idx) => (
                <li key={idx} style={{ color: 'var(--terracotta)' }}>
                  Row {err.row}: {err.message}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </main>
  );
}
