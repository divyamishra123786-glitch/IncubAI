import React from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import GrowthRings from '../../components/GrowthRings';
import DataSourceBadge from '../../components/DataSourceBadge';

const DEMO_KPIS = [
  { month: '2026-07', revenueINR: 40000 },
  { month: '2026-08', revenueINR: 85000 },
  { month: '2026-09', revenueINR: 130000 },
  { month: '2026-10', revenueINR: 210000 },
  { month: '2026-11', revenueINR: 310000 },
  { month: '2026-12', revenueINR: 440000 },
];

export default function LandingPage() {
  const { user } = useAuth();

  return (
    <main className="container">
      <section className="grid-12" style={{ marginBottom: '1.5rem', alignItems: 'center' }}>
        <div className="col-8">
          <p className="mono" style={{ color: 'var(--forest)', fontSize: '0.85rem', marginBottom: '0.4rem' }}>
            PREDICTIVE INTELLIGENCE · SMARTER INCUBATION · BETTER STARTUP OUTCOMES
          </p>
          <h1 style={{ fontSize: '2.3rem', marginBottom: '0.75rem' }}>
            Evidence-based startup incubation with transparent AI and mathematical optimization.
          </h1>
          <p style={{ color: 'var(--text-muted)', maxWidth: '640px', marginBottom: '1.1rem' }}>
            IncubAI helps business incubators evaluate applications, forecast cash runway with Monte Carlo
            simulations, detect early-warning health risks, and allocate scarce funding, mentors, seats,
            lab hours, and cloud credits — while keeping humans in final control.
          </p>
          <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap' }}>
            {user ? (
              <Link
                to={
                  user.role === 'admin'
                    ? '/admin/cohorts'
                    : user.role === 'mentor'
                      ? '/mentor'
                      : '/founder/startup'
                }
                className="btn btn-primary"
              >
                Open {user.role} workspace
              </Link>
            ) : (
              <>
                <Link to="/signup" className="btn btn-primary">
                  Apply as Founder
                </Link>
                <Link to="/login" className="btn">
                  Sign In
                </Link>
                <Link to="/signup-mentor" className="btn">
                  Mentor Invite Signup
                </Link>
              </>
            )}
          </div>
        </div>
        <div className="col-4 card" style={{ textAlign: 'center' }}>
          <GrowthRings name="Sample Startup" kpis={DEMO_KPIS} healthCategory="healthy" size={120} showLabel />
          <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: '0.75rem' }}>
            <strong>Growth Rings Identity:</strong> each concentric ring represents one incubation month;
            thickness scales with revenue, and the outer rim signals portfolio health.
          </p>
        </div>
      </section>

      <section className="grid-12" style={{ marginBottom: '1.5rem' }}>
        <div className="col-6 card">
          <h3>Problem Statement</h3>
          <p style={{ color: 'var(--text-muted)' }}>
            Incubator managers review dozens of early-stage applications with inconsistent rubrics,
            detect cash-out risks too late, and distribute fixed budgets and mentor hours by intuition
            rather than measurable marginal impact.
          </p>
        </div>
        <div className="col-6 card">
          <h3>Proposed Solution</h3>
          <p style={{ color: 'var(--text-muted)' }}>
            IncubAI combines a pure-JavaScript L2-regularized Logistic Regression model with log-odds
            explanations, 5,000-path Monte Carlo runway simulation, a weighted 0–100 health score, and
            exact Knapsack, Min-Cost Flow, and Water-Filling solvers.
          </p>
        </div>
      </section>

      <section className="grid-12" style={{ marginBottom: '1.5rem' }}>
        <div className="col-4 card">
          <h3>1. Transparent AI Prediction</h3>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
            Trained from scratch with stratified 80/20 splitting, L2 regularization, ROC AUC, Brier
            score, and 10-bin calibration. Protected attributes are strictly excluded.
          </p>
        </div>
        <div className="col-4 card">
          <h3>2. Runway & Health Signals</h3>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
            Monte Carlo simulation estimates P10, P50, and P90 runway over 24 months. Early-warning
            flags catch consecutive revenue drops, low milestones, and stale mentoring.
          </p>
        </div>
        <div className="col-4 card">
          <h3>3. Strategic Optimization</h3>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
            Multiple-Choice Knapsack allocates funding, Min-Cost Max-Flow matches mentors by skill and
            capacity, and Weighted Max-Min Water-Filling distributes seats, lab hours, and cloud credits.
          </p>
        </div>
      </section>

      <section className="card">
        <h3>Honest Limitations & Human-in-the-Loop</h3>
        <DataSourceBadge
          dataSource="synthetic"
          disclaimer="Decision support only. Initial training records are synthetic until real cohort outcomes are imported."
        />
        <ul style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginTop: '0.6rem' }}>
          <li>Model scores never auto-accept or auto-reject a startup; admins must provide a written reason.</li>
          <li>Founders never see internal model probabilities, only application status and mentor/admin feedback.</li>
          <li>Correlation in historical data does not imply causation; small cohorts have natural variance.</li>
        </ul>
      </section>
    </main>
  );
}
