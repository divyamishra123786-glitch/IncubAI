import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import GrowthRings from '../../components/GrowthRings';
import DocumentPanel from '../../components/DocumentPanel';
import { EmptyState, Skeleton } from '../../components/CommonUI';
import Modal from '../../components/Modal';
import { ForecastFanChart, LineTrendChart } from '../../charts/SvgCharts';
import { formatINR } from '../../utils/chartHelpers';

export default function FounderStartupPage() {
  const { addToast } = useToast();
  const [startup, setStartup] = useState(null);
  const [kpis, setKpis] = useState([]);
  const [forecast, setForecast] = useState(null);
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(true);
  const [editKpi, setEditKpi] = useState(null);
  const [kpiForm, setKpiForm] = useState({
    month: '2026-12',
    revenueINR: 0,
    burnINR: 100000,
    cashINR: 1000000,
    customers: 0,
    milestonesDone: 0,
    milestonesPlanned: 3,
    mentorSessions: 1,
    note: '',
  });
  const [busy, setBusy] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/api/startups');
      const s = (res.items || [])[0] || null;
      setStartup(s);
      if (s) {
        const [kRes, hRes] = await Promise.all([
          api.get(`/api/startups/${s._id}/kpis`),
          api.get(`/api/startups/${s._id}/health`),
        ]);
        setKpis(kRes.kpis || []);
        setHealth(hRes.health || null);
        if ((kRes.kpis || []).length >= 3) {
          const fRes = await api.get(`/api/startups/${s._id}/forecast`);
          setForecast(fRes.forecast);
        } else {
          setForecast(null);
        }
      }
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSubmitKpi = async (e) => {
    e.preventDefault();
    if (!startup) return;
    setBusy(true);
    try {
      await api.post(`/api/startups/${startup._id}/kpis`, {
        month: kpiForm.month,
        revenueINR: Number(kpiForm.revenueINR),
        burnINR: Number(kpiForm.burnINR),
        cashINR: Number(kpiForm.cashINR),
        customers: Number(kpiForm.customers),
        milestonesDone: Number(kpiForm.milestonesDone),
        milestonesPlanned: Number(kpiForm.milestonesPlanned),
        mentorSessions: Number(kpiForm.mentorSessions),
        note: kpiForm.note,
      });
      addToast('Monthly KPI saved', 'success');
      await loadData();
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateKpi = async (e) => {
    e.preventDefault();
    if (!startup || !editKpi) return;
    setBusy(true);
    try {
      await api.patch(`/api/startups/${startup._id}/kpis/${editKpi._id}`, {
        revenueINR: Number(editKpi.revenueINR),
        burnINR: Number(editKpi.burnINR),
        cashINR: Number(editKpi.cashINR),
        customers: Number(editKpi.customers),
        milestonesDone: Number(editKpi.milestonesDone),
        milestonesPlanned: Number(editKpi.milestonesPlanned),
        mentorSessions: Number(editKpi.mentorSessions),
      });
      addToast('KPI updated', 'success');
      setEditKpi(null);
      await loadData();
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const kpiPerformanceData = kpis.map((k) => ({
    month: k.month,
    milestonePct: k.milestonesPlanned > 0 ? Math.round((k.milestonesDone / k.milestonesPlanned) * 100) : 0,
  }));

  if (loading) return <main className="container"><Skeleton rows={6} /></main>;

  if (!startup) {
    return (
      <main className="container">
        <EmptyState
          title="No startup application yet"
          message="Create and submit your startup application to begin tracking monthly KPIs."
          action={<Link to="/founder/apply" className="btn btn-primary">Start Application</Link>}
        />
      </main>
    );
  }

  return (
    <main className="container">
      <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <GrowthRings
            name={startup.name}
            kpis={kpis}
            healthCategory={health?.category || 'watch'}
            size={76}
            showLabel
          />
          <div>
            <h1 style={{ marginBottom: '0.2rem' }}>{startup.name}</h1>
            <p style={{ margin: 0, color: 'var(--text-muted)' }}>
              {startup.sector} · {startup.stage} · Status: <strong>{startup.status}</strong>
            </p>
            {startup.decision?.reason && (
              <p style={{ margin: '0.35rem 0 0', fontSize: '0.88rem' }}>
                <strong>Admin Feedback:</strong> {startup.decision.reason}
              </p>
            )}
          </div>
        </div>
        {startup.status === 'draft' && (
          <Link to="/founder/apply" className="btn btn-primary">Continue Draft</Link>
        )}
      </div>

      <div className="grid-12" style={{ marginBottom: '1rem' }}>
        <div className="col-4">
          <LineTrendChart title="Monthly Revenue Trend" data={kpis} xKey="month" yKey="revenueINR" />
        </div>
        <div className="col-4">
          <LineTrendChart
            title="Customer Growth"
            data={kpis}
            xKey="month"
            yKey="customers"
            formatY={(v) => String(Math.round(v))}
            color="var(--river)"
          />
        </div>
        <div className="col-4">
          <LineTrendChart
            title="KPI Performance (Milestones %)"
            data={kpiPerformanceData}
            xKey="month"
            yKey="milestonePct"
            formatY={(v) => `${Math.round(v)}%`}
            color="var(--forest)"
          />
        </div>
      </div>

      {forecast && (
        <div style={{ marginBottom: '1rem' }}>
          <div className="card" style={{ marginBottom: '0.75rem' }}>
            <h3>Runway Forecast Summary</h3>
            <p className="mono" style={{ margin: 0 }}>
              P10: {forecast.runwayP10} mo · P50 (Median): {forecast.runwayP50} mo · P90: {forecast.runwayP90} mo ·
              6-mo Survival: {Math.round(forecast.probSurvive6Months * 100)}%
            </p>
          </div>
          <ForecastFanChart monthlyBands={forecast.monthlyBands} />
        </div>
      )}

      <div className="grid-12">
        <div className="col-5 card">
          <h3>Submit Monthly KPI</h3>
          <form onSubmit={handleSubmitKpi} style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
            <div>
              <label className="label" htmlFor="kpi-month">Month (YYYY-MM)</label>
              <input id="kpi-month" className="input mono" required value={kpiForm.month} onChange={(e) => setKpiForm({ ...kpiForm, month: e.target.value })} />
            </div>
            <div>
              <label className="label" htmlFor="kpi-rev">Revenue (INR)</label>
              <input id="kpi-rev" type="number" min={0} className="input" required value={kpiForm.revenueINR} onChange={(e) => setKpiForm({ ...kpiForm, revenueINR: e.target.value })} />
            </div>
            <div>
              <label className="label" htmlFor="kpi-burn">Burn (INR)</label>
              <input id="kpi-burn" type="number" min={0} className="input" required value={kpiForm.burnINR} onChange={(e) => setKpiForm({ ...kpiForm, burnINR: e.target.value })} />
            </div>
            <div>
              <label className="label" htmlFor="kpi-cash">Cash on Hand (INR)</label>
              <input id="kpi-cash" type="number" min={0} className="input" required value={kpiForm.cashINR} onChange={(e) => setKpiForm({ ...kpiForm, cashINR: e.target.value })} />
            </div>
            <div>
              <label className="label" htmlFor="kpi-cust">Customers</label>
              <input id="kpi-cust" type="number" min={0} className="input" required value={kpiForm.customers} onChange={(e) => setKpiForm({ ...kpiForm, customers: e.target.value })} />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.5rem' }}>
              <div>
                <label className="label" htmlFor="kpi-mdone">Done</label>
                <input id="kpi-mdone" type="number" min={0} className="input" value={kpiForm.milestonesDone} onChange={(e) => setKpiForm({ ...kpiForm, milestonesDone: e.target.value })} />
              </div>
              <div>
                <label className="label" htmlFor="kpi-mplan">Planned</label>
                <input id="kpi-mplan" type="number" min={0} className="input" value={kpiForm.milestonesPlanned} onChange={(e) => setKpiForm({ ...kpiForm, milestonesPlanned: e.target.value })} />
              </div>
              <div>
                <label className="label" htmlFor="kpi-msess">Sessions</label>
                <input id="kpi-msess" type="number" min={0} className="input" value={kpiForm.mentorSessions} onChange={(e) => setKpiForm({ ...kpiForm, mentorSessions: e.target.value })} />
              </div>
            </div>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? 'Saving...' : 'Submit KPI'}
            </button>
          </form>
        </div>

        <div className="col-7 card table-wrap">
          <h3>KPI History</h3>
          {kpis.length === 0 ? (
            <p style={{ color: 'var(--text-muted)' }}>No monthly KPIs submitted yet.</p>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Month</th>
                  <th>Revenue</th>
                  <th>Burn</th>
                  <th>Cash</th>
                  <th>Customers</th>
                  <th>Milestones</th>
                  <th>Edit</th>
                </tr>
              </thead>
              <tbody>
                {kpis.map((k) => {
                  const within7Days = Date.now() - new Date(k.createdAt).getTime() <= 7 * 86400 * 1000;
                  return (
                    <tr key={k._id}>
                      <td className="mono">{k.month}</td>
                      <td className="mono">{formatINR(k.revenueINR)}</td>
                      <td className="mono">{formatINR(k.burnINR)}</td>
                      <td className="mono">{formatINR(k.cashINR)}</td>
                      <td className="mono">{k.customers}</td>
                      <td className="mono">{k.milestonesDone}/{k.milestonesPlanned}</td>
                      <td>
                        {within7Days ? (
                          <button type="button" className="btn" style={{ padding: '0.2rem 0.5rem', fontSize: '0.78rem' }} onClick={() => setEditKpi({ ...k })}>
                            Edit
                          </button>
                        ) : (
                          <span className="mono" style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Locked</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <div style={{ marginTop: '16px' }}>
        <DocumentPanel startupId={startup._id} canEdit={startup.status === 'draft'} />
      </div>

      <Modal open={Boolean(editKpi)} title={`Edit KPI (${editKpi?.month || ''})`} onClose={() => setEditKpi(null)}>
        {editKpi && (
          <form onSubmit={handleUpdateKpi} style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
            <div>
              <label className="label" htmlFor="ek-rev">Revenue (INR)</label>
              <input id="ek-rev" type="number" min={0} className="input" value={editKpi.revenueINR} onChange={(e) => setEditKpi({ ...editKpi, revenueINR: e.target.value })} />
            </div>
            <div>
              <label className="label" htmlFor="ek-burn">Burn (INR)</label>
              <input id="ek-burn" type="number" min={0} className="input" value={editKpi.burnINR} onChange={(e) => setEditKpi({ ...editKpi, burnINR: e.target.value })} />
            </div>
            <div>
              <label className="label" htmlFor="ek-cash">Cash (INR)</label>
              <input id="ek-cash" type="number" min={0} className="input" value={editKpi.cashINR} onChange={(e) => setEditKpi({ ...editKpi, cashINR: e.target.value })} />
            </div>
            <div>
              <label className="label" htmlFor="ek-cust">Customers</label>
              <input id="ek-cust" type="number" min={0} className="input" value={editKpi.customers} onChange={(e) => setEditKpi({ ...editKpi, customers: e.target.value })} />
            </div>
            <button type="submit" className="btn btn-primary" disabled={busy}>Save KPI Changes</button>
          </form>
        )}
      </Modal>
    </main>
  );
}
