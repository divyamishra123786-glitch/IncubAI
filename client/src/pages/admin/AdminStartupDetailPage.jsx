import React, { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import GrowthRings from '../../components/GrowthRings';
import DocumentPanel from '../../components/DocumentPanel';
import DataSourceBadge from '../../components/DataSourceBadge';
import { BarChart, ForecastFanChart, LineTrendChart } from '../../charts/SvgCharts';
import { Skeleton } from '../../components/CommonUI';

export default function AdminStartupDetailPage() {
  const { id } = useParams();
  const { addToast } = useToast();
  const [startup, setStartup] = useState(null);
  const [prediction, setPrediction] = useState(null);
  const [health, setHealth] = useState(null);
  const [kpis, setKpis] = useState([]);
  const [forecast, setForecast] = useState(null);
  const [evalAgg, setEvalAgg] = useState(null);
  const [mentors, setMentors] = useState([]);
  const [selectedReviewers, setSelectedReviewers] = useState([]);
  const [narrative, setNarrative] = useState(null);
  const [outcome, setOutcome] = useState('accept');
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [sRes, kRes, hRes, eRes] = await Promise.all([
        api.get(`/api/startups/${id}`),
        api.get(`/api/startups/${id}/kpis`),
        api.get(`/api/startups/${id}/health`),
        api.get(`/api/startups/${id}/evaluations`),
      ]);
      setStartup(sRes.startup);
      setSelectedReviewers((sRes.startup?.reviewerIds || []).map(String));
      setKpis(kRes.kpis || []);
      setHealth(hRes.health);
      setEvalAgg(eRes.aggregate);

      api.get('/api/admin/mentors').then((m) => setMentors(m.mentors || [])).catch(() => {});
      api.get(`/api/startups/${id}/prediction`).then(setPrediction).catch(() => setPrediction(null));
      if ((kRes.kpis || []).length >= 3) {
        api.get(`/api/startups/${id}/forecast`).then((r) => setForecast(r.forecast)).catch(() => {});
      }
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [id, addToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleDecision = async (e) => {
    e.preventDefault();
    if (reason.trim().length < 10) {
      addToast('Decision reason must be at least 10 characters', 'error');
      return;
    }
    setBusy(true);
    try {
      await api.post(`/api/startups/${id}/decision`, { outcome, reason: reason.trim() });
      addToast(`Startup marked ${outcome}`, 'success');
      setReason('');
      await loadAll();
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateNarrative = async () => {
    setBusy(true);
    try {
      const res = await api.post(`/api/startups/${id}/narrative`);
      setNarrative(res.narrative);
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleAssignReviewers = async () => {
    if (selectedReviewers.length === 0) {
      addToast('Select at least one mentor reviewer', 'error');
      return;
    }
    setBusy(true);
    try {
      await api.post(`/api/startups/${id}/reviewers`, { reviewerIds: selectedReviewers });
      addToast('Mentor reviewers assigned', 'success');
      await loadAll();
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <main className="container"><Skeleton rows={8} /></main>;
  if (!startup) return <main className="container"><p>Startup not found.</p></main>;

  return (
    <main className="container">
      <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <GrowthRings name={startup.name} kpis={kpis} healthCategory={health?.category || 'watch'} size={80} showLabel />
          <div>
            <h1>{startup.name}</h1>
            <p style={{ margin: 0, color: 'var(--text-muted)' }}>
              {startup.sector} · {startup.stage} · Status: <strong>{startup.status}</strong>
            </p>
            <p style={{ margin: '0.25rem 0 0' }}>{startup.tagline}</p>
          </div>
        </div>
        <button type="button" className="btn" onClick={handleGenerateNarrative} disabled={busy}>
          Generate AI Summary
        </button>
      </div>

      {narrative && (
        <div className="card" style={{ marginBottom: '1rem' }}>
          <h3>Executive Summary ({narrative.provider})</h3>
          <p>{narrative.summary}</p>
        </div>
      )}

      <div className="grid-12" style={{ marginBottom: '1rem' }}>
        <div className="col-6 card">
          <h3>AI Success Prediction</h3>
          {prediction ? (
            <>
              <div className="mono" style={{ fontSize: '1.8rem', fontWeight: 700, color: 'var(--forest)' }}>
                {Math.round(prediction.probability * 100)}%
              </div>
              <DataSourceBadge dataSource={prediction.dataSource} disclaimer={prediction.disclaimer} />
              <div style={{ marginTop: '0.75rem' }}>
                <strong>Helpful Factors</strong>
                <ul>{prediction.topHelpful.map((f) => <li key={f.name}>{f.text}</li>)}</ul>
                <strong>Risk / Harmful Factors</strong>
                <ul>{prediction.topHarmful.map((f) => <li key={f.name}>{f.text}</li>)}</ul>
              </div>
            </>
          ) : (
            <p style={{ color: 'var(--text-muted)' }}>No active model trained yet.</p>
          )}
        </div>

        <div className="col-6 card">
          <h3>Health Score & Early Warnings</h3>
          {health && (
            <>
              <div className="mono" style={{ fontSize: '1.8rem', fontWeight: 700 }}>
                {health.score} / 100 <span style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>(Confidence {Math.round(health.confidence * 100)}%)</span>
              </div>
              {health.flags.length === 0 ? (
                <p style={{ color: 'var(--forest)' }}>No early-warning flags triggered.</p>
              ) : (
                <ul>
                  {health.flags.map((fl) => (
                    <li key={fl.code} style={{ color: 'var(--terracotta)' }}>
                      <strong>{fl.code}:</strong> {fl.reason}
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}

          {evalAgg && (
            <div style={{ marginTop: '0.75rem', borderTop: '1px solid var(--border)', paddingTop: '0.6rem' }}>
              <strong>Mentor Evaluations ({evalAgg.count}):</strong>{' '}
              <span className="mono">{evalAgg.overallAverage ?? 'N/A'} / 5</span>
              {evalAgg.disagreement && (
                <span className="badge badge-risk" style={{ marginLeft: '0.5rem' }}>
                  Disagreement on {evalAgg.disagreedCriteria.join(', ')}
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {health?.breakdown && (
        <div style={{ marginBottom: '1rem' }}>
          <BarChart
            title="Health Score Breakdown"
            items={[
              { label: `Model Probability (max ${health.breakdown.modelProbability.max})`, value: health.breakdown.modelProbability.score ?? 0, tone: 'positive' },
              { label: `Runway (max ${health.breakdown.runway.max})`, value: health.breakdown.runway.score ?? 0, tone: 'watch' },
              { label: `KPI Trend (max ${health.breakdown.kpiTrend.max})`, value: health.breakdown.kpiTrend.score ?? 0, tone: 'positive' },
              { label: `Milestones (max ${health.breakdown.milestoneCompletion.max})`, value: health.breakdown.milestoneCompletion.score ?? 0, tone: 'watch' },
              { label: `Mentor Engagement (max ${health.breakdown.mentorEngagement.max})`, value: health.breakdown.mentorEngagement.score ?? 0, tone: 'positive' },
            ]}
          />
        </div>
      )}

      {prediction && (
        <div style={{ marginBottom: '1rem' }}>
          <BarChart
            title="Log-Odds Feature Contributions"
            items={prediction.contributions
              .slice()
              .sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution))
              .slice(0, 8)
              .map((c) => ({
                label: `${c.label} (${c.displayValue})`,
                value: Number(c.contribution.toFixed(3)),
                tone: c.contribution >= 0 ? 'positive' : 'negative',
              }))}
            valueFormatter={(v) => (v >= 0 ? `+${v}` : String(v))}
          />
        </div>
      )}

      <div className="grid-12" style={{ marginBottom: '1rem' }}>
        <div className="col-6">
          <LineTrendChart title="Monthly Revenue" data={kpis} xKey="month" yKey="revenueINR" />
        </div>
        <div className="col-6">
          <ForecastFanChart monthlyBands={forecast?.monthlyBands || []} />
        </div>
      </div>

      <div className="grid-12">
        <div className="col-7 card">
          <h3>Human Decision Panel</h3>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
            AI provides recommendations only. Accepting, waitlisting, or rejecting requires a written reason (10–500 characters) and is permanently audit-logged.
          </p>
          <form onSubmit={handleDecision} style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
            <div>
              <label className="label" htmlFor="dec-outcome">Outcome</label>
              <select id="dec-outcome" className="select" value={outcome} onChange={(e) => setOutcome(e.target.value)}>
                <option value="accept">Accept</option>
                <option value="waitlist">Waitlist</option>
                <option value="reject">Reject</option>
              </select>
            </div>
            <div>
              <label className="label" htmlFor="dec-reason">Written Reason (10–500 chars)</label>
              <textarea
                id="dec-reason"
                className="textarea"
                rows={3}
                required
                minLength={10}
                maxLength={500}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </div>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              Record Human Decision
            </button>
          </form>
        </div>

        <div className="col-5 card">
          <h3>Assign Mentor Reviewers</h3>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
            Select mentors to grant review access and enable rubric evaluations.
          </p>
          {mentors.length === 0 ? (
            <p style={{ color: 'var(--text-muted)' }}>No mentor accounts registered yet.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', marginBottom: '0.8rem' }}>
              {mentors.map((m) => {
                const checked = selectedReviewers.includes(m.id);
                return (
                  <label key={m.id} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.9rem' }}>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        setSelectedReviewers((prev) =>
                          e.target.checked ? [...prev, m.id] : prev.filter((x) => x !== m.id)
                        )
                      }
                    />
                    <span>{m.name}</span>
                    <span className="mono" style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                      ({(m.skills || []).join(', ') || 'general'})
                    </span>
                  </label>
                );
              })}
            </div>
          )}
          <button type="button" className="btn" disabled={busy || mentors.length === 0} onClick={handleAssignReviewers}>
            Save Reviewers
          </button>
        </div>
      </div>

      <div style={{ marginTop: '16px' }}>
        <DocumentPanel startupId={startup._id} canEdit={false} />
      </div>
    </main>
  );
}
