import React, { useEffect, useState } from 'react';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { EmptyState, Skeleton } from '../../components/CommonUI';

const CRITERIA = [
  { key: 'team', label: 'Team Capability' },
  { key: 'product', label: 'Product & Tech' },
  { key: 'market', label: 'Market Opportunity' },
  { key: 'traction', label: 'Traction & Growth' },
  { key: 'financial', label: 'Financial Discipline' },
  { key: 'impact', label: 'Ecosystem Impact' },
];

const SCORE_LABELS = {
  1: '1 — Weak',
  2: '2 — Below Average',
  3: '3 — Solid',
  4: '4 — Strong',
  5: '5 — Exceptional',
};

export default function MentorDashboardPage() {
  const { addToast } = useToast();
  const [startups, setStartups] = useState([]);
  const [selected, setSelected] = useState(null);
  const [scores, setScores] = useState({ team: 3, product: 3, market: 3, traction: 3, financial: 3, impact: 3 });
  const [comment, setComment] = useState('');
  const [existingEvals, setExistingEvals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api
      .get('/api/startups?limit=50')
      .then((res) => {
        const items = res.items || [];
        setStartups(items);
        if (items.length > 0) setSelected(items[0]);
      })
      .catch((err) => addToast(err.message, 'error'))
      .finally(() => setLoading(false));
  }, [addToast]);

  useEffect(() => {
    if (!selected) return;
    api
      .get(`/api/startups/${selected._id}/evaluations`)
      .then((res) => setExistingEvals(res.evaluations || []))
      .catch(() => setExistingEvals([]));
  }, [selected]);

  const liveAverage = (
    Object.values(scores).reduce((sum, v) => sum + Number(v), 0) / CRITERIA.length
  ).toFixed(2);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!selected) return;
    setBusy(true);
    try {
      await api.put(`/api/startups/${selected._id}/evaluations`, {
        scores: {
          team: Number(scores.team),
          product: Number(scores.product),
          market: Number(scores.market),
          traction: Number(scores.traction),
          financial: Number(scores.financial),
          impact: Number(scores.impact),
        },
        comment,
      });
      addToast('Evaluation saved', 'success');
      const res = await api.get(`/api/startups/${selected._id}/evaluations`);
      setExistingEvals(res.evaluations || []);
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <main className="container"><Skeleton rows={5} /></main>;

  if (startups.length === 0) {
    return (
      <main className="container">
        <EmptyState
          title="No assigned startups"
          message="An incubator administrator will assign startups to your review queue."
        />
      </main>
    );
  }

  return (
    <main className="container">
      <h1>Mentor Evaluation Desk</h1>
      <p style={{ color: 'var(--text-muted)' }}>
        Assigned startups: <strong className="mono">{startups.length}</strong>
      </p>

      <div className="grid-12">
        <div className="col-4 card">
          <h3>Assigned Startups</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            {startups.map((s) => (
              <button
                key={s._id}
                type="button"
                className={`btn ${selected?._id === s._id ? 'btn-primary' : ''}`}
                style={{ justifyContent: 'space-between' }}
                onClick={() => setSelected(s)}
              >
                <span>{s.name}</span>
                <span className="mono">{s.stage}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="col-8 card">
          {selected && (
            <>
              <h3>{selected.name} — Rubric Evaluation</h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                {selected.tagline} ({selected.sector} · {selected.stage})
              </p>

              <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                {CRITERIA.map((c) => (
                  <div key={c.key}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <label className="label" htmlFor={`eval-${c.key}`}>{c.label}</label>
                      <span className="mono" style={{ fontSize: '0.84rem' }}>{SCORE_LABELS[scores[c.key]]}</span>
                    </div>
                    <input
                      id={`eval-${c.key}`}
                      type="range"
                      min={1}
                      max={5}
                      step={1}
                      value={scores[c.key]}
                      onChange={(e) => setScores({ ...scores, [c.key]: Number(e.target.value) })}
                      style={{ width: '100%' }}
                    />
                  </div>
                ))}

                <div className="badge badge-watch" style={{ alignSelf: 'flex-start' }}>
                  Live Average: <span className="mono">{liveAverage} / 5.00</span>
                </div>

                <div>
                  <label className="label" htmlFor="eval-comment">Mentor Comment</label>
                  <textarea
                    id="eval-comment"
                    className="textarea"
                    rows={3}
                    maxLength={1000}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                  />
                </div>

                <button type="submit" className="btn btn-primary" disabled={busy}>
                  {busy ? 'Saving...' : 'Save Evaluation'}
                </button>
              </form>

              {existingEvals.length > 0 && (
                <div style={{ marginTop: '1rem' }}>
                  <h4>Saved Evaluations ({existingEvals.length})</h4>
                  {existingEvals.map((ev) => (
                    <div key={ev._id} style={{ borderTop: '1px solid var(--border)', paddingTop: '0.5rem', marginTop: '0.5rem', fontSize: '0.88rem' }}>
                      <strong>{ev.mentorId?.name || 'Mentor'}</strong>: {ev.comment || 'No comment'}
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </main>
  );
}
