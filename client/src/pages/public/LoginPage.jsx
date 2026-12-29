import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

export default function LoginPage() {
  const { login } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const user = await login(email, password);
      addToast(`Welcome back, ${user.name}`, 'success');
      if (user.role === 'admin') navigate('/admin/cohorts');
      else if (user.role === 'mentor') navigate('/mentor');
      else navigate('/founder/startup');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="container" style={{ maxWidth: '440px', marginTop: '2rem' }}>
      <div className="card">
        <h2>Sign in to IncubAI</h2>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
          Sessions use httpOnly cookies with CSRF protection.
        </p>
        {error && (
          <div role="alert" className="badge badge-risk" style={{ display: 'block', marginBottom: '0.75rem' }}>
            {error}
          </div>
        )}
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
          <div>
            <label className="label" htmlFor="login-email">Email</label>
            <input
              id="login-email"
              type="email"
              className="input"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div>
            <label className="label" htmlFor="login-password">Password</label>
            <input
              id="login-password"
              type="password"
              className="input"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'Signing in...' : 'Sign In'}
          </button>
        </form>
        <p style={{ marginTop: '1rem', fontSize: '0.88rem', color: 'var(--text-muted)' }}>
          New founder? <Link to="/signup">Create a founder account</Link> · Invited mentor?{' '}
          <Link to="/signup-mentor">Use invite code</Link>
        </p>
      </div>
    </main>
  );
}
