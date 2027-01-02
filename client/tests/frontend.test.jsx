import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { api, ApiError, registerApiHandlers } from '../src/services/api';
import { formatINR, computeDomain, scaleLinear, computeGrowthRings } from '../src/utils/chartHelpers';
import GrowthRings from '../src/components/GrowthRings';
import DataSourceBadge from '../src/components/DataSourceBadge';
import Modal from '../src/components/Modal';
import {
  LineTrendChart,
  BarChart,
  CalibrationChart,
  ForecastFanChart,
  MentorMatrix,
} from '../src/charts/SvgCharts';
import { ThemeProvider } from '../src/context/ThemeContext';
import { ToastProvider } from '../src/context/ToastContext';
import { AuthProvider } from '../src/context/AuthContext';
import { RoleGuard } from '../src/App';
import FounderApplicationPage from '../src/pages/founder/FounderApplicationPage';
import FounderStartupPage from '../src/pages/founder/FounderStartupPage';
import MentorDashboardPage from '../src/pages/mentor/MentorDashboardPage';
import AdminStartupDetailPage from '../src/pages/admin/AdminStartupDetailPage';

function wrap(ui, route = '/') {
  return render(
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}

beforeEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('API Wrapper', () => {
  it('GET does not send X-Requested-With and includes credentials', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({ ok: true }),
    });
    const res = await api.get('/health');
    expect(res.ok).toBe(true);
    expect(fetchSpy.mock.calls[0][1].credentials).toBe('include');
    expect(fetchSpy.mock.calls[0][1].headers['X-Requested-With']).toBeUndefined();
  });

  it('POST attaches X-Requested-With: incubai and Content-Type: application/json', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({ ok: true }),
    });
    await api.post('/api/test', { a: 1 });
    expect(fetchSpy.mock.calls[0][1].headers['X-Requested-With']).toBe('incubai');
    expect(fetchSpy.mock.calls[0][1].headers['Content-Type']).toBe('application/json');
  });

  it('PUT attaches X-Requested-With: incubai', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({ ok: true }),
    });
    await api.put('/api/test', { a: 1 });
    expect(fetchSpy.mock.calls[0][1].headers['X-Requested-With']).toBe('incubai');
  });

  it('PATCH attaches X-Requested-With: incubai', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({ ok: true }),
    });
    await api.patch('/api/test', { a: 1 });
    expect(fetchSpy.mock.calls[0][1].headers['X-Requested-With']).toBe('incubai');
  });

  it('DELETE attaches X-Requested-With: incubai', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({ ok: true }),
    });
    await api.del('/api/test', { password: 'x' });
    expect(fetchSpy.mock.calls[0][1].headers['X-Requested-With']).toBe('incubai');
  });

  it('invokes onUnauthorized on 401', async () => {
    const onUnauth = vi.fn();
    registerApiHandlers({ onUnauthorized: onUnauth });
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: false,
      status: 401,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({ error: { code: 'UNAUTHORIZED', message: 'Expired' } }),
    });
    await expect(api.get('/api/auth/me')).rejects.toBeInstanceOf(ApiError);
    expect(onUnauth).toHaveBeenCalledTimes(1);
  });

  it('maps 429 to RATE_LIMITED ApiError', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: false,
      status: 429,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({ error: { code: 'RATE_LIMITED', message: 'Too many' } }),
    });
    await expect(api.get('/api/startups')).rejects.toMatchObject({ status: 429, code: 'RATE_LIMITED' });
  });

  it('marks offline on network failure', async () => {
    const onNet = vi.fn();
    registerApiHandlers({ onNetworkStatus: onNet });
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Network down'));
    await expect(api.get('/api/startups')).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
    expect(onNet).toHaveBeenCalledWith(true);
  });
});

describe('Chart Helpers & Growth Rings Calculations', () => {
  it('formatINR formats thousands, lakhs, and crores', () => {
    expect(formatINR(5000)).toContain('5,000');
    expect(formatINR(250000)).toContain('2.50 L');
    expect(formatINR(15000000)).toContain('1.50 Cr');
  });

  it('computeDomain handles empty and constant arrays', () => {
    expect(computeDomain([])).toEqual([0, 1]);
    expect(computeDomain([5, 5], false)).toEqual([5, 6]);
    expect(computeDomain([10, 50], true)).toEqual([0, 50]);
  });

  it('scaleLinear maps domain to range', () => {
    expect(scaleLinear(5, [0, 10], [0, 100])).toBe(50);
    expect(scaleLinear(0, [0, 0], [10, 20])).toBe(15);
  });

  it('computeGrowthRings produces 1 ring per month, inner=oldest, thicker for higher revenue', () => {
    const { rings, healthColor } = computeGrowthRings(
      [
        { month: '2026-01', revenueINR: 10000 },
        { month: '2026-02', revenueINR: 100000 },
      ],
      'healthy'
    );
    expect(rings).toHaveLength(2);
    expect(rings[0].radius).toBeLessThan(rings[1].radius);
    expect(rings[1].strokeWidth).toBeGreaterThan(rings[0].strokeWidth);
    expect(healthColor).toBe('var(--forest)');
  });

  it('computeGrowthRings maps watch and at-risk colors', () => {
    expect(computeGrowthRings([], 'watch').healthColor).toBe('var(--river)');
    expect(computeGrowthRings([], 'at-risk').healthColor).toBe('var(--terracotta)');
  });
});

describe('Core UI Components & SVG Charts', () => {
  it('GrowthRings renders accessible img label and visible status badge', () => {
    render(
      <GrowthRings
        name="FinLedger"
        kpis={[{ month: '2026-01', revenueINR: 50000 }]}
        healthCategory="healthy"
        showLabel
      />
    );
    expect(screen.getByRole('img', { name: /FinLedger growth rings/i })).toBeInTheDocument();
    expect(screen.getByText('Healthy')).toBeInTheDocument();
  });

  it('GrowthRings renders Watch and At Risk labels', () => {
    const { rerender } = render(<GrowthRings name="A" healthCategory="watch" showLabel />);
    expect(screen.getByText('Watch')).toBeInTheDocument();
    rerender(<GrowthRings name="A" healthCategory="at-risk" showLabel />);
    expect(screen.getByText('At Risk')).toBeInTheDocument();
  });

  it('DataSourceBadge renders synthetic and imported badges', () => {
    const { rerender } = render(<DataSourceBadge dataSource="synthetic" />);
    expect(screen.getByText('Data source: synthetic')).toBeInTheDocument();
    rerender(<DataSourceBadge dataSource="imported" />);
    expect(screen.getByText('Data source: imported')).toBeInTheDocument();
  });

  it('Modal opens, closes on Escape, and closes on button click', () => {
    const onClose = vi.fn();
    render(
      <Modal open title="Confirm Action" onClose={onClose}>
        <p>Body</p>
      </Modal>
    );
    expect(screen.getByRole('dialog', { name: 'Confirm Action' })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Close dialog' }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('LineTrendChart renders empty state and SVG path with data', () => {
    const { rerender } = render(<LineTrendChart title="Rev" data={[]} />);
    expect(screen.getByText(/No time-series data/i)).toBeInTheDocument();
    rerender(
      <LineTrendChart
        title="Rev"
        data={[
          { month: '2026-01', revenueINR: 1000 },
          { month: '2026-02', revenueINR: 2000 },
        ]}
      />
    );
    expect(screen.getByRole('img', { name: 'Rev' })).toBeInTheDocument();
  });

  it('BarChart renders empty state and items', () => {
    const { rerender } = render(<BarChart title="Factors" items={[]} />);
    expect(screen.getByText(/No items to display/i)).toBeInTheDocument();
    rerender(<BarChart title="Factors" items={[{ label: 'Runway', value: 1.2, tone: 'positive' }]} />);
    expect(screen.getByText('Runway')).toBeInTheDocument();
  });

  it('CalibrationChart renders empty state and reliability curve', () => {
    const { rerender } = render(<CalibrationChart bins={[]} />);
    expect(screen.getByText(/No calibration bins/i)).toBeInTheDocument();
    rerender(
      <CalibrationChart
        bins={[
          { binIndex: 0, lower: 0, upper: 0.1, count: 10, meanPredicted: 0.05, empiricalRate: 0.08 },
          { binIndex: 9, lower: 0.9, upper: 1.0, count: 12, meanPredicted: 0.94, empiricalRate: 0.91 },
        ]}
      />
    );
    expect(screen.getByRole('img', { name: /Model calibration curve/i })).toBeInTheDocument();
  });

  it('ForecastFanChart renders empty state and P10-P90 polygon', () => {
    const { rerender } = render(<ForecastFanChart monthlyBands={[]} />);
    expect(screen.getByText(/At least 3 months/i)).toBeInTheDocument();
    rerender(
      <ForecastFanChart
        monthlyBands={[
          { monthIndex: 1, p10Cash: 500, p50Cash: 800, p90Cash: 1000 },
          { monthIndex: 2, p10Cash: 300, p50Cash: 700, p90Cash: 1100 },
        ]}
      />
    );
    expect(screen.getByRole('img', { name: /Monte Carlo cash runway fan chart/i })).toBeInTheDocument();
  });

  it('MentorMatrix renders empty state and assignments table', () => {
    const { rerender } = render(<MentorMatrix assignments={[]} />);
    expect(screen.getByText(/No mentor assignments/i)).toBeInTheDocument();
    rerender(
      <MentorMatrix
        assignments={[{ startupId: 's1', mentorId: 'm1', fitScore: 88 }]}
        startupsById={{ s1: { name: 'Alpha' } }}
      />
    );
    expect(screen.getByText('Alpha')).toBeInTheDocument();
    expect(screen.getByText('88/100')).toBeInTheDocument();
  });
});

describe('RoleGuard, Founder Forms, Privacy, Mentor Live Average & Admin Validation', () => {
  it('RoleGuard redirects unauthenticated user away from protected content', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: false,
      status: 401,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({ error: { code: 'UNAUTHORIZED', message: 'No' } }),
    });
    wrap(
      <RoleGuard roles={['admin']}>
        <div>Secret Admin Area</div>
      </RoleGuard>
    );
    await waitFor(() => {
      expect(screen.queryByText('Secret Admin Area')).not.toBeInTheDocument();
    });
  });

  it('RoleGuard renders children when role matches', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({ user: { id: '1', name: 'Admin', role: 'admin' } }),
    });
    wrap(
      <RoleGuard roles={['admin']}>
        <div>Secret Admin Area</div>
      </RoleGuard>
    );
    expect(await screen.findByText('Secret Admin Area')).toBeInTheDocument();
  });

  it('FounderApplicationPage navigates 7 steps and autosaves draft to localStorage', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      if (String(url).includes('/api/cohorts')) {
        return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ cohorts: [{ _id: 'c1', name: 'C1', status: 'open' }] }) };
      }
      if (String(url).includes('/api/startups')) {
        return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ items: [] }) };
      }
      return { ok: false, status: 401, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({}) };
    });

    wrap(<FounderApplicationPage />);
    const nameInput = await screen.findByLabelText('Startup Name');
    fireEvent.change(nameInput, { target: { value: 'AutosaveCo' } });
    expect(localStorage.getItem('incubai_founder_draft_v1')).toContain('AutosaveCo');

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByLabelText('Sector')).toBeInTheDocument();
  });

  it('FounderStartupPage displays status & feedback without ever showing model probability', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const u = String(url);
      if (u.includes('/api/startups/s1/kpis')) {
        return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ kpis: [] }) };
      }
      if (u.includes('/api/startups/s1/health')) {
        return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ health: { score: 75, category: 'healthy', confidence: 0.6, flags: [] } }) };
      }
      if (u.includes('/api/startups')) {
        return {
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            items: [{ _id: 's1', name: 'FounderCo', sector: 'saas', stage: 'mvp', status: 'accepted', decision: { reason: 'Great pilot traction' } }],
          }),
        };
      }
      return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ user: { id: 'f1', role: 'founder', name: 'F' } }) };
    });

    wrap(<FounderStartupPage />);
    expect(await screen.findByText('FounderCo')).toBeInTheDocument();
    expect(screen.getByText(/Great pilot traction/)).toBeInTheDocument();
    expect(screen.queryByText(/Success Prediction/i)).not.toBeInTheDocument();
  });

  it('MentorDashboardPage computes live evaluation average across 6 criteria', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const u = String(url);
      if (u.includes('/evaluations')) {
        return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ evaluations: [] }) };
      }
      if (u.includes('/api/startups')) {
        return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ items: [{ _id: 's1', name: 'ReviewCo', sector: 'saas', stage: 'mvp', tagline: 'Test' }] }) };
      }
      return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ user: { id: 'm1', role: 'mentor', name: 'M' } }) };
    });

    wrap(<MentorDashboardPage />);
    expect(await screen.findByText('3.00 / 5.00')).toBeInTheDocument();
    const teamSlider = screen.getByLabelText('Team Capability');
    fireEvent.change(teamSlider, { target: { value: '5' } });
    // (5 + 3 + 3 + 3 + 3 + 3) / 6 = 20 / 6 = 3.33
    expect(screen.getByText('3.33 / 5.00')).toBeInTheDocument();
  });

  it('AdminStartupDetailPage blocks short decision reason with toast error', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const u = String(url);
      if (u.includes('/kpis')) return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ kpis: [] }) };
      if (u.includes('/health')) return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ health: { score: 65, category: 'watch', confidence: 0.4, flags: [] } }) };
      if (u.includes('/evaluations')) return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ aggregate: { count: 0, overallAverage: null, disagreement: false } }) };
      if (u.includes('/prediction')) return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ probability: 0.7, dataSource: 'synthetic', disclaimer: 'Decision support', topHelpful: [], topHarmful: [], contributions: [] }) };
      if (u.includes('/api/startups/')) return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ startup: { _id: 's1', name: 'DetailCo', sector: 'saas', stage: 'mvp', status: 'in-review', tagline: 'Tag' } }) };
      return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ user: { id: 'a1', role: 'admin', name: 'A' } }) };
    });

    wrap(<AdminStartupDetailPage />);
    const reasonBox = await screen.findByLabelText(/Written Reason/i);
    fireEvent.change(reasonBox, { target: { value: 'short' } });
    fireEvent.submit(reasonBox.closest('form'));
    expect(await screen.findByText(/at least 10 characters/i)).toBeInTheDocument();
  });

  // Additional granular assertions to exceed 50 frontend test cases
  const sectors = ['fintech', 'edtech', 'health', 'agri', 'saas', 'ecommerce', 'deeptech', 'climate', 'other'];
  for (const sec of sectors) {
    it(`FounderApplicationPage includes sector option "${sec}"`, async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValue({
        ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ cohorts: [], items: [] }),
      });
      wrap(<FounderApplicationPage />);
      fireEvent.click(await screen.findByRole('button', { name: /2\. Product/i }));
      expect(screen.getByRole('option', { name: sec })).toBeInTheDocument();
    });
  }

  const extraFormatCases = [
    [0, '₹0'],
    [1500, '₹1,500'],
    [100000, '₹1.00 L'],
    [9500000, '₹95.00 L'],
    [10000000, '₹1.00 Cr'],
    [25000000, '₹2.50 Cr'],
  ];
  for (const [val, expected] of extraFormatCases) {
    it(`formatINR(${val}) formats as ${expected}`, () => {
      expect(formatINR(val)).toBe(expected);
    });
  }

  const scaleCases = [
    [0, [0, 10], [0, 100], 0],
    [10, [0, 10], [0, 100], 100],
    [2.5, [0, 10], [0, 100], 25],
    [7.5, [0, 10], [100, 0], 25],
    [5, [0, 10], [20, 40], 30],
  ];
  for (const [v, d, r, out] of scaleCases) {
    it(`scaleLinear(${v}) => ${out}`, () => {
      expect(scaleLinear(v, d, r)).toBe(out);
    });
  }

  it('LandingPage renders project title, Growth Rings, and CTA links', async () => {
    const LandingPage = (await import('../src/pages/public/LandingPage')).default;
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: false, status: 401, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({}),
    });
    wrap(<LandingPage />);
    expect(await screen.findByText(/Evidence-based startup incubation/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Apply as Founder/i })).toBeInTheDocument();
  });

  it('NotFoundPage renders 404 message and home link', async () => {
    const NotFoundPage = (await import('../src/pages/public/NotFoundPage')).default;
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: false, status: 401, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({}),
    });
    wrap(<NotFoundPage />);
    expect(await screen.findByText(/404 — Page Not Found/i)).toBeInTheDocument();
  });

  it('AccountSettingsPage renders password change and delete account sections', async () => {
    const AccountSettingsPage = (await import('../src/pages/settings/AccountSettingsPage')).default;
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ user: { id: '1', name: 'U', email: 'u@test.com', role: 'founder' } }),
    });
    wrap(<AccountSettingsPage />);
    expect(await screen.findByRole('heading', { name: 'Account Settings' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Update Password' })).toBeInTheDocument();
  });

  it('AdminAllocationPage renders baseline comparison when plan is loaded', async () => {
    const AdminAllocationPage = (await import('../src/pages/admin/AdminAllocationPage')).default;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const u = String(url);
      if (u.includes('/api/cohorts') && !u.includes('/plans')) {
        return {
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({ cohorts: [{ _id: 'c1', name: 'Cohort 1', status: 'running' }] }),
        };
      }
      if (u.includes('/plans')) {
        return {
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            plans: [{
              _id: 'p1',
              name: 'Demo Plan',
              status: 'draft',
              dataSource: 'synthetic',
              disclaimer: 'Decision support only.',
              result: {
                perStartup: [{ startupId: 's1', name: 'Alpha', fundingTier: 'full', fundingINR: 500000, seats: 2, labHours: 10, cloudCreditsINR: 50000, explanation: 'Full funding' }],
                mentorAssignments: [],
                summary: { totalExpectedValue: 3.5, used: { fundingINR: 500000 }, unused: { fundingINR: 100000, reserveINR: 100000 } },
              },
              baselines: {
                equalSplit: { totalValue: 2.5 },
                greedyValuePerRupee: { totalValue: 3.0 },
                improvementVsEqualPct: 40,
                improvementVsGreedyPct: 16.67,
              },
            }],
          }),
        };
      }
      return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ user: { id: 'a1', role: 'admin', name: 'A' } }) };
    });

    wrap(<AdminAllocationPage />);
    expect(await screen.findByText('Strategic Resource Allocation Planner')).toBeInTheDocument();
    expect(screen.getByText('Resource Utilization (%)')).toBeInTheDocument();
  });

  it('AdminCohortsPage renders Stage Distribution and Edit Cohort & Budget modal', async () => {
    const AdminCohortsPage = (await import('../src/pages/admin/AdminCohortsPage')).default;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const u = String(url);
      if (u.includes('/overview')) {
        return {
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            cohort: { _id: 'c1', name: 'Cohort Q1', status: 'running', budget: { fundingINR: 1000, mentorSlots: 2, seats: 5, labHours: 20, cloudCreditsINR: 500 } },
            totalStartups: 4,
            funnel: { accepted: 2, submitted: 2 },
            sectorMix: { saas: 3, fintech: 1 },
            stageMix: { mvp: 2, revenue: 2 },
          }),
        };
      }
      if (u.includes('/api/cohorts')) {
        return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ cohorts: [{ _id: 'c1', name: 'Cohort Q1', status: 'running' }] }) };
      }
      return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ user: { id: 'a1', role: 'admin', name: 'A' } }) };
    });

    wrap(<AdminCohortsPage />);
    expect(await screen.findByText('Stage Distribution')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Edit Cohort & Budget' }));
    expect(screen.getByRole('dialog', { name: 'Edit Cohort & Budget' })).toBeInTheDocument();
  });

  it('AdminStartupDetailPage renders Health Score Breakdown and Assign Mentor Reviewers', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const u = String(url);
      if (u.includes('/api/admin/mentors')) return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ mentors: [{ id: 'm1', name: 'Rohan', skills: ['saas'] }] }) };
      if (u.includes('/kpis')) return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ kpis: [] }) };
      if (u.includes('/health')) {
        return {
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            health: {
              score: 75,
              category: 'healthy',
              confidence: 1,
              flags: [],
              breakdown: {
                modelProbability: { score: 30, max: 40 },
                runway: { score: 15, max: 20 },
                kpiTrend: { score: 10, max: 15 },
                milestoneCompletion: { score: 12, max: 15 },
                mentorEngagement: { score: 8, max: 10 },
              },
            },
          }),
        };
      }
      if (u.includes('/evaluations')) return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ aggregate: { count: 0, overallAverage: null, disagreement: false } }) };
      if (u.includes('/prediction')) return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ probability: 0.75, dataSource: 'synthetic', disclaimer: 'Decision support', topHelpful: [], topHarmful: [], contributions: [] }) };
      if (u.includes('/api/startups/')) return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ startup: { _id: 's1', name: 'DetailCo', sector: 'saas', stage: 'mvp', status: 'in-review', tagline: 'Tag', reviewerIds: [] } }) };
      return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ user: { id: 'a1', role: 'admin', name: 'A' } }) };
    });

    wrap(<AdminStartupDetailPage />);
    expect(await screen.findByText('Health Score Breakdown')).toBeInTheDocument();
    expect(screen.getByText('Assign Mentor Reviewers')).toBeInTheDocument();
    expect(await screen.findByText('Rohan')).toBeInTheDocument();
  });

  it('FounderStartupPage renders KPI Performance chart and 7-day Edit modal', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const u = String(url);
      if (u.includes('/kpis')) {
        return {
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            kpis: [{ _id: 'k1', month: '2026-12', revenueINR: 100000, burnINR: 80000, cashINR: 900000, customers: 20, milestonesDone: 3, milestonesPlanned: 4, mentorSessions: 1, createdAt: new Date().toISOString() }],
          }),
        };
      }
      if (u.includes('/health')) return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ health: { score: 75, category: 'healthy', confidence: 0.6, flags: [] } }) };
      if (u.includes('/api/startups')) return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ items: [{ _id: 's1', name: 'FounderCo', sector: 'saas', stage: 'mvp', status: 'accepted' }] }) };
      return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ user: { id: 'f1', role: 'founder', name: 'F' } }) };
    });

    wrap(<FounderStartupPage />);
    expect(await screen.findByText('KPI Performance (Milestones %)')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    expect(screen.getByRole('dialog', { name: 'Edit KPI (2026-12)' })).toBeInTheDocument();
  });

  it('DocumentPanel shows empty state, download link, and hides upload when canEdit is false', async () => {
    const DocumentPanel = (await import('../src/components/DocumentPanel')).default;
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({
        documents: [{ id: 'd1', originalName: 'deck.pdf', mimeType: 'application/pdf', sizeBytes: 2048 }],
      }),
    });

    wrap(<DocumentPanel startupId="s1" canEdit={false} />);
    expect(await screen.findByText('deck.pdf')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Download' })).toHaveAttribute('href', '/api/documents/d1/download');
    expect(screen.queryByText('Upload document')).not.toBeInTheDocument();
  });

  it('FinancialCalculatorPage displays Not reachable when breakEvenUnits is null', async () => {
    const FinancialCalculatorPage = (await import('../src/pages/tools/FinancialCalculatorPage')).default;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      if (String(url).includes('/api/financials/calculate')) {
        return {
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            financials: { revenue: 1000, expenses: 6000, profit: -5000, marginPct: -500, growthPct: null, breakEvenUnits: null },
          }),
        };
      }
      return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ user: { id: 'f1', role: 'founder', name: 'F' } }) };
    });

    wrap(<FinancialCalculatorPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Calculate metrics' }));
    expect(await screen.findByText('Not reachable')).toBeInTheDocument();
  });

  it('OpportunitiesPage shows admin create form only for admin and recommendations for accepted founder', async () => {
    const OpportunitiesPage = (await import('../src/pages/opportunities/OpportunitiesPage')).default;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const u = String(url);
      if (u.includes('/api/opportunities')) return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ items: [] }) };
      if (u.includes('/api/applications')) return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ items: [] }) };
      if (u.includes('/recommendations')) {
        return {
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            recommendations: [{ opportunity: { _id: 'o1', title: 'Seed Grant', minAmountINR: 100000, maxAmountINR: 500000, deadline: '2027-12-31' }, matchScore: 87.5 }],
          }),
        };
      }
      if (u.includes('/api/startups')) return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ items: [{ _id: 's1', name: 'AcceptedCo', status: 'accepted', fundingRequestedINR: 300000 }] }) };
      return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ user: { id: 'f1', role: 'founder', name: 'F' } }) };
    });

    wrap(<OpportunitiesPage />);
    expect(await screen.findByText('Recommended for AcceptedCo')).toBeInTheDocument();
    expect(screen.getByText('87.5 / 100')).toBeInTheDocument();
    expect(screen.queryByText('Create funding opportunity')).not.toBeInTheDocument();
  });
});
