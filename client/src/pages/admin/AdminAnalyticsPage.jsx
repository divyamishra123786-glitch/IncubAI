import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import DataSourceBadge from '../../components/DataSourceBadge';
import { BarChart, CalibrationChart } from '../../charts/SvgCharts';
import Modal from '../../components/Modal';
import { Skeleton } from '../../components/CommonUI';

export default function AdminAnalyticsPage() {
  const { addToast } = useToast();
  const [models, setModels] = useState([]);
  const [active, setActive] = useState(null);
  const [source, setSource] = useState('synthetic');
  const [seed, setSeed] = useState(42);
  const [lambda, setLambda] = useState(1.0);
  const [activateTarget, setActivateTarget] = useState(null);
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const mRes = await api.get('/api/models');
      const list = mRes.models || [];
      setModels(list);
      setActive(list.find((m) => m.isActive) || null);
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    load();
  }, [load]);

  const handleTrain = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post('/api/models/train', {
        source,
        seed: Number(seed),
        lambda: Number(lambda),
      });
      addToast('New model trained (not auto-activated)', 'success');
      await load();
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleActivate = async (e) => {
    e.preventDefault();
    if (!activateTarget) return;
    setBusy(true);
    try {
      await api.post(`/api/models/${activateTarget._id}/activate`, { reason: reason.trim() });
      addToast('Model activated', 'success');
      setActivateTarget(null);
      setReason('');
      await load();
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <main className="container"><Skeleton rows={6} /></main>;

  return (
    <main className="container">
      <h1>Predictive Analytics & Model Governance</h1>

      {active && (
        <section style={{ marginBottom: '1.25rem' }}>
          <div className="card" style={{ marginBottom: '1rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
              <div>
                <h3>Active Model: {active.name}</h3>
                <DataSourceBadge dataSource={active.dataSource} disclaimer={active.disclaimer} />
              </div>
              <div className="mono" style={{ fontSize: '0.88rem' }}>
                Accuracy: {active.metrics.accuracy} · Precision: {active.metrics.precision} · Recall: {active.metrics.recall} ·
                F1: {active.metrics.f1} · ROC AUC: <strong>{active.metrics.rocAuc}</strong> · Brier: {active.metrics.brierScore} · LogLoss: {active.metrics.logLoss}
              </div>
            </div>
          </div>

          <div className="grid-12">
            <div className="col-6">
              <CalibrationChart bins={active.calibrationBins} />
            </div>
            <div className="col-6">
              <BarChart
                title="Top Feature Importances (|Standardized Weight|)"
                items={(active.importances || []).slice(0, 8).map((imp) => ({
                  label: `${imp.label} (${imp.direction === 'positive' ? '+' : '-'})`,
                  value: Number(imp.importance.toFixed(3)),
                  tone: imp.direction === 'positive' ? 'positive' : 'negative',
                }))}
              />
            </div>
          </div>
        </section>
      )}

      <div className="grid-12">
        <div className="col-4 card">
          <h3>Train New Model Version</h3>
          <form onSubmit={handleTrain} style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
            <div>
              <label className="label" htmlFor="m-src">Data Source</label>
              <select id="m-src" className="select" value={source} onChange={(e) => setSource(e.target.value)}>
                <option value="synthetic">synthetic (800 seeded records)</option>
                <option value="imported">imported (CSV records)</option>
              </select>
            </div>
            <div>
              <label className="label" htmlFor="m-seed">Seed</label>
              <input id="m-seed" type="number" className="input" value={seed} onChange={(e) => setSeed(e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="m-lam">L2 Regularization (lambda)</label>
              <input id="m-lam" type="number" step="0.1" className="input" value={lambda} onChange={(e) => setLambda(e.target.value)} />
            </div>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? 'Training...' : 'Train Model'}
            </button>
          </form>
        </div>

        <div className="col-8 card table-wrap">
          <h3>Model Versions ({models.length})</h3>
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Source</th>
                <th>ROC AUC</th>
                <th>Brier</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {models.map((m) => (
                <tr key={m._id}>
                  <td>{m.name}</td>
                  <td>{m.dataSource}</td>
                  <td className="mono">{m.metrics.rocAuc}</td>
                  <td className="mono">{m.metrics.brierScore}</td>
                  <td>{m.isActive ? <span className="badge badge-healthy">Active</span> : 'Standby'}</td>
                  <td>
                    {!m.isActive && (
                      <button type="button" className="btn" onClick={() => setActivateTarget(m)}>
                        Activate
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={Boolean(activateTarget)}
        title={`Activate ${activateTarget?.name || ''}`}
        onClose={() => setActivateTarget(null)}
      >
        <form onSubmit={handleActivate} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <label className="label" htmlFor="act-reason">Activation Reason (10–500 chars)</label>
          <textarea
            id="act-reason"
            className="textarea"
            rows={3}
            required
            minLength={10}
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <button type="submit" className="btn btn-primary" disabled={busy}>
            Confirm Activation
          </button>
        </form>
      </Modal>
    </main>
  );
}
