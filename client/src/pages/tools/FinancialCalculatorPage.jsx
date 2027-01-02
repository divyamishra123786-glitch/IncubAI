import React, { useState } from 'react';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { formatINR } from '../../utils/chartHelpers';

export default function FinancialCalculatorPage() {
  const { addToast } = useToast();
  const [form, setForm] = useState({
    price: 500,
    units: 800,
    fixedCost: 150000,
    variableCost: 200,
    previousRevenue: 320000,
  });
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);

  const handleCalculate = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api.post('/api/financials/calculate', {
        price: Number(form.price),
        units: Number(form.units),
        fixedCost: Number(form.fixedCost),
        variableCost: Number(form.variableCost),
        previousRevenue: form.previousRevenue === '' ? null : Number(form.previousRevenue),
      });
      setResult(res.financials);
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="container">
      <h1>Financial unit-economics calculator</h1>
      <p style={{ color: 'var(--text-muted)', marginBottom: '20px' }}>
        Stateless break-even, margin, and period growth estimator. Results are not saved.
      </p>

      <div className="grid-12">
        <div className="col-5 card">
          <h3>Inputs (INR)</h3>
          <form onSubmit={handleCalculate} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div>
              <label className="label" htmlFor="fc-price">Price per unit (P)</label>
              <input id="fc-price" type="number" min={0} step="any" className="input" required value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} />
            </div>
            <div>
              <label className="label" htmlFor="fc-units">Units sold (Q)</label>
              <input id="fc-units" type="number" min={0} step="any" className="input" required value={form.units} onChange={(e) => setForm({ ...form, units: e.target.value })} />
            </div>
            <div>
              <label className="label" htmlFor="fc-fixed">Fixed costs (F)</label>
              <input id="fc-fixed" type="number" min={0} step="any" className="input" required value={form.fixedCost} onChange={(e) => setForm({ ...form, fixedCost: e.target.value })} />
            </div>
            <div>
              <label className="label" htmlFor="fc-var">Variable cost per unit (V)</label>
              <input id="fc-var" type="number" min={0} step="any" className="input" required value={form.variableCost} onChange={(e) => setForm({ ...form, variableCost: e.target.value })} />
            </div>
            <div>
              <label className="label" htmlFor="fc-prev">Previous period revenue (optional)</label>
              <input id="fc-prev" type="number" min={0} step="any" className="input" value={form.previousRevenue} onChange={(e) => setForm({ ...form, previousRevenue: e.target.value })} />
            </div>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? 'Calculating...' : 'Calculate metrics'}
            </button>
          </form>
        </div>

        <div className="col-7 card">
          <h3>Calculated metrics</h3>
          {!result ? (
            <p style={{ color: 'var(--text-muted)' }}>
              Enter unit price, volume, and cost figures, then click Calculate metrics.
            </p>
          ) : (
            <div className="grid-12">
              <div className="col-6 card">
                <div className="label">Revenue</div>
                <div className="mono" style={{ fontSize: '1.35rem', fontWeight: 600 }}>{formatINR(result.revenue)}</div>
              </div>
              <div className="col-6 card">
                <div className="label">Expenses</div>
                <div className="mono" style={{ fontSize: '1.35rem', fontWeight: 600 }}>{formatINR(result.expenses)}</div>
              </div>
              <div className="col-6 card">
                <div className="label">Profit / Loss</div>
                <div className="mono" style={{ fontSize: '1.35rem', fontWeight: 600, color: result.profit >= 0 ? 'var(--forest)' : 'var(--terracotta)' }}>
                  {formatINR(result.profit)}
                </div>
              </div>
              <div className="col-6 card">
                <div className="label">Profit margin</div>
                <div className="mono" style={{ fontSize: '1.35rem', fontWeight: 600 }}>
                  {result.marginPct === null ? 'Not defined' : `${result.marginPct}%`}
                </div>
              </div>
              <div className="col-6 card">
                <div className="label">Break-even units</div>
                <div className="mono" style={{ fontSize: '1.35rem', fontWeight: 600 }}>
                  {result.breakEvenUnits === null ? 'Not reachable' : `${result.breakEvenUnits} units`}
                </div>
              </div>
              <div className="col-6 card">
                <div className="label">Period growth</div>
                <div className="mono" style={{ fontSize: '1.35rem', fontWeight: 600 }}>
                  {result.growthPct === null ? 'Not defined' : `${result.growthPct}%`}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
