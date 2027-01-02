import React, { useEffect, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { api } from '../services/api';
import Modal from './Modal';

export default function Navbar() {
  const { user, offline, logout, selectedCohortId, setSelectedCohortId, refreshMe } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [cohorts, setCohorts] = useState([]);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    if (!user) return;
    api
      .get('/api/cohorts')
      .then((res) => {
        const list = res.cohorts || [];
        setCohorts(list);
        if (!selectedCohortId && list.length > 0) {
          setSelectedCohortId(list[0]._id);
        }
      })
      .catch(() => {});
  }, [user, selectedCohortId, setSelectedCohortId]);

  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = document.activeElement?.tagName?.toLowerCase();
      const inInput = tag === 'input' || tag === 'textarea' || tag === 'select';
      if (inInput) return;

      if (e.key === '?') {
        e.preventDefault();
        setShowShortcuts((v) => !v);
      } else if (e.key === '/') {
        const searchEl = document.querySelector('[data-search-input="true"]');
        if (searchEl) {
          e.preventDefault();
          searchEl.focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <>
      {offline && (
        <div className="banner-warn" role="alert">
          <span>API connection unavailable. Check your server or network connection.</span>
          <button type="button" className="btn" onClick={refreshMe}>
            Retry
          </button>
        </div>
      )}

      <header className="nav-bar">
        <div className="nav-inner">
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
            <Link
              to="/"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                fontFamily: 'var(--font-serif)',
                fontWeight: 700,
                fontSize: '1.15rem',
                color: 'var(--text)',
              }}
            >
              <svg width="24" height="24" viewBox="0 0 32 32" aria-hidden="true">
                <circle cx="16" cy="16" r="13" fill="none" stroke="var(--forest)" strokeWidth="2.5" />
                <circle cx="16" cy="16" r="8" fill="none" stroke="var(--river)" strokeWidth="2" />
                <circle cx="16" cy="16" r="3.5" fill="var(--terracotta)" />
              </svg>
              IncubAI
            </Link>

            {user && (
              <>
                <button
                  type="button"
                  className="btn nav-mobile-toggle"
                  aria-expanded={menuOpen}
                  aria-label="Toggle navigation menu"
                  onClick={() => setMenuOpen((v) => !v)}
                >
                  Menu
                </button>
                <nav
                  className={`nav-links nav-links-collapsible ${menuOpen ? 'open' : ''}`}
                  aria-label="Primary navigation"
                >
                  {user.role === 'founder' && (
                    <>
                      <NavLink to="/founder/startup" className="nav-link" onClick={() => setMenuOpen(false)}>
                        My Startup
                      </NavLink>
                      <NavLink to="/founder/apply" className="nav-link" onClick={() => setMenuOpen(false)}>
                        Application
                      </NavLink>
                      <NavLink to="/opportunities" className="nav-link" onClick={() => setMenuOpen(false)}>
                        Opportunities
                      </NavLink>
                      <NavLink to="/calculator" className="nav-link" onClick={() => setMenuOpen(false)}>
                        Calculator
                      </NavLink>
                    </>
                  )}
                  {user.role === 'mentor' && (
                    <>
                      <NavLink to="/mentor" className="nav-link" onClick={() => setMenuOpen(false)}>
                        Mentor Desk
                      </NavLink>
                      <NavLink to="/opportunities" className="nav-link" onClick={() => setMenuOpen(false)}>
                        Opportunities
                      </NavLink>
                      <NavLink to="/calculator" className="nav-link" onClick={() => setMenuOpen(false)}>
                        Calculator
                      </NavLink>
                    </>
                  )}
                  {user.role === 'admin' && (
                    <>
                      <NavLink to="/admin/cohorts" className="nav-link" onClick={() => setMenuOpen(false)}>
                        Cohorts
                      </NavLink>
                      <NavLink to="/admin/applications" className="nav-link" onClick={() => setMenuOpen(false)}>
                        Applications
                      </NavLink>
                      <NavLink to="/admin/analytics" className="nav-link" onClick={() => setMenuOpen(false)}>
                        Analytics
                      </NavLink>
                      <NavLink to="/admin/import" className="nav-link" onClick={() => setMenuOpen(false)}>
                        Import
                      </NavLink>
                      <NavLink to="/admin/allocation" className="nav-link" onClick={() => setMenuOpen(false)}>
                        Allocation
                      </NavLink>
                      <NavLink to="/admin/opportunities" className="nav-link" onClick={() => setMenuOpen(false)}>
                        Opportunities
                      </NavLink>
                      <NavLink to="/admin/reports" className="nav-link" onClick={() => setMenuOpen(false)}>
                        Reports
                      </NavLink>
                      <NavLink to="/admin/audit" className="nav-link" onClick={() => setMenuOpen(false)}>
                        Audit
                      </NavLink>
                      <NavLink to="/calculator" className="nav-link" onClick={() => setMenuOpen(false)}>
                        Calculator
                      </NavLink>
                    </>
                  )}
                </nav>
              </>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            {user && cohorts.length > 0 && user.role === 'admin' && (
              <select
                aria-label="Active cohort selector"
                className="select"
                style={{ width: 'auto', padding: '0.3rem 0.5rem' }}
                value={selectedCohortId}
                onChange={(e) => setSelectedCohortId(e.target.value)}
              >
                {cohorts.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name} ({c.status})
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              className="btn"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
            >
              {theme === 'light' ? 'Dark' : 'Light'}
            </button>

            <button
              type="button"
              className="btn"
              onClick={() => setShowShortcuts(true)}
              aria-label="Keyboard shortcuts"
              title="Keyboard shortcuts (?)"
            >
              ?
            </button>

            {user ? (
              <>
                <Link to="/settings" className="nav-link">
                  {user.name} ({user.role})
                </Link>
                <button type="button" className="btn" onClick={handleLogout}>
                  Logout
                </button>
              </>
            ) : (
              <>
                <Link to="/login" className="nav-link">
                  Sign in
                </Link>
                <Link to="/signup" className="btn btn-primary">
                  Apply as Founder
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <Modal open={showShortcuts} title="Keyboard Shortcuts" onClose={() => setShowShortcuts(false)}>
        <ul style={{ margin: 0, paddingLeft: '1.2rem' }}>
          <li>
            <kbd className="mono">?</kbd> — Open or close this shortcuts dialog
          </li>
          <li>
            <kbd className="mono">/</kbd> — Focus search input on list views
          </li>
          <li>
            <kbd className="mono">Escape</kbd> — Close active modal dialog
          </li>
        </ul>
      </Modal>
    </>
  );
}
