import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { EmptyState, Skeleton } from '../../components/CommonUI';
import { formatINR } from '../../utils/chartHelpers';

const SECTORS = ['fintech', 'edtech', 'health', 'agri', 'saas', 'ecommerce', 'deeptech', 'climate', 'other'];

export default function OpportunitiesPage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const [opportunities, setOpportunities] = useState([]);
  const [applications, setApplications] = useState([]);
  const [recommendations, setRecommendations] = useState([]);
  const [myStartup, setMyStartup] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const [newOpp, setNewOpp] = useState({
    title: '',
    description: '',
    sector: '',
    minStageRank: 1,
    maxStageRank: 4,
    minAmountINR: 100000,
    maxAmountINR: 2000000,
    minScore: 0,
    opensAt: '2026-01-01',
    deadline: '2027-12-31',
    status: 'open',
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const oppRes = await api.get('/api/opportunities');
      setOpportunities(oppRes.items || []);

      if (user?.role === 'founder' || user?.role === 'admin') {
        const appRes = await api.get('/api/applications');
        setApplications(appRes.items || []);
      }

      if (user?.role === 'founder') {
        const stRes = await api.get('/api/startups');
        const st = (stRes.items || [])[0] || null;
        setMyStartup(st);
        if (st && ['accepted', 'graduated'].includes(st.status)) {
          const recRes = await api.get(`/api/startups/${st._id}/recommendations`);
          setRecommendations(recRes.recommendations || []);
        } else {
          setRecommendations([]);
        }
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCreateOpp = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post('/api/opportunities', {
        title: newOpp.title,
        description: newOpp.description,
        sector: newOpp.sector || null,
        minStageRank: Number(newOpp.minStageRank),
        maxStageRank: Number(newOpp.maxStageRank),
        minAmountINR: Number(newOpp.minAmountINR),
        maxAmountINR: Number(newOpp.maxAmountINR),
        minScore: Number(newOpp.minScore),
        opensAt: newOpp.opensAt,
        deadline: newOpp.deadline,
        status: newOpp.status,
      });
      addToast('Funding opportunity created', 'success');
      setNewOpp((p) => ({ ...p, title: '', description: '' }));
      await loadAll();
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleApply = async (opp) => {
    if (!myStartup) return;
    setBusy(true);
    try {
      const amount = Math.min(
        opp.maxAmountINR,
        Math.max(opp.minAmountINR, myStartup.fundingRequestedINR || opp.minAmountINR)
      );
      await api.post(`/api/opportunities/${opp._id}/applications`, {
        startupId: myStartup._id,
        amountRequestedINR: amount,
      });
      addToast('Funding application submitted', 'success');
      await loadAll();
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleWithdraw = async (appId) => {
    setBusy(true);
    try {
      await api.post(`/api/applications/${appId}/withdraw`);
      addToast('Application withdrawn', 'info');
      await loadAll();
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleAppStatus = async (appId, status) => {
    setBusy(true);
    try {
      await api.patch(`/api/applications/${appId}/status`, { status });
      addToast(`Application marked ${status}`, 'success');
      await loadAll();
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <main className="container"><Skeleton rows={6} /></main>;

  if (error) {
    return (
      <main className="container">
        <div className="card" role="alert">
          <h3>Unable to load opportunities</h3>
          <p style={{ color: 'var(--terracotta)' }}>{error}</p>
          <button type="button" className="btn" onClick={loadAll}>Retry</button>
        </div>
      </main>
    );
  }

  return (
    <main className="container">
      <h1>Funding opportunities</h1>
      <p style={{ color: 'var(--text-muted)', marginBottom: '20px' }}>
        Rule-based matching ranks eligible opportunities for accepted startups; humans decide every award.
      </p>

      {user?.role === 'founder' && recommendations.length > 0 && (
        <section className="card" style={{ marginBottom: '16px' }}>
          <h3>Recommended for {myStartup?.name}</h3>
          <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
            Rule-based match score (0–100), not a funding probability.
          </p>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Opportunity</th>
                  <th>Match score</th>
                  <th>Range</th>
                  <th>Deadline</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {recommendations.map(({ opportunity, matchScore }) => (
                  <tr key={opportunity._id}>
                    <td><strong>{opportunity.title}</strong></td>
                    <td className="mono">{matchScore} / 100</td>
                    <td className="mono">{formatINR(opportunity.minAmountINR)} – {formatINR(opportunity.maxAmountINR)}</td>
                    <td className="mono">{new Date(opportunity.deadline).toLocaleDateString()}</td>
                    <td>
                      <button type="button" className="btn btn-primary" disabled={busy} onClick={() => handleApply(opportunity)}>
                        Apply
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {user?.role === 'admin' && (
        <section className="card" style={{ marginBottom: '16px' }}>
          <h3>Create funding opportunity</h3>
          <form onSubmit={handleCreateOpp} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr', gap: '12px' }}>
              <div>
                <label className="label" htmlFor="opp-title">Title</label>
                <input id="opp-title" className="input" required minLength={3} value={newOpp.title} onChange={(e) => setNewOpp({ ...newOpp, title: e.target.value })} />
              </div>
              <div>
                <label className="label" htmlFor="opp-sector">Sector (optional)</label>
                <select id="opp-sector" className="select" value={newOpp.sector} onChange={(e) => setNewOpp({ ...newOpp, sector: e.target.value })}>
                  <option value="">Any sector</option>
                  {SECTORS.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="opp-status">Status</label>
                <select id="opp-status" className="select" value={newOpp.status} onChange={(e) => setNewOpp({ ...newOpp, status: e.target.value })}>
                  <option value="open">open</option>
                  <option value="draft">draft</option>
                  <option value="closed">closed</option>
                </select>
              </div>
            </div>
            <div>
              <label className="label" htmlFor="opp-desc">Description</label>
              <textarea id="opp-desc" className="textarea" rows={2} required minLength={10} value={newOpp.description} onChange={(e) => setNewOpp({ ...newOpp, description: e.target.value })} />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '12px' }}>
              <div>
                <label className="label" htmlFor="opp-min-amt">Min amount (INR)</label>
                <input id="opp-min-amt" type="number" className="input" value={newOpp.minAmountINR} onChange={(e) => setNewOpp({ ...newOpp, minAmountINR: e.target.value })} />
              </div>
              <div>
                <label className="label" htmlFor="opp-max-amt">Max amount (INR)</label>
                <input id="opp-max-amt" type="number" className="input" value={newOpp.maxAmountINR} onChange={(e) => setNewOpp({ ...newOpp, maxAmountINR: e.target.value })} />
              </div>
              <div>
                <label className="label" htmlFor="opp-open">Opens on</label>
                <input id="opp-open" type="date" className="input" value={newOpp.opensAt} onChange={(e) => setNewOpp({ ...newOpp, opensAt: e.target.value })} />
              </div>
              <div>
                <label className="label" htmlFor="opp-dead">Deadline</label>
                <input id="opp-dead" type="date" className="input" value={newOpp.deadline} onChange={(e) => setNewOpp({ ...newOpp, deadline: e.target.value })} />
              </div>
            </div>
            <button type="submit" className="btn btn-primary" style={{ alignSelf: 'flex-start' }} disabled={busy}>
              Publish opportunity
            </button>
          </form>
        </section>
      )}

      <section className="card" style={{ marginBottom: '16px' }}>
        <h3>All opportunities ({opportunities.length})</h3>
        {opportunities.length === 0 ? (
          <EmptyState title="No open opportunities" message="Administrators can publish funding opportunities here." />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Sector</th>
                  <th>Amount range</th>
                  <th>Status</th>
                  <th>Deadline</th>
                </tr>
              </thead>
              <tbody>
                {opportunities.map((o) => (
                  <tr key={o._id}>
                    <td>
                      <strong>{o.title}</strong>
                      <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>{o.description}</div>
                    </td>
                    <td>{o.sector || 'Any'}</td>
                    <td className="mono">{formatINR(o.minAmountINR)} – {formatINR(o.maxAmountINR)}</td>
                    <td><span className="badge">{o.status}</span></td>
                    <td className="mono">{new Date(o.deadline).toLocaleDateString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {(user?.role === 'founder' || user?.role === 'admin') && (
        <section className="card">
          <h3>Funding applications ({applications.length})</h3>
          {applications.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', margin: 0 }}>No funding applications yet.</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Startup</th>
                    <th>Opportunity</th>
                    <th>Requested</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {applications.map((a) => (
                    <tr key={a._id}>
                      <td>{a.startupId?.name || 'Startup'}</td>
                      <td>{a.opportunityId?.title || 'Opportunity'}</td>
                      <td className="mono">{formatINR(a.amountRequestedINR)}</td>
                      <td><span className="badge">{a.status}</span></td>
                      <td style={{ display: 'flex', gap: '8px' }}>
                        {user.role === 'founder' && ['submitted', 'under-review'].includes(a.status) && (
                          <button type="button" className="btn" disabled={busy} onClick={() => handleWithdraw(a._id)}>
                            Withdraw
                          </button>
                        )}
                        {user.role === 'admin' && a.status === 'submitted' && (
                          <button type="button" className="btn" disabled={busy} onClick={() => handleAppStatus(a._id, 'under-review')}>
                            Mark under review
                          </button>
                        )}
                        {user.role === 'admin' && a.status === 'under-review' && (
                          <>
                            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => handleAppStatus(a._id, 'accepted')}>
                              Accept
                            </button>
                            <button type="button" className="btn btn-danger" disabled={busy} onClick={() => handleAppStatus(a._id, 'declined')}>
                              Decline
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </main>
  );
}
