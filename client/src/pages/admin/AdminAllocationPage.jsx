import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import DataSourceBadge from '../../components/DataSourceBadge';
import { BarChart, MentorMatrix } from '../../charts/SvgCharts';
import Modal from '../../components/Modal';
import { formatINR } from '../../utils/chartHelpers';
import { Skeleton } from '../../components/CommonUI';

export default function AdminAllocationPage() {
  const { selectedCohortId, setSelectedCohortId } = useAuth();
  const { addToast } = useToast();
  const [plans, setPlans] = useState([]);
  const [activePlan, setActivePlan] = useState(null);
  const [compareId, setCompareId] = useState('');
  const [comparison, setComparison] = useState(null);
  const [approveOpen, setApproveOpen] = useState(false);
  const [approveReason, setApproveReason] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [scenario, setScenario] = useState({
    name: 'Strategic Plan',
    fundingINR: 9000000,
    mentorSlots: 14,
    seats: 30,
    labHours: 500,
    cloudCreditsINR: 2500000,
    reservePct: 10,
    minTrancheINR: 100000,
  });

  const loadPlans = useCallback(async () => {
    let cohortId = selectedCohortId;
    if (!cohortId) {
      try {
        const cRes = await api.get('/api/cohorts');
        const first = (cRes.cohorts || [])[0];
        if (first) {
          cohortId = first._id;
          setSelectedCohortId(cohortId);
        }
      } catch {
        // ignore
      }
    }
    if (!cohortId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await api.get(`/api/cohorts/${cohortId}/plans`);
      const list = res.plans || [];
      setPlans(list);
      if (list.length > 0) {
        setActivePlan(list[0]);
      } else {
        setActivePlan(null);
      }
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [selectedCohortId, setSelectedCohortId, addToast]);

  useEffect(() => {
    loadPlans();
  }, [loadPlans]);

  const handleRunScenario = async (e) => {
    e.preventDefault();
    if (!selectedCohortId) return;
    setBusy(true);
    try {
      const res = await api.post(`/api/cohorts/${selectedCohortId}/plans`, {
        name: scenario.name,
        fundingINR: Number(scenario.fundingINR),
        mentorSlots: Number(scenario.mentorSlots),
        seats: Number(scenario.seats),
        labHours: Number(scenario.labHours),
        cloudCreditsINR: Number(scenario.cloudCreditsINR),
        reservePct: Number(scenario.reservePct),
        minTrancheINR: Number(scenario.minTrancheINR),
      });
      addToast('Allocation scenario computed and saved as draft', 'success');
      setActivePlan(res.plan);
      await loadPlans();
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCompare = async () => {
    if (!activePlan || !compareId) return;
    try {
      const res = await api.post(`/api/plans/compare?a=${activePlan._id}&b=${compareId}`);
      setComparison(res.comparison);
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleApprove = async (e) => {
    e.preventDefault();
    if (!activePlan) return;
    setBusy(true);
    try {
      const res = await api.post(`/api/plans/${activePlan._id}/approve`, {
        reason: approveReason.trim(),
      });
      setActivePlan(res.plan);
      setApproveOpen(false);
      setApproveReason('');
      addToast('Allocation plan approved', 'success');
      await loadPlans();
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleExportCsv = async () => {
    if (!activePlan) return;
    const csv = await api.get(`/api/plans/${activePlan._id}/export?format=csv`);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `plan-${activePlan._id}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) return <main className="container"><Skeleton rows={6} /></main>;

  return (
    <main className="container">
      <h1>Strategic Resource Allocation Planner</h1>

      <div className="grid-12" style={{ marginBottom: '1.25rem' }}>
        <div className="col-5 card">
          <h3>Run Optimization Scenario</h3>
          <form onSubmit={handleRunScenario} style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
            <div>
              <label className="label" htmlFor="sc-name">Scenario Name</label>
              <input id="sc-name" className="input" value={scenario.name} onChange={(e) => setScenario({ ...scenario, name: e.target.value })} />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
              <div>
                <label className="label" htmlFor="sc-fund">Funding (INR)</label>
                <input id="sc-fund" type="number" className="input" value={scenario.fundingINR} onChange={(e) => setScenario({ ...scenario, fundingINR: e.target.value })} />
              </div>
              <div>
                <label className="label" htmlFor="sc-res">Reserve (%)</label>
                <input id="sc-res" type="number" className="input" value={scenario.reservePct} onChange={(e) => setScenario({ ...scenario, reservePct: e.target.value })} />
              </div>
              <div>
                <label className="label" htmlFor="sc-tranche">Min Tranche (INR)</label>
                <input id="sc-tranche" type="number" className="input" value={scenario.minTrancheINR} onChange={(e) => setScenario({ ...scenario, minTrancheINR: e.target.value })} />
              </div>
              <div>
                <label className="label" htmlFor="sc-mentors">Mentor Slots</label>
                <input id="sc-mentors" type="number" className="input" value={scenario.mentorSlots} onChange={(e) => setScenario({ ...scenario, mentorSlots: e.target.value })} />
              </div>
              <div>
                <label className="label" htmlFor="sc-seats">Seats</label>
                <input id="sc-seats" type="number" className="input" value={scenario.seats} onChange={(e) => setScenario({ ...scenario, seats: e.target.value })} />
              </div>
              <div>
                <label className="label" htmlFor="sc-lab">Lab Hours</label>
                <input id="sc-lab" type="number" className="input" value={scenario.labHours} onChange={(e) => setScenario({ ...scenario, labHours: e.target.value })} />
              </div>
            </div>
            <div>
              <label className="label" htmlFor="sc-cloud">Cloud Credits (INR)</label>
              <input id="sc-cloud" type="number" className="input" value={scenario.cloudCreditsINR} onChange={(e) => setScenario({ ...scenario, cloudCreditsINR: e.target.value })} />
            </div>
            <button type="submit" className="btn btn-primary" disabled={busy || !selectedCohortId}>
              {busy ? 'Optimizing...' : 'Run Optimization'}
            </button>
          </form>
        </div>

        <div className="col-7 card">
          <h3>Saved Plans ({plans.length})</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', marginBottom: '0.75rem' }}>
            {plans.map((p) => (
              <button
                key={p._id}
                type="button"
                className={`btn ${activePlan?._id === p._id ? 'btn-primary' : ''}`}
                style={{ justifyContent: 'space-between' }}
                onClick={() => setActivePlan(p)}
              >
                <span>{p.name}</span>
                <span className="mono">{p.status} · EV {p.result?.summary?.totalExpectedValue}</span>
              </button>
            ))}
          </div>

          {plans.length >= 2 && activePlan && (
            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
              <select className="select" style={{ width: 'auto' }} value={compareId} onChange={(e) => setCompareId(e.target.value)}>
                <option value="">Compare with...</option>
                {plans.filter((p) => p._id !== activePlan._id).map((p) => (
                  <option key={p._id} value={p._id}>{p.name}</option>
                ))}
              </select>
              <button type="button" className="btn" onClick={handleCompare} disabled={!compareId}>
                Compare Scenarios
              </button>
            </div>
          )}

          {comparison && (
            <div style={{ marginTop: '0.75rem', padding: '0.65rem', background: 'var(--surface-alt)', borderRadius: '5px' }}>
              <strong>Comparison Delta (B − A):</strong>{' '}
              <span className="mono">
                EV {comparison.summaryDelta.expectedValueDelta} · Funding {formatINR(comparison.summaryDelta.fundingDeltaINR)} ·
                Seats {comparison.summaryDelta.seatsDelta}
              </span>
            </div>
          )}
        </div>
      </div>

      {activePlan && (
        <section>
          <div className="card" style={{ marginBottom: '1rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center' }}>
              <div>
                <h3>{activePlan.name} ({activePlan.status})</h3>
                <DataSourceBadge dataSource={activePlan.dataSource} disclaimer={activePlan.disclaimer} />
              </div>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button type="button" className="btn" onClick={handleExportCsv}>Export CSV</button>
                {activePlan.status === 'draft' && (
                  <button type="button" className="btn btn-primary" onClick={() => setApproveOpen(true)}>
                    Approve Plan
                  </button>
                )}
              </div>
            </div>

            <div className="mono" style={{ marginTop: '0.75rem', fontSize: '0.88rem' }}>
              Used Funding: {formatINR(activePlan.result.summary.used.fundingINR)} · Unused:{' '}
              {formatINR(activePlan.result.summary.unused.fundingINR)} · Reserve:{' '}
              {formatINR(activePlan.result.summary.unused.reserveINR)} · Expected Value:{' '}
              <strong>{activePlan.result.summary.totalExpectedValue}</strong>
            </div>
          </div>

          <div className="grid-12" style={{ marginBottom: '1rem' }}>
            <div className="col-4">
              <BarChart
                title="Optimization vs Baselines (Expected Value)"
                items={[
                  { label: 'Optimized (Knapsack)', value: activePlan.result.summary.totalExpectedValue, tone: 'positive' },
                  { label: `Greedy (${activePlan.baselines.improvementVsGreedyPct >= 0 ? '+' : ''}${activePlan.baselines.improvementVsGreedyPct}% gain)`, value: activePlan.baselines.greedyValuePerRupee.totalValue, tone: 'watch' },
                  { label: `Equal Split (${activePlan.baselines.improvementVsEqualPct >= 0 ? '+' : ''}${activePlan.baselines.improvementVsEqualPct}% gain)`, value: activePlan.baselines.equalSplit.totalValue, tone: 'watch' },
                ]}
              />
            </div>
            <div className="col-4">
              <BarChart
                title="Resource Utilization (%)"
                items={[
                  {
                    label: 'Funding',
                    value: Math.round(((activePlan.result.summary.used?.fundingINR || 0) / Math.max(1, (activePlan.result.summary.used?.fundingINR || 0) + (activePlan.result.summary.unused?.fundingINR || 0) + (activePlan.result.summary.unused?.reserveINR || 0))) * 100),
                    tone: 'positive',
                  },
                  {
                    label: 'Seats',
                    value: Math.round(((activePlan.result.summary.used?.seats || 0) / Math.max(1, (activePlan.result.summary.used?.seats || 0) + (activePlan.result.summary.unused?.seats || 0))) * 100),
                    tone: 'watch',
                  },
                  {
                    label: 'Lab Hours',
                    value: Math.round(((activePlan.result.summary.used?.labHours || 0) / Math.max(1, (activePlan.result.summary.used?.labHours || 0) + (activePlan.result.summary.unused?.labHours || 0))) * 100),
                    tone: 'positive',
                  },
                  {
                    label: 'Cloud Credits',
                    value: Math.round(((activePlan.result.summary.used?.cloudCreditsINR || 0) / Math.max(1, (activePlan.result.summary.used?.cloudCreditsINR || 0) + (activePlan.result.summary.unused?.cloudCreditsINR || 0))) * 100),
                    tone: 'watch',
                  },
                ]}
                valueFormatter={(v) => `${v}%`}
              />
            </div>
            <div className="col-4">
              <MentorMatrix
                assignments={activePlan.result.mentorAssignments}
                startupsById={Object.fromEntries(activePlan.result.perStartup.map((s) => [s.startupId, s]))}
              />
            </div>
          </div>

          <div className="card table-wrap">
            <h3>Per-Startup Allocation & Explanations</h3>
            <table>
              <thead>
                <tr>
                  <th>Startup</th>
                  <th>Tier</th>
                  <th>Funding</th>
                  <th>Seats</th>
                  <th>Lab Hrs</th>
                  <th>Cloud Credits</th>
                  <th>Explanation</th>
                </tr>
              </thead>
              <tbody>
                {activePlan.result.perStartup.map((row) => (
                  <tr key={row.startupId}>
                    <td><strong>{row.name}</strong></td>
                    <td><span className="badge">{row.fundingTier}</span></td>
                    <td className="mono">{formatINR(row.fundingINR)}</td>
                    <td className="mono">{row.seats}</td>
                    <td className="mono">{row.labHours}</td>
                    <td className="mono">{formatINR(row.cloudCreditsINR)}</td>
                    <td style={{ fontSize: '0.82rem' }}>{row.explanation}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <Modal open={approveOpen} title="Approve Allocation Plan" onClose={() => setApproveOpen(false)}>
        <form onSubmit={handleApprove} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', margin: 0 }}>
            Approving this plan supersedes any previously approved plan for this cohort and makes it immutable.
          </p>
          <label className="label" htmlFor="app-reason">Approval Reason (10–500 chars)</label>
          <textarea
            id="app-reason"
            className="textarea"
            rows={3}
            required
            minLength={10}
            maxLength={500}
            value={approveReason}
            onChange={(e) => setApproveReason(e.target.value)}
          />
          <button type="submit" className="btn btn-primary" disabled={busy}>
            Confirm Approval
          </button>
        </form>
      </Modal>
    </main>
  );
}
