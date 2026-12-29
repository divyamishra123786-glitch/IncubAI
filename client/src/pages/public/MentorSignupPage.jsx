import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

export default function MentorSignupPage() {
  const { signupMentor } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    inviteCode: '',
    skillsText: 'saas, gtm',
    capacityStartups: 3,
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const skills = form.skillsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      await signupMentor({
        name: form.name,
        email: form.email,
        password: form.password,
        inviteCode: form.inviteCode,
        skills,
        capacityStartups: Number(form.capacityStartups) || 3,
      });
      addToast('Mentor account activated', 'success');
      navigate('/mentor');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="container" style={{ maxWidth: '480px', marginTop: '2rem' }}>
      <div className="card">
        <h2>Mentor Invite Registration</h2>
        {error && (
          <div role="alert" className="badge badge-risk" style={{ display: 'block', marginBottom: '0.75rem' }}>
            {error}
          </div>
        )}
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div>
            <label className="label" htmlFor="ms-code">Invitation Code</label>
            <input
              id="ms-code"
              className="input mono"
              required
              placeholder="MNT-..."
              value={form.inviteCode}
              onChange={(e) => setForm({ ...form, inviteCode: e.target.value })}
            />
          </div>
          <div>
            <label className="label" htmlFor="ms-name">Full Name</label>
            <input
              id="ms-name"
              className="input"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>
          <div>
            <label className="label" htmlFor="ms-email">Email</label>
            <input
              id="ms-email"
              type="email"
              className="input"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </div>
          <div>
            <label className="label" htmlFor="ms-pass">Password</label>
            <input
              id="ms-pass"
              type="password"
              className="input"
              required
              minLength={8}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
            />
          </div>
          <div>
            <label className="label" htmlFor="ms-skills">Skills (comma-separated)</label>
            <input
              id="ms-skills"
              className="input"
              value={form.skillsText}
              onChange={(e) => setForm({ ...form, skillsText: e.target.value })}
            />
          </div>
          <div>
            <label className="label" htmlFor="ms-cap">Startup Capacity (1–20)</label>
            <input
              id="ms-cap"
              type="number"
              min={1}
              max={20}
              className="input"
              value={form.capacityStartups}
              onChange={(e) => setForm({ ...form, capacityStartups: e.target.value })}
            />
          </div>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'Activating...' : 'Complete Mentor Signup'}
          </button>
        </form>
      </div>
    </main>
  );
}
