import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import GrowthRings from '../../components/GrowthRings';
import { EmptyState, Skeleton } from '../../components/CommonUI';
import { formatINR } from '../../utils/chartHelpers';

export default function AdminApplicationsPage() {
  const { selectedCohortId } = useAuth();
  const { addToast } = useToast();
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [sector, setSector] = useState('');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '15', sort });
      if (selectedCohortId) params.set('cohortId', selectedCohortId);
      if (search.trim()) params.set('search', search.trim());
      if (status) params.set('status', status);
      if (sector) params.set('sector', sector);

      const res = await api.get(`/api/startups?${params.toString()}`);
      setItems(res.items || []);
      setPagination(res.pagination || { page: 1, pages: 1, total: 0 });
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [selectedCohortId, search, status, sector, sort, page, addToast]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <main className="container">
      <h1>Startup Applications</h1>
      <div className="card" style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
        <input
          data-search-input="true"
          aria-label="Search startups"
          placeholder="Search name or tagline (press /)"
          className="input"
          style={{ flex: '1 1 220px' }}
          value={search}
          onChange={(e) => {
            setPage(1);
            setSearch(e.target.value);
          }}
        />
        <select aria-label="Filter by status" className="select" style={{ width: 'auto' }} value={status} onChange={(e) => { setPage(1); setStatus(e.target.value); }}>
          <option value="">All statuses</option>
          <option value="submitted">submitted</option>
          <option value="in-review">in-review</option>
          <option value="accepted">accepted</option>
          <option value="waitlisted">waitlisted</option>
          <option value="rejected">rejected</option>
        </select>
        <select aria-label="Filter by sector" className="select" style={{ width: 'auto' }} value={sector} onChange={(e) => { setPage(1); setSector(e.target.value); }}>
          <option value="">All sectors</option>
          <option value="fintech">fintech</option>
          <option value="saas">saas</option>
          <option value="health">health</option>
          <option value="agri">agri</option>
          <option value="edtech">edtech</option>
          <option value="climate">climate</option>
          <option value="deeptech">deeptech</option>
          <option value="ecommerce">ecommerce</option>
        </select>
        <select aria-label="Sort startups" className="select" style={{ width: 'auto' }} value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="newest">Newest</option>
          <option value="revenue">Highest Revenue</option>
          <option value="name">Name (A-Z)</option>
        </select>
      </div>

      {loading ? (
        <Skeleton rows={6} />
      ) : items.length === 0 ? (
        <EmptyState title="No matching startups" message="Adjust filters or select another cohort." />
      ) : (
        <div className="card table-wrap">
          <table>
            <thead>
              <tr>
                <th>Identity</th>
                <th>Startup</th>
                <th>Sector / Stage</th>
                <th>Status</th>
                <th>Revenue</th>
                <th>Funding Req</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {items.map((s) => (
                <tr key={s._id}>
                  <td>
                    <GrowthRings
                      name={s.name}
                      kpis={[{ month: 'curr', revenueINR: s.monthlyRevenueINR }]}
                      healthCategory={s.status === 'accepted' ? 'healthy' : s.status === 'rejected' ? 'at-risk' : 'watch'}
                      size={40}
                    />
                  </td>
                  <td>
                    <strong>{s.name}</strong>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{s.tagline}</div>
                  </td>
                  <td>{s.sector} · {s.stage}</td>
                  <td><span className="badge">{s.status}</span></td>
                  <td className="mono">{formatINR(s.monthlyRevenueINR)}</td>
                  <td className="mono">{formatINR(s.fundingRequestedINR)}</td>
                  <td>
                    <Link to={`/admin/startups/${s._id}`} className="btn">
                      Review
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.75rem' }}>
            <span className="mono" style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              Page {pagination.page} of {pagination.pages} ({pagination.total} total)
            </span>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button type="button" className="btn" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                Prev
              </button>
              <button type="button" className="btn" disabled={page >= pagination.pages} onClick={() => setPage((p) => p + 1)}>
                Next
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
