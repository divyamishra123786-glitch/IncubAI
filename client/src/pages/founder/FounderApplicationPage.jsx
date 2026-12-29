import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';

const STEPS = ['Team', 'Product', 'Market', 'Traction', 'Finance', 'Needs', 'Review & Submit'];
const SECTORS = ['fintech', 'edtech', 'health', 'agri', 'saas', 'ecommerce', 'deeptech', 'climate', 'other'];
const STAGES = ['idea', 'prototype', 'mvp', 'revenue'];
const STORAGE_KEY = 'incubai_founder_draft_v1';

const DEFAULT_FORM = {
  cohortId: '',
  name: '',
  sector: 'saas',
  stage: 'mvp',
  tagline: '',
  teamSize: 2,
  founderExperienceYears: 2,
  priorStartups: 0,
  hasTechCofounder: true,
  hasPrototype: true,
  hasIP: false,
  marketSizeCroresINR: 500,
  customers: 10,
  monthlyGrowthPct: 10,
  monthlyRevenueINR: 50000,
  monthlyBurnINR: 150000,
  cashOnHandINR: 1200000,
  fundingRequestedINR: 1000000,
  needsText: 'saas, gtm',
};

export default function FounderApplicationPage() {
  const { addToast } = useToast();
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [cohorts, setCohorts] = useState([]);
  const [startupId, setStartupId] = useState(null);
  const [form, setForm] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? { ...DEFAULT_FORM, ...JSON.parse(saved) } : DEFAULT_FORM;
    } catch {
      return DEFAULT_FORM;
    }
  });
  const [busy, setBusy] = useState(false);
  const [confirmSubmit, setConfirmSubmit] = useState(false);

  useEffect(() => {
    api.get('/api/cohorts').then((res) => {
      const list = res.cohorts || [];
      setCohorts(list);
      if (list.length > 0 && !form.cohortId) {
        setForm((f) => ({ ...f, cohortId: list[0]._id }));
      }
    }).catch(() => {});

    api.get('/api/startups').then((res) => {
      const existing = (res.items || [])[0];
      if (existing) {
        setStartupId(existing._id);
        setForm({
          cohortId: existing.cohortId,
          name: existing.name,
          sector: existing.sector,
          stage: existing.stage,
          tagline: existing.tagline || '',
          teamSize: existing.teamSize,
          founderExperienceYears: existing.founderExperienceYears,
          priorStartups: existing.priorStartups,
          hasTechCofounder: existing.hasTechCofounder,
          hasPrototype: existing.hasPrototype,
          hasIP: existing.hasIP,
          marketSizeCroresINR: existing.marketSizeCroresINR,
          customers: existing.customers,
          monthlyGrowthPct: existing.monthlyGrowthPct,
          monthlyRevenueINR: existing.monthlyRevenueINR,
          monthlyBurnINR: existing.monthlyBurnINR,
          cashOnHandINR: existing.cashOnHandINR,
          fundingRequestedINR: existing.fundingRequestedINR,
          needsText: (existing.needs || []).join(', '),
        });
      }
    }).catch(() => {});
  }, []);

  // Autosave draft locally
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(form));
    } catch {
      // ignore storage errors
    }
  }, [form]);

  const buildPayload = () => ({
    cohortId: form.cohortId,
    name: form.name.trim(),
    sector: form.sector,
    stage: form.stage,
    tagline: form.tagline.trim(),
    teamSize: Number(form.teamSize),
    founderExperienceYears: Number(form.founderExperienceYears),
    priorStartups: Number(form.priorStartups),
    hasTechCofounder: Boolean(form.hasTechCofounder),
    hasPrototype: Boolean(form.hasPrototype),
    hasIP: Boolean(form.hasIP),
    marketSizeCroresINR: Number(form.marketSizeCroresINR),
    customers: Number(form.customers),
    monthlyGrowthPct: Number(form.monthlyGrowthPct),
    monthlyRevenueINR: Number(form.monthlyRevenueINR),
    monthlyBurnINR: Number(form.monthlyBurnINR),
    cashOnHandINR: Number(form.cashOnHandINR),
    fundingRequestedINR: Number(form.fundingRequestedINR),
    needs: form.needsText.split(',').map((s) => s.trim()).filter(Boolean),
  });

  const saveDraft = async () => {
    setBusy(true);
    try {
      const payload = buildPayload();
      if (!startupId) {
        const res = await api.post('/api/startups', payload);
        setStartupId(res.startup._id);
        addToast('Draft saved to server', 'success');
        return res.startup._id;
      }
      const { cohortId: _omit, ...patchBody } = payload;
      await api.patch(`/api/startups/${startupId}`, patchBody);
      addToast('Draft updated', 'success');
      return startupId;
    } catch (err) {
      addToast(err.message, 'error');
      return null;
    } finally {
      setBusy(false);
    }
  };

  const handleFinalSubmit = async () => {
    const id = await saveDraft();
    if (!id) return;
    setBusy(true);
    try {
      await api.post(`/api/startups/${id}/submit`);
      localStorage.removeItem(STORAGE_KEY);
      addToast('Application submitted for review!', 'success');
      navigate('/founder/startup');
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="container" style={{ maxWidth: '760px' }}>
      <h1>Startup Application</h1>
      <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
        Step {step + 1} of {STEPS.length}: <strong>{STEPS[step]}</strong> (autosaved locally)
      </p>

      <div style={{ display: 'flex', gap: '0.35rem', marginBottom: '1rem', flexWrap: 'wrap' }}>
        {STEPS.map((label, idx) => (
          <button
            key={label}
            type="button"
            className={`btn ${idx === step ? 'btn-primary' : ''}`}
            style={{ fontSize: '0.78rem', padding: '0.3rem 0.55rem' }}
            onClick={() => setStep(idx)}
          >
            {idx + 1}. {label}
          </button>
        ))}
      </div>

      <div className="card">
        {step === 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
            <div>
              <label className="label" htmlFor="app-cohort">Cohort</label>
              <select
                id="app-cohort"
                className="select"
                value={form.cohortId}
                onChange={(e) => setForm({ ...form, cohortId: e.target.value })}
              >
                {cohorts.map((c) => (
                  <option key={c._id} value={c._id}>{c.name} ({c.status})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="app-name">Startup Name</label>
              <input
                id="app-name"
                className="input"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </div>
            <div>
              <label className="label" htmlFor="app-team">Team Size</label>
              <input
                id="app-team"
                type="number"
                min={1}
                className="input"
                value={form.teamSize}
                onChange={(e) => setForm({ ...form, teamSize: e.target.value })}
              />
            </div>
            <div>
              <label className="label" htmlFor="app-exp">Founder Experience (Years)</label>
              <input
                id="app-exp"
                type="number"
                min={0}
                className="input"
                value={form.founderExperienceYears}
                onChange={(e) => setForm({ ...form, founderExperienceYears: e.target.value })}
              />
            </div>
            <div>
              <label className="label" htmlFor="app-prior">Prior Startups Founded</label>
              <input
                id="app-prior"
                type="number"
                min={0}
                className="input"
                value={form.priorStartups}
                onChange={(e) => setForm({ ...form, priorStartups: e.target.value })}
              />
            </div>
            <label style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
              <input
                type="checkbox"
                checked={form.hasTechCofounder}
                onChange={(e) => setForm({ ...form, hasTechCofounder: e.target.checked })}
              />
              Has Technical Co-founder
            </label>
          </div>
        )}

        {step === 1 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
            <div>
              <label className="label" htmlFor="app-sector">Sector</label>
              <select
                id="app-sector"
                className="select"
                value={form.sector}
                onChange={(e) => setForm({ ...form, sector: e.target.value })}
              >
                {SECTORS.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="app-stage">Stage</label>
              <select
                id="app-stage"
                className="select"
                value={form.stage}
                onChange={(e) => setForm({ ...form, stage: e.target.value })}
              >
                {STAGES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="app-tagline">One-line Product Tagline (min 10 chars)</label>
              <input
                id="app-tagline"
                className="input"
                value={form.tagline}
                onChange={(e) => setForm({ ...form, tagline: e.target.value })}
              />
            </div>
            <label style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
              <input
                type="checkbox"
                checked={form.hasPrototype}
                onChange={(e) => setForm({ ...form, hasPrototype: e.target.checked })}
              />
              Working Prototype Available
            </label>
            <label style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
              <input
                type="checkbox"
                checked={form.hasIP}
                onChange={(e) => setForm({ ...form, hasIP: e.target.checked })}
              />
              Intellectual Property / Patent Filed
            </label>
          </div>
        )}

        {step === 2 && (
          <div>
            <label className="label" htmlFor="app-market">Addressable Market Size (Crores INR)</label>
            <input
              id="app-market"
              type="number"
              min={1}
              className="input"
              value={form.marketSizeCroresINR}
              onChange={(e) => setForm({ ...form, marketSizeCroresINR: e.target.value })}
            />
          </div>
        )}

        {step === 3 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
            <div>
              <label className="label" htmlFor="app-cust">Active Customers</label>
              <input
                id="app-cust"
                type="number"
                min={0}
                className="input"
                value={form.customers}
                onChange={(e) => setForm({ ...form, customers: e.target.value })}
              />
            </div>
            <div>
              <label className="label" htmlFor="app-growth">Monthly Growth (%)</label>
              <input
                id="app-growth"
                type="number"
                className="input"
                value={form.monthlyGrowthPct}
                onChange={(e) => setForm({ ...form, monthlyGrowthPct: e.target.value })}
              />
            </div>
          </div>
        )}

        {step === 4 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
            <div>
              <label className="label" htmlFor="app-rev">Monthly Revenue (INR)</label>
              <input
                id="app-rev"
                type="number"
                min={0}
                className="input"
                value={form.monthlyRevenueINR}
                onChange={(e) => setForm({ ...form, monthlyRevenueINR: e.target.value })}
              />
            </div>
            <div>
              <label className="label" htmlFor="app-burn">Monthly Burn (INR)</label>
              <input
                id="app-burn"
                type="number"
                min={0}
                className="input"
                value={form.monthlyBurnINR}
                onChange={(e) => setForm({ ...form, monthlyBurnINR: e.target.value })}
              />
            </div>
            <div>
              <label className="label" htmlFor="app-cash">Cash on Hand (INR)</label>
              <input
                id="app-cash"
                type="number"
                min={0}
                className="input"
                value={form.cashOnHandINR}
                onChange={(e) => setForm({ ...form, cashOnHandINR: e.target.value })}
              />
            </div>
            <div>
              <label className="label" htmlFor="app-req">Funding Requested (INR)</label>
              <input
                id="app-req"
                type="number"
                min={0}
                className="input"
                value={form.fundingRequestedINR}
                onChange={(e) => setForm({ ...form, fundingRequestedINR: e.target.value })}
              />
            </div>
          </div>
        )}

        {step === 5 && (
          <div>
            <label className="label" htmlFor="app-needs">Mentoring Needs (comma-separated skills)</label>
            <input
              id="app-needs"
              className="input"
              value={form.needsText}
              onChange={(e) => setForm({ ...form, needsText: e.target.value })}
            />
          </div>
        )}

        {step === 6 && (
          <div>
            <h3>Review Before Submitting</h3>
            <dl style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.4rem' }}>
              <dt>Name</dt><dd>{form.name}</dd>
              <dt>Sector / Stage</dt><dd>{form.sector} / {form.stage}</dd>
              <dt>Team Size</dt><dd className="mono">{form.teamSize}</dd>
              <dt>Revenue / Burn</dt><dd className="mono">₹{form.monthlyRevenueINR} / ₹{form.monthlyBurnINR}</dd>
              <dt>Funding Requested</dt><dd className="mono">₹{form.fundingRequestedINR}</dd>
              <dt>Needs</dt><dd>{form.needsText}</dd>
            </dl>
            <label style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', marginTop: '0.75rem' }}>
              <input
                type="checkbox"
                checked={confirmSubmit}
                onChange={(e) => setConfirmSubmit(e.target.checked)}
              />
              I confirm all submitted metrics are accurate.
            </label>
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '1.25rem', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
          >
            Previous
          </button>

          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button type="button" className="btn" disabled={busy} onClick={saveDraft}>
              Save Draft
            </button>
            {step < STEPS.length - 1 ? (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))}
              >
                Next
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy || !confirmSubmit}
                onClick={handleFinalSubmit}
              >
                Submit Application
              </button>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
