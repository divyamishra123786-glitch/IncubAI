import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { Skeleton } from '../../components/CommonUI';

export default function AdminAuditPage() {
  const { addToast } = useToast();
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [actionFilter, setActionFilter] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '20' });
      if (actionFilter.trim()) params.set('action', actionFilter.trim());
      const res = await api.get(`/api/audit?${params.toString()}`);
      setItems(res.items || []);
      setPagination(res.pagination || { page: 1, pages: 1, total: 0 });
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [actionFilter, page, addToast]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <main className="container">
      <h1>Append-Only Audit Log</h1>
      <div className="card" style={{ marginBottom: '1rem', display: 'flex', gap: '0.6rem' }}>
        <input
          data-search-input="true"
          className="input"
          placeholder="Filter by exact action (e.g. startup.decision.accept)"
          value={actionFilter}
          onChange={(e) => {
            setPage(1);
            setActionFilter(e.target.value);
          }}
        />
      </div>

      {loading ? (
        <Skeleton rows={6} />
      ) : (
        <div className="card table-wrap">
          <table>
            <thead>
              <tr>
                <th>Timestamp</th>
                <th>Actor</th>
                <th>Action</th>
                <th>Target</th>
                <th>Summary</th>
                <th>Reason</th>
              </tr>
            </thead>
            <tbody>
              {items.map((row) => (
                <tr key={row._id}>
                  <td className="mono" style={{ fontSize: '0.8rem' }}>
                    {new Date(row.at).toLocaleString()}
                  </td>
                  <td>{row.actorId?.name || row.role} ({row.role})</td>
                  <td className="mono">{row.action}</td>
                  <td className="mono">{row.targetType}</td>
                  <td>{row.summary}</td>
                  <td>{row.reason || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '0.75rem' }}>
            <span className="mono" style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              Page {pagination.page} of {pagination.pages} ({pagination.total} entries)
            </span>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button type="button" className="btn" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Prev</button>
              <button type="button" className="btn" disabled={page >= pagination.pages} onClick={() => setPage((p) => p + 1)}>Next</button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
