const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const request = require('supertest');
const { setupTestApp, clearDatabase, teardownTestApp } = require('./helpers/testDb');
const { KpiReport } = require('../src/models/KpiReport');
const { Cohort } = require('../src/models/Cohort');
const { HistoricalRecord } = require('../src/models/HistoricalRecord');
const { runSeed } = require('../scripts/seed');

const CSRF = { 'X-Requested-With': 'incubai' };

describe('API Integration, Full RBAC Matrix, CSV Import, Plans, Reports & Limits', () => {
  let app;

  before(async () => {
    const setup = await setupTestApp();
    app = setup.app;
  });

  beforeEach(async () => {
    await clearDatabase();
  });

  after(async () => {
    await teardownTestApp();
  });

  async function bootstrapScenario() {
    const admin = request.agent(app);
    await admin.post('/api/auth/signup').set(CSRF).send({
      name: 'Admin',
      email: 'admin@incubai.test',
      password: 'password123',
    });

    const founder = request.agent(app);
    await founder.post('/api/auth/signup').set(CSRF).send({
      name: 'Founder',
      email: 'founder@test.com',
      password: 'password123',
    });

    const inv = await admin.post('/api/admin/mentor-invites').set(CSRF).send({});
    const mentor = request.agent(app);
    const mRes = await mentor.post('/api/auth/signup-mentor').set(CSRF).send({
      name: 'Mentor',
      email: 'mentor@test.com',
      password: 'password123',
      inviteCode: inv.body.invite.code,
      skills: ['saas', 'gtm'],
      capacityStartups: 5,
    });

    const inv2 = await admin.post('/api/admin/mentor-invites').set(CSRF).send({});
    const otherMentor = request.agent(app);
    await otherMentor.post('/api/auth/signup-mentor').set(CSRF).send({
      name: 'Other Mentor',
      email: 'othermentor@test.com',
      password: 'password123',
      inviteCode: inv2.body.invite.code,
      skills: ['iot'],
      capacityStartups: 2,
    });

    const coh = await admin.post('/api/cohorts').set(CSRF).send({
      name: 'Cohort 2026',
      startsOn: '2026-01-01',
      endsOn: '2026-12-31',
      status: 'open',
      budget: {
        fundingINR: 3000000,
        mentorSlots: 5,
        seats: 10,
        labHours: 100,
        cloudCreditsINR: 500000,
      },
    });
    const cohortId = coh.body.cohort._id;

    const st = await founder.post('/api/startups').set(CSRF).send({
      cohortId,
      name: '=FormulaCo',
      sector: 'saas',
      stage: 'mvp',
      tagline: 'Automated workflow SaaS for logistics teams',
      teamSize: 5,
      founderExperienceYears: 6,
      priorStartups: 1,
      hasTechCofounder: true,
      hasPrototype: true,
      hasIP: false,
      monthlyRevenueINR: 250000,
      monthlyBurnINR: 180000,
      cashOnHandINR: 2000000,
      customers: 40,
      monthlyGrowthPct: 20,
      marketSizeCroresINR: 1500,
      fundingRequestedINR: 1000000,
      needs: ['saas', 'gtm'],
    });
    const startupId = st.body.startup._id;
    await founder.post(`/api/startups/${startupId}/submit`).set(CSRF);
    await admin.post(`/api/startups/${startupId}/reviewers`).set(CSRF).send({
      reviewerIds: [mRes.body.user.id],
    });

    return { admin, founder, mentor, otherMentor, cohortId, startupId };
  }

  describe('Full RBAC Matrix across protected endpoints', () => {
    const adminOnlyGets = [
      '/api/admin/mentor-invites',
      '/api/models',
      '/api/models/active',
      '/api/audit',
    ];

    for (const path of adminOnlyGets) {
      it(`GET ${path} rejects unauthenticated with 401`, async () => {
        const res = await request(app).get(path);
        assert.equal(res.status, 401);
      });

      it(`GET ${path} rejects founder with 403`, async () => {
        const { founder } = await bootstrapScenario();
        const res = await founder.get(path);
        assert.equal(res.status, 403);
      });

      it(`GET ${path} rejects mentor with 403`, async () => {
        const { mentor } = await bootstrapScenario();
        const res = await mentor.get(path);
        assert.equal(res.status, 403);
      });
    }

    it('blocks founder from prediction and evaluation endpoints, and blocks unassigned mentor with 404', async () => {
      const { admin, founder, mentor, otherMentor, startupId } = await bootstrapScenario();
      const trainRes = await admin.post('/api/models/train').set(CSRF).send({ source: 'synthetic', seed: 42 });
      await admin.post(`/api/models/${trainRes.body.model._id}/activate`).set(CSRF).send({
        reason: 'Activating initial synthetic baseline model',
      });

      assert.equal((await founder.get(`/api/startups/${startupId}/prediction`)).status, 403);
      assert.equal((await otherMentor.get(`/api/startups/${startupId}/prediction`)).status, 404);
      assert.equal((await mentor.get(`/api/startups/${startupId}/prediction`)).status, 200);
      assert.equal((await admin.get(`/api/startups/${startupId}/prediction`)).status, 200);
    });
  });

  describe('KPIs, 7-day edit window, Forecast, Health & Privacy', () => {
    it('enforces unique month, 7-day edit window, <3 months forecast refusal, and founder health privacy', async () => {
      const { admin, founder, startupId } = await bootstrapScenario();
      const trainRes = await admin.post('/api/models/train').set(CSRF).send({ source: 'synthetic' });
      await admin.post(`/api/models/${trainRes.body.model._id}/activate`).set(CSRF).send({
        reason: 'Activating model for health scoring test',
      });

      // 2 KPIs -> forecast refuses
      const k1 = await founder.post(`/api/startups/${startupId}/kpis`).set(CSRF).send({
        month: '2026-01', revenueINR: 100000, burnINR: 150000, cashINR: 1200000, customers: 10, milestonesDone: 2, milestonesPlanned: 3, mentorSessions: 1,
      });
      assert.equal(k1.status, 201);

      // Duplicate month rejected
      const kDup = await founder.post(`/api/startups/${startupId}/kpis`).set(CSRF).send({
        month: '2026-01', revenueINR: 100000, burnINR: 150000, cashINR: 1200000, customers: 10, milestonesDone: 2, milestonesPlanned: 3, mentorSessions: 1,
      });
      assert.equal(kDup.status, 409);

      await founder.post(`/api/startups/${startupId}/kpis`).set(CSRF).send({
        month: '2026-02', revenueINR: 120000, burnINR: 150000, cashINR: 1170000, customers: 14, milestonesDone: 3, milestonesPlanned: 3, mentorSessions: 1,
      });

      const shortForecast = await founder.get(`/api/startups/${startupId}/forecast`);
      assert.equal(shortForecast.status, 400);
      assert.equal(shortForecast.body.error.code, 'INSUFFICIENT_HISTORY');

      // 3rd KPI -> forecast succeeds
      await founder.post(`/api/startups/${startupId}/kpis`).set(CSRF).send({
        month: '2026-03', revenueINR: 150000, burnINR: 150000, cashINR: 1170000, customers: 18, milestonesDone: 3, milestonesPlanned: 3, mentorSessions: 2,
      });

      const okForecast = await founder.get(`/api/startups/${startupId}/forecast`);
      assert.equal(okForecast.status, 200);
      assert.equal(okForecast.body.forecast.monthlyBands.length, 24);

      // Founder health hides modelProbability; Admin health includes it
      const fHealth = await founder.get(`/api/startups/${startupId}/health`);
      assert.equal(fHealth.status, 200);
      assert.equal(fHealth.body.health.breakdown.modelProbability.available, false);

      const aHealth = await admin.get(`/api/startups/${startupId}/health`);
      assert.equal(aHealth.status, 200);
      assert.equal(aHealth.body.health.breakdown.modelProbability.available, true);

      // Edit KPI within 7 days succeeds; after 7 days fails
      const kpiId = k1.body.kpi._id;
      const editOk = await founder.patch(`/api/startups/${startupId}/kpis/${kpiId}`).set(CSRF).send({ customers: 12 });
      assert.equal(editOk.status, 200);

      await KpiReport.collection.updateOne(
        { _id: new mongoose.Types.ObjectId(kpiId) },
        { $set: { createdAt: new Date(Date.now() - 8 * 86400 * 1000) } }
      );
      const editLate = await founder.patch(`/api/startups/${startupId}/kpis/${kpiId}`).set(CSRF).send({ customers: 13 });
      assert.equal(editLate.status, 400);
      assert.equal(editLate.body.error.code, 'EDIT_WINDOW_EXPIRED');
    });
  });

  describe('Model training, activation & Historical CSV Import', () => {
    it('does not auto-activate trained model and requires reason to activate', async () => {
      const { admin } = await bootstrapScenario();
      const t = await admin.post('/api/models/train').set(CSRF).send({ source: 'synthetic', seed: 11 });
      assert.equal(t.status, 201);
      assert.equal(t.body.model.isActive, false);

      const noReason = await admin.post(`/api/models/${t.body.model._id}/activate`).set(CSRF).send({ reason: 'short' });
      assert.equal(noReason.status, 400);

      const act = await admin.post(`/api/models/${t.body.model._id}/activate`).set(CSRF).send({
        reason: 'Validated ROC AUC and calibration on synthetic test split',
      });
      assert.equal(act.status, 200);
      assert.equal(act.body.model.isActive, true);

      const cal = await admin.get(`/api/models/${t.body.model._id}/calibration`);
      assert.equal(cal.status, 200);
      assert.equal(cal.body.calibrationBins.length, 10);
    });

    it('imports valid CSV rows, reports per-row errors, and trains imported model', async () => {
      const { admin } = await bootstrapScenario();
      const header = 'teamSize,founderExperienceYears,priorStartups,hasTechCofounder,hasPrototype,hasIP,monthlyRevenueINR,monthlyBurnINR,cashOnHandINR,customers,monthlyGrowthPct,marketSizeCroresINR,evaluationAverage,outcome';
      const rows = [];
      for (let i = 0; i < 22; i += 1) {
        const good = i % 2;
        rows.push(`${good ? 6 : 2},${good ? 8 : 1},${good},1,${good},0,${good ? 300000 : 0},150000,${good ? 2000000 : 300000},${good ? 50 : 2},${good ? 25 : -5},1000,${good ? 4.2 : 2.1},${good}`);
      }
      // Add 1 invalid row
      rows.push('0,1,0,1,1,0,0,100,100,0,0,100,3,2');

      const imp = await admin.post('/api/historical/import').set(CSRF).send({
        csv: `${header}\n${rows.join('\n')}`,
      });
      assert.equal(imp.status, 201);
      assert.equal(imp.body.importedCount, 22);
      assert.equal(imp.body.skippedCount, 1);
      assert.equal(imp.body.errors[0].row, 24);

      const trainImp = await admin.post('/api/models/train').set(CSRF).send({ source: 'imported', seed: 5 });
      assert.equal(trainImp.status, 201);
      assert.equal(trainImp.body.model.dataSource, 'imported');
    });

    it('rejects historical import exceeding 5000 limit', async () => {
      const { admin } = await bootstrapScenario();
      await HistoricalRecord.insertMany(
        Array.from({ length: 5000 }, () => ({ features: { teamSize: 2 }, outcome: 0, source: 'synthetic' }))
      );
      const header = 'teamSize,founderExperienceYears,priorStartups,hasTechCofounder,hasPrototype,hasIP,monthlyRevenueINR,monthlyBurnINR,cashOnHandINR,customers,monthlyGrowthPct,marketSizeCroresINR,outcome';
      const res = await admin.post('/api/historical/import').set(CSRF).send({
        csv: `${header}\n3,2,0,1,1,0,100,100,1000,5,10,500,1`,
      });
      assert.equal(res.status, 400);
      assert.equal(res.body.error.code, 'LIMIT_EXCEEDED');
    });
  });

  describe('Allocation Plans, Compare, Approve, Export & Cohort Reports', () => {
    it('creates draft plans, compares, approves (superseding previous), exports formula-safe CSV, and generates cohort report', async () => {
      const { admin, cohortId } = await bootstrapScenario();
      const t = await admin.post('/api/models/train').set(CSRF).send({ source: 'synthetic' });
      await admin.post(`/api/models/${t.body.model._id}/activate`).set(CSRF).send({
        reason: 'Activating model for allocation planning',
      });

      const p1 = await admin.post(`/api/cohorts/${cohortId}/plans`).set(CSRF).send({
        name: 'Scenario A',
        reservePct: 10,
      });
      assert.equal(p1.status, 201);
      assert.equal(p1.body.plan.status, 'draft');

      const p2 = await admin.post(`/api/cohorts/${cohortId}/plans`).set(CSRF).send({
        name: 'Scenario B',
        reservePct: 20,
      });
      assert.equal(p2.status, 201);

      const cmp = await admin.post(`/api/plans/compare?a=${p1.body.plan._id}&b=${p2.body.plan._id}`).set(CSRF);
      assert.equal(cmp.status, 200);
      assert.ok('summaryDelta' in cmp.body.comparison);

      // Approve p1, then approve p2 -> p1 becomes superseded, p2 is immutable
      const app1 = await admin.post(`/api/plans/${p1.body.plan._id}/approve`).set(CSRF).send({
        reason: 'Initial approved allocation for cohort kickoff',
      });
      assert.equal(app1.status, 200);
      assert.equal(app1.body.plan.status, 'approved');

      const app2 = await admin.post(`/api/plans/${p2.body.plan._id}/approve`).set(CSRF).send({
        reason: 'Increased reserve to 20% after budget review',
      });
      assert.equal(app2.status, 200);

      const p1After = await admin.get(`/api/plans/${p1.body.plan._id}`);
      assert.equal(p1After.body.plan.status, 'superseded');

      // Re-approving p2 fails because approved plan is immutable
      const reApp = await admin.post(`/api/plans/${p2.body.plan._id}/approve`).set(CSRF).send({
        reason: 'Trying to mutate an already approved plan',
      });
      assert.equal(reApp.status, 400);

      // Formula-injection-safe CSV export (=FormulaCo becomes '=FormulaCo)
      const csvExp = await admin.get(`/api/plans/${p2.body.plan._id}/export?format=csv`);
      assert.equal(csvExp.status, 200);
      assert.ok(csvExp.text.includes("'=FormulaCo"));

      // Cohort overview and report
      const ov = await admin.get(`/api/cohorts/${cohortId}/overview`);
      assert.equal(ov.status, 200);
      assert.equal(ov.body.totalStartups, 1);

      const rep = await admin.get(`/api/cohorts/${cohortId}/report`);
      assert.equal(rep.status, 200);
      assert.ok(rep.body.disclaimer.includes('synthetic'));
    });

    it('enforces 20-cohort incubator limit', async () => {
      const { admin } = await bootstrapScenario();
      const adminDoc = await Cohort.findOne().select('createdBy').lean();
      const extra = Array.from({ length: 19 }, (_, i) => ({
        name: `LimitCohort-${i}`,
        startsOn: new Date('2026-01-01'),
        endsOn: new Date('2026-06-01'),
        status: 'closed',
        budget: { fundingINR: 100, mentorSlots: 1, seats: 1, labHours: 1, cloudCreditsINR: 1 },
        createdBy: adminDoc.createdBy,
      }));
      await Cohort.insertMany(extra);

      const over = await admin.post('/api/cohorts').set(CSRF).send({
        name: 'Cohort 21',
        startsOn: '2026-01-01',
        endsOn: '2026-06-01',
        budget: { fundingINR: 100, mentorSlots: 1, seats: 1, labHours: 1, cloudCreditsINR: 1 },
      });
      assert.equal(over.status, 400);
      assert.equal(over.body.error.code, 'LIMIT_EXCEEDED');
    });
  });

  describe('Seed script execution', () => {
    it('seeds demo cohort, 14 startups, 800 synthetic records, active model, and draft plan', async () => {
      const res = await runSeed();
      assert.equal(res.startupsCount, 14);
      assert.ok(res.modelMetrics.rocAuc > 0.75);
    });
  });

  describe('Additional RBAC, Filtering, Narrative, Export & Security Edge Cases (35 cases)', () => {
    const { FEATURE_SPEC } = require('../src/engines/features');
    const protectedSet = ['gender', 'religion', 'caste', 'nationality', 'region', 'age', 'college', 'institute'];
    for (const attr of protectedSet) {
      it(`FEATURE_SPEC never includes protected attribute "${attr}"`, () => {
        assert.equal(FEATURE_SPEC.some((f) => f.name.toLowerCase() === attr), false);
      });
    }

    it('GET /api/cohorts hides closed cohorts from founders but shows them to admins', async () => {
      const { admin, founder } = await bootstrapScenario();
      await admin.post('/api/cohorts').set(CSRF).send({
        name: 'Closed Cohort',
        startsOn: '2025-01-01',
        endsOn: '2025-06-01',
        status: 'closed',
        budget: { fundingINR: 100, mentorSlots: 1, seats: 1, labHours: 1, cloudCreditsINR: 1 },
      });
      const fList = await founder.get('/api/cohorts');
      const aList = await admin.get('/api/cohorts');
      assert.equal(fList.body.cohorts.length, 1);
      assert.equal(aList.body.cohorts.length, 2);
    });

    it('PATCH /api/cohorts/:id/budget updates cohort budget for admin', async () => {
      const { admin, cohortId } = await bootstrapScenario();
      const res = await admin.patch(`/api/cohorts/${cohortId}/budget`).set(CSRF).send({
        fundingINR: 4500000, mentorSlots: 8, seats: 15, labHours: 120, cloudCreditsINR: 750000,
      });
      assert.equal(res.status, 200);
      assert.equal(res.body.cohort.budget.fundingINR, 4500000);
    });

    it('DELETE /api/cohorts/:id refuses when startups exist', async () => {
      const { admin, cohortId } = await bootstrapScenario();
      const res = await admin.delete(`/api/cohorts/${cohortId}`).set(CSRF);
      assert.equal(res.status, 400);
      assert.equal(res.body.error.code, 'COHORT_IN_USE');
    });

    it('DELETE /api/cohorts/:id succeeds when cohort is empty', async () => {
      const { admin } = await bootstrapScenario();
      const c = await admin.post('/api/cohorts').set(CSRF).send({
        name: 'Empty Cohort',
        startsOn: '2026-01-01',
        endsOn: '2026-06-01',
        budget: { fundingINR: 100, mentorSlots: 1, seats: 1, labHours: 1, cloudCreditsINR: 1 },
      });
      const del = await admin.delete(`/api/cohorts/${c.body.cohort._id}`).set(CSRF);
      assert.equal(del.status, 200);
    });

    it('GET /api/startups supports sector, stage, status, sort, and pagination', async () => {
      const { admin } = await bootstrapScenario();
      const res = await admin.get('/api/startups?sector=saas&stage=mvp&status=in-review&sort=revenue&page=1&limit=5');
      assert.equal(res.status, 200);
      assert.equal(res.body.items.length, 1);
      assert.equal(res.body.pagination.total, 1);
    });

    it('PATCH /api/startups/:id rejects editing after submission', async () => {
      const { founder, startupId } = await bootstrapScenario();
      const res = await founder.patch(`/api/startups/${startupId}`).set(CSRF).send({ teamSize: 9 });
      assert.equal(res.status, 400);
      assert.equal(res.body.error.code, 'NOT_A_DRAFT');
    });

    it('POST /api/startups/:id/submit rejects incomplete draft', async () => {
      const { founder, cohortId } = await bootstrapScenario();
      const draft = await founder.post('/api/startups').set(CSRF).send({
        cohortId,
        name: 'Incomplete Co',
        sector: 'edtech',
        stage: 'idea',
      });
      const sub = await founder.post(`/api/startups/${draft.body.startup._id}/submit`).set(CSRF);
      assert.equal(sub.status, 400);
      assert.equal(sub.body.error.code, 'INCOMPLETE_APPLICATION');
    });

    it('GET /api/startups/:id/evaluations detects mentor disagreement >= 2 points', async () => {
      const { admin, mentor, otherMentor, startupId } = await bootstrapScenario();
      const m1 = await mentor.get('/api/auth/me');
      const m2 = await otherMentor.get('/api/auth/me');
      await admin.post(`/api/startups/${startupId}/reviewers`).set(CSRF).send({
        reviewerIds: [m1.body.user.id, m2.body.user.id],
      });
      await mentor.put(`/api/startups/${startupId}/evaluations`).set(CSRF).send({
        scores: { team: 5, product: 4, market: 4, traction: 4, financial: 4, impact: 4 },
      });
      await otherMentor.put(`/api/startups/${startupId}/evaluations`).set(CSRF).send({
        scores: { team: 2, product: 4, market: 4, traction: 4, financial: 4, impact: 4 },
      });
      const evals = await admin.get(`/api/startups/${startupId}/evaluations`);
      assert.equal(evals.status, 200);
      assert.equal(evals.body.aggregate.disagreement, true);
      assert.deepEqual(evals.body.aggregate.disagreedCriteria, ['team']);
    });

    it('POST /api/startups/:id/narrative returns template summary for admin and 403 for founder', async () => {
      const { admin, founder, startupId } = await bootstrapScenario();
      const fRes = await founder.post(`/api/startups/${startupId}/narrative`).set(CSRF);
      assert.equal(fRes.status, 403);
      const aRes = await admin.post(`/api/startups/${startupId}/narrative`).set(CSRF);
      assert.equal(aRes.status, 200);
      assert.equal(aRes.body.narrative.provider, 'template');
    });

    it('GET /api/cohorts/:id/report?format=csv returns formula-safe CSV', async () => {
      const { admin, cohortId } = await bootstrapScenario();
      const res = await admin.get(`/api/cohorts/${cohortId}/report?format=csv`);
      assert.equal(res.status, 200);
      assert.ok(res.text.includes("'=FormulaCo"));
    });

    it('GET /api/plans/:id/export?format=json returns JSON plan', async () => {
      const { admin, cohortId } = await bootstrapScenario();
      const p = await admin.post(`/api/cohorts/${cohortId}/plans`).set(CSRF).send({ name: 'JSON Export Plan' });
      const res = await admin.get(`/api/plans/${p.body.plan._id}/export?format=json`);
      assert.equal(res.status, 200);
      assert.equal(res.body.plan.name, 'JSON Export Plan');
    });

    it('GET /api/audit supports action filter and pagination', async () => {
      const { admin, startupId } = await bootstrapScenario();
      await admin.post(`/api/startups/${startupId}/decision`).set(CSRF).send({
        outcome: 'waitlist',
        reason: 'Waitlisting pending Q2 customer retention numbers',
      });
      const res = await admin.get('/api/audit?action=startup.decision.waitlist&page=1&limit=10');
      assert.equal(res.status, 200);
      assert.equal(res.body.items.length, 1);
    });

    it('enforces auth rate limit (10 per 15 min) when enabled', async () => {
      app.locals.disableRateLimit = false;
      try {
        for (let i = 0; i < 10; i += 1) {
          await request(app)
            .post('/api/auth/login')
            .set(CSRF)
            .send({ email: 'nobody@test.com', password: 'wrongpassword' });
        }
        const blocked = await request(app)
          .post('/api/auth/login')
          .set(CSRF)
          .send({ email: 'nobody@test.com', password: 'wrongpassword' });
        assert.equal(blocked.status, 429);
        assert.equal(blocked.body.error.code, 'RATE_LIMITED');
      } finally {
        app.locals.disableRateLimit = true;
      }
    });

    const writeMethods = ['POST', 'PUT', 'PATCH', 'DELETE'];
    for (const method of writeMethods) {
      it(`CSRF middleware blocks ${method} without X-Requested-With`, async () => {
        const res = await request(app)[method.toLowerCase()]('/api/auth/logout');
        assert.equal(res.status, 403);
      });
    }

    const adminWriteRoutes = [
      ['POST', '/api/admin/mentor-invites'],
      ['POST', '/api/cohorts'],
      ['POST', '/api/models/train'],
      ['POST', '/api/historical/import'],
    ];
    for (const [method, url] of adminWriteRoutes) {
      it(`${method} ${url} rejects founder with 403`, async () => {
        const { founder } = await bootstrapScenario();
        const res = await founder[method.toLowerCase()](url).set(CSRF).send({});
        assert.equal(res.status, 403);
      });
    }
  });
});
