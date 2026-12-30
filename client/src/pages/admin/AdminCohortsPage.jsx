import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { BarChart } from '../../charts/SvgCharts';
import { formatINR } from '../../utils/chartHelpers';
import { Skeleton } from '../../components/CommonUI';
import Modal from '../../components/Modal';

export default function AdminCohortsPage() {
  const { selectedCohortId, setSelectedCohortId } = useAuth();
  const { addToast } = useToast();
  const [cohorts, setCohorts] = useState([]);
  const [overview, setOverview] = useState(null);
  const [invite, setInvite] = useState(null);
  const [loading, setLoading] = useState(true);
  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState({
    status: 'open',
    fundingINR: 0,
    mentorSlots: 0,
    seats: 0,
    labHours: 0,
    cloudCreditsINR: 0,
  });
  const [form, setForm] = useState({
    name: '',
    startsOn: '2026-06-01',
    endsOn: '2026-12-31',
    status: 'open',
    fundingINR: 5000000,
    mentorSlots: 10,
    seats: 20,
    labHours: 300,
    cloudCreditsINR: 1000000,
  });

  const loadCohorts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/api/cohorts');
      const list = res.cohorts || [];
      setCohorts(list);
      const targetId = selectedCohortId || list[0]?._id;
      if (targetId) {
        if (!selectedCohortId) setSelectedCohortId(targetId);
        const ov = await api.get(`/api/cohorts/${targetId}/overview`);
        setOverview(ov);
      }
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [selectedCohortId, setSelectedCohortId, addToast]);

  useEffect(() => {
    loadCohorts();
  }, [loadCohorts]);

  const handleCreateCohort = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/api/cohorts', {
        name: form.name,
        startsOn: form.startsOn,
        endsOn: form.endsOn,
        status: form.status,
        budget: {
          fundingINR: Number(form.fundingINR),
          mentorSlots: Number(form.mentorSlots),
          seats: Number(form.seats),
          labHours: Number(form.labHours),
          cloudCreditsINR: Number(form.cloudCreditsINR),
        },
      });
      addToast('Cohort created', 'success');
      setForm((f) => ({ ...f, name: '' }));
      setSelectedCohortId(res.cohort._id);
      await loadCohorts();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleGenerateInvite = async () => {
    try {
      const res = await api.post('/api/admin/mentor-invites', {});
      setInvite(res.invite);
      addToast('Mentor invite code generated', 'success');
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const openEditModal = () => {
    if (!overview?.cohort) return;
    const c = overview.cohort;
    setEditForm({
      status: c.status,
      fundingINR: c.budget.fundingINR,
      mentorSlots: c.budget.mentorSlots,
      seats: c.budget.seats,
      labHours: c.budget.labHours,
      cloudCreditsINR: c.budget.cloudCreditsINR,
    });
    setEditOpen(true);
  };

  const handleUpdateCohort = async (e) => {
    e.preventDefault();
    if (!overview?.cohort) return;
    try {
      await api.patch(`/api/cohorts/${overview.cohort._id}`, { status: editForm.status });
      await api.patch(`/api/cohorts/${overview.cohort._id}/budget`, {
        fundingINR: Number(editForm.fundingINR),
        mentorSlots: Number(editForm.mentorSlots),
        seats: Number(editForm.seats),
        labHours: Number(editForm.labHours),
        cloudCreditsINR: Number(editForm.cloudCreditsINR),
      });
      addToast('Cohort and budget updated', 'success');
      setEditOpen(false);
      await loadCohorts();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  if (loading) return <main className="container"><Skeleton rows={6} /></main>;

  return (
    <main className="container">
      <h1>Cohort & Incubator Management</h1>

      {overview && (
        <section className="grid-12" style={{ marginBottom: '1.25rem' }}>
          <div className="col-12 card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
            <div>
              <h3>{overview.cohort.name}</h3>
              <p className="mono" style={{ margin: '0.25rem 0' }}>
                Status: {overview.cohort.status} · Startups: {overview.totalStartups}
              </p>
              <p className="mono" style={{ fontSize: '0.84rem', color: 'var(--text-muted)', margin: 0 }}>
                Funding: {formatINR(overview.cohort.budget.fundingINR)} · Mentor slots: {overview.cohort.budget.mentorSlots} · Seats: {overview.cohort.budget.seats} ·
                Lab hours: {overview.cohort.budget.labHours} · Cloud: {formatINR(overview.cohort.budget.cloudCreditsINR)}
              </p>
            </div>
            <button type="button" className="btn" onClick={openEditModal}>
              Edit Cohort & Budget
            </button>
          </div>
          <div className="col-4">
            <BarChart
              title="Application Funnel"
              items={Object.entries(overview.funnel).map(([k, v]) => ({ label: k, value: v }))}
            />
          </div>
          <div className="col-4">
            <BarChart
              title="Sector Distribution"
              items={Object.entries(overview.sectorMix).map(([k, v]) => ({ label: k, value: v, tone: 'watch' }))}
            />
          </div>
          <div className="col-4">
            <BarChart
              title="Stage Distribution"
              items={Object.entries(overview.stageMix || {}).map(([k, v]) => ({ label: k, value: v, tone: 'positive' }))}
            />
          </div>
        </section>
      )}

      <div className="grid-12">
        <div className="col-6 card">
          <h3>Create New Cohort</h3>
          <form onSubmit={handleCreateCohort} style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
            <div>
              <label className="label" htmlFor="c-name">Cohort Name</label>
              <input id="c-name" className="input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.5rem' }}>
              <div>
                <label className="label" htmlFor="c-start">Starts On</label>
                <input id="c-start" type="date" className="input" value={form.startsOn} onChange={(e) => setForm({ ...form, startsOn: e.target.value })} />
              </div>
              <div>
                <label className="label" htmlFor="c-end">Ends On</label>
                <input id="c-end" type="date" className="input" value={form.endsOn} onChange={(e) => setForm({ ...form, endsOn: e.target.value })} />
              </div>
              <div>
                <label className="label" htmlFor="c-status">Status</label>
                <select id="c-status" className="select" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                  <option value="open">open</option>
                  <option value="running">running</option>
                  <option value="closed">closed</option>
                </select>
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
              <div>
                <label className="label" htmlFor="c-fund">Funding (INR)</label>
                <input id="c-fund" type="number" className="input" value={form.fundingINR} onChange={(e) => setForm({ ...form, fundingINR: e.target.value })} />
              </div>
              <div>
                <label className="label" htmlFor="c-seats">Seats</label>
                <input id="c-seats" type="number" className="input" value={form.seats} onChange={(e) => setForm({ ...form, seats: e.target.value })} />
              </div>
            </div>
            <button type="submit" className="btn btn-primary">Create Cohort</button>
          </form>
        </div>

        <div className="col-6 card">
          <h3>Mentor Invitations</h3>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
            Generate a single-use invitation code (valid 7 days) for onboarding a new mentor.
          </p>
          <button type="button" className="btn btn-primary" onClick={handleGenerateInvite}>
            Generate Mentor Invite Code
          </button>
          {invite && (
            <div style={{ marginTop: '0.8rem', padding: '0.7rem', background: 'var(--surface-alt)', borderRadius: '5px' }}>
              <div className="mono" style={{ fontWeight: 600 }}>{invite.code}</div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                Expires: {new Date(invite.expiresAt).toLocaleString()}
              </div>
            </div>
          )}

          <h4 style={{ marginTop: '1.25rem' }}>All Cohorts ({cohorts.length})</h4>
          <ul style={{ margin: 0, paddingLeft: '1.1rem' }}>
            {cohorts.map((c) => (
              <li key={c._id}>
                <button
                  type="button"
                  className="btn"
                  style={{ border: 'none', padding: '0.15rem 0.3rem' }}
                  onClick={() => setSelectedCohortId(c._id)}
                >
                  <strong>{c.name}</strong> ({c.status})
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <Modal open={editOpen} title="Edit Cohort & Budget" onClose={() => setEditOpen(false)}>
        <form onSubmit={handleUpdateCohort} style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
          <div>
            <label className="label" htmlFor="ec-status">Status</label>
            <select id="ec-status" className="select" value={editForm.status} onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}>
              <option value="open">open</option>
              <option value="running">running</option>
              <option value="closed">closed</option>
            </select>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
            <div>
              <label className="label" htmlFor="ec-fund">Funding (INR)</label>
              <input id="ec-fund" type="number" min={0} className="input" value={editForm.fundingINR} onChange={(e) => setEditForm({ ...editForm, fundingINR: e.target.value })} />
            </div>
            <div>
              <label className="label" htmlFor="ec-mentors">Mentor Slots</label>
              <input id="ec-mentors" type="number" min={0} className="input" value={editForm.mentorSlots} onChange={(e) => setEditForm({ ...editForm, mentorSlots: e.target.value })} />
            </div>
            <div>
              <label className="label" htmlFor="ec-seats">Seats</label>
              <input id="ec-seats" type="number" min={0} className="input" value={editForm.seats} onChange={(e) => setEditForm({ ...editForm, seats: e.target.value })} />
            </div>
            <div>
              <label className="label" htmlFor="ec-lab">Lab Hours</label>
              <input id="ec-lab" type="number" min={0} className="input" value={editForm.labHours} onChange={(e) => setEditForm({ ...editForm, labHours: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="label" htmlFor="ec-cloud">Cloud Credits (INR)</label>
            <input id="ec-cloud" type="number" min={0} className="input" value={editForm.cloudCreditsINR} onChange={(e) => setEditForm({ ...editForm, cloudCreditsINR: e.target.value })} />
          </div>
          <button type="submit" className="btn btn-primary">Save Cohort Changes</button>
        </form>
      </Modal>
    </main>
  );
}
