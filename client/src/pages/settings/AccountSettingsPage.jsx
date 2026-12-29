import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

export default function AccountSettingsPage() {
  const { user, refreshMe } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [busy, setBusy] = useState(false);

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post('/api/auth/change-password', { currentPassword, newPassword });
      addToast('Password updated and other sessions invalidated', 'success');
      setCurrentPassword('');
      setNewPassword('');
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleLogoutAll = async () => {
    setBusy(true);
    try {
      await api.post('/api/auth/logout-all');
      await refreshMe();
      addToast('Signed out of all devices', 'info');
      navigate('/login');
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAccount = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.del('/api/me', { password: deletePassword });
      await refreshMe();
      addToast('Account deleted', 'info');
      navigate('/');
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="container" style={{ maxWidth: '680px' }}>
      <h1>Account Settings</h1>
      <p style={{ color: 'var(--text-muted)' }}>
        Signed in as <strong>{user?.email}</strong> ({user?.role})
      </p>

      <div className="card" style={{ marginBottom: '1rem' }}>
        <h3>Change Password</h3>
        <form onSubmit={handleChangePassword} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div>
            <label className="label" htmlFor="cp-curr">Current Password</label>
            <input
              id="cp-curr"
              type="password"
              className="input"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
          </div>
          <div>
            <label className="label" htmlFor="cp-new">New Password (min 8 chars)</label>
            <input
              id="cp-new"
              type="password"
              className="input"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
          </div>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            Update Password
          </button>
        </form>
      </div>

      <div className="card" style={{ marginBottom: '1rem' }}>
        <h3>Sessions</h3>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
          Increment your token version to immediately invalidate all active cookies across all browsers.
        </p>
        <button type="button" className="btn" onClick={handleLogoutAll} disabled={busy}>
          Logout From All Devices
        </button>
      </div>

      <div className="card" style={{ borderColor: 'var(--terracotta)' }}>
        <h3>Delete Account</h3>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
          Founders delete their startup, KPI, and evaluation records. Admins cannot delete their account while owning cohorts.
        </p>
        <form onSubmit={handleDeleteAccount} style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
          <input
            type="password"
            aria-label="Confirm password to delete account"
            placeholder="Confirm password"
            className="input"
            style={{ flex: 1, minWidth: '200px' }}
            required
            value={deletePassword}
            onChange={(e) => setDeletePassword(e.target.value)}
          />
          <button type="submit" className="btn btn-danger" disabled={busy}>
            Delete My Account
          </button>
        </form>
      </div>
    </main>
  );
}
