import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

export default function SignupPage() {
  const { signup } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const user = await signup(name, email, password);
      addToast('Account created', 'success');
      navigate(user.role === 'admin' ? '/admin/cohorts' : '/founder/apply');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="container" style={{ maxWidth: '440px', marginTop: '2rem' }}>
      <div className="card">
        <h2>Founder Registration</h2>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
          Standard registration creates a Founder account.
        </p>
        {error && (
          <div role="alert" className="badge badge-risk" style={{ display: 'block', marginBottom: '0.75rem' }}>
            {error}
          </div>
        )}
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
          <div>
            <label className="label" htmlFor="signup-name">Full Name</label>
            <input
              id="signup-name"
              type="text"
              className="input"
              required
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div>
            <label className="label" htmlFor="signup-email">Email</label>
            <input
              id="signup-email"
              type="email"
              className="input"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div>
            <label className="label" htmlFor="signup-password">Password (min 8 chars)</label>
            <input
              id="signup-password"
              type="password"
              className="input"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'Creating account...' : 'Create Founder Account'}
          </button>
        </form>
        <p style={{ marginTop: '1rem', fontSize: '0.88rem', color: 'var(--text-muted)' }}>
          Already registered? <Link to="/login">Sign in</Link>
        </p>
      </div>
    </main>
  );
}
