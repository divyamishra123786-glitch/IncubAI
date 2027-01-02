const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { setupTestApp, clearDatabase, teardownTestApp } = require('./helpers/testDb');
const { calculateFinancials } = require('../src/engines/financials');
const { recommendOpportunities } = require('../src/engines/recommendations');

const CSRF = { 'X-Requested-With': 'incubai' };

describe('Phase 1: Financials, Documents, Opportunities & Evaluation Comments', () => {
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

  async function seedActors() {
    const admin = request.agent(app);
    await admin.post('/api/auth/signup').set(CSRF).send({
      name: 'Admin',
      email: 'admin@incubai.test',
      password: 'password123',
    });

    const founder1 = request.agent(app);
    await founder1.post('/api/auth/signup').set(CSRF).send({
      name: 'Founder 1',
      email: 'f1@test.com',
      password: 'password123',
    });

    const founder2 = request.agent(app);
    await founder2.post('/api/auth/signup').set(CSRF).send({
      name: 'Founder 2',
      email: 'f2@test.com',
      password: 'password123',
    });

    const inv = await admin.post('/api/admin/mentor-invites').set(CSRF).send({});
    const mentor = request.agent(app);
    const mRes = await mentor.post('/api/auth/signup-mentor').set(CSRF).send({
      name: 'Mentor One',
      email: 'm1@test.com',
      password: 'password123',
      inviteCode: inv.body.invite.code,
      skills: ['edtech'],
      capacityStartups: 5,
    });

    const inv2 = await admin.post('/api/admin/mentor-invites').set(CSRF).send({});
    const unassignedMentor = request.agent(app);
    await unassignedMentor.post('/api/auth/signup-mentor').set(CSRF).send({
      name: 'Mentor Two',
      email: 'm2@test.com',
      password: 'password123',
      inviteCode: inv2.body.invite.code,
      skills: ['fintech'],
      capacityStartups: 3,
    });

    const coh = await admin.post('/api/cohorts').set(CSRF).send({
      name: 'Cohort P1',
      startsOn: '2026-01-01',
      endsOn: '2027-12-31',
      status: 'open',
      budget: { fundingINR: 1000000, mentorSlots: 5, seats: 10, labHours: 50, cloudCreditsINR: 100000 },
    });

    const st = await founder1.post('/api/startups').set(CSRF).send({
      cohortId: coh.body.cohort._id,
      name: 'EduSpark',
      sector: 'edtech',
      stage: 'mvp',
      tagline: 'Adaptive learning platform for regional schools',
      teamSize: 4,
      marketSizeCroresINR: 800,
      fundingRequestedINR: 1500000,
      needs: ['edtech'],
    });

    return {
      admin,
      founder1,
      founder2,
      mentor,
      unassignedMentor,
      mentorId: mRes.body.user.id,
      cohortId: coh.body.cohort._id,
      startupId: st.body.startup._id,
    };
  }

  describe('Financial Calculator (Pure Engine + API)', () => {
    it('computes revenue, expenses, profit, margin, growth and break-even accurately', () => {
      const res = calculateFinancials({
        price: 500,
        units: 800,
        fixedCost: 150000,
        variableCost: 200,
        previousRevenue: 320000,
      });
      assert.equal(res.revenue, 400000);
      assert.equal(res.expenses, 310000);
      assert.equal(res.profit, 90000);
      assert.equal(res.marginPct, 22.5);
      assert.equal(res.growthPct, 25);
      assert.equal(res.breakEvenUnits, 500);
      assert.equal(res.breakEvenRevenue, 250000);
      assert.equal(res.marginOfSafetyPct, 37.5);
    });

    it('handles edge cases: zero revenue, zero previousRevenue, P <= V, and F = 0', () => {
      const zeroRev = calculateFinancials({ price: 500, units: 0, fixedCost: 1000, variableCost: 200, previousRevenue: 0 });
      assert.equal(zeroRev.marginPct, null);
      assert.equal(zeroRev.growthPct, null);
      assert.equal(zeroRev.marginOfSafetyPct, null);

      const unreachable = calculateFinancials({ price: 200, units: 10, fixedCost: 5000, variableCost: 200 });
      assert.equal(unreachable.breakEvenUnits, null);
      assert.equal(unreachable.breakEvenRevenue, null);

      const zeroFixed = calculateFinancials({ price: 300, units: 10, fixedCost: 0, variableCost: 100 });
      assert.equal(zeroFixed.breakEvenUnits, 0);
    });

    it('POST /api/financials/calculate requires auth and rejects negative inputs', async () => {
      const unauth = await request(app).post('/api/financials/calculate').set(CSRF).send({
        price: 100, units: 10, fixedCost: 500, variableCost: 50,
      });
      assert.equal(unauth.status, 401);

      const { founder1 } = await seedActors();
      const bad = await founder1.post('/api/financials/calculate').set(CSRF).send({
        price: -10, units: 10, fixedCost: 500, variableCost: 50,
      });
      assert.equal(bad.status, 400);

      const ok = await founder1.post('/api/financials/calculate').set(CSRF).send({
        price: 500, units: 800, fixedCost: 150000, variableCost: 200, previousRevenue: 320000,
      });
      assert.equal(ok.status, 200);
      assert.equal(ok.body.financials.breakEvenUnits, 500);
    });
  });

  describe('Startup Documents (Magic Bytes, 5MB Limit, RBAC 404, Download & Delete)', () => {
    const validPdfB64 = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF').toString('base64');
    const spoofedExeB64 = Buffer.from('MZ\x90\x00This is an executable renamed to pdf').toString('base64');

    it('uploads valid PDF, downloads with attachment headers, enforces 404 for other founders & unassigned mentors, and deletes on draft', async () => {
      const { founder1, founder2, mentor, unassignedMentor, startupId } = await seedActors();

      const up = await founder1.post(`/api/startups/${startupId}/documents`).set(CSRF).send({
        originalName: 'pitch-deck.pdf',
        mimeType: 'application/pdf',
        dataBase64: validPdfB64,
      });
      assert.equal(up.status, 201);
      const docId = up.body.document.id;

      // Other founder and unassigned mentor get 404 on list and download
      assert.equal((await founder2.get(`/api/startups/${startupId}/documents`)).status, 404);
      assert.equal((await founder2.get(`/api/documents/${docId}/download`)).status, 404);
      assert.equal((await founder2.delete(`/api/documents/${docId}`).set(CSRF)).status, 404);
      assert.equal((await unassignedMentor.get(`/api/startups/${startupId}/documents`)).status, 404);
      assert.equal((await unassignedMentor.get(`/api/documents/${docId}/download`)).status, 404);

      // Owner downloads with security headers
      const dl = await founder1.get(`/api/documents/${docId}/download`);
      assert.equal(dl.status, 200);
      assert.match(dl.headers['content-disposition'], /^attachment;/);
      assert.equal(dl.headers['x-content-type-options'], 'nosniff');

      // Owner deletes from draft
      const del = await founder1.delete(`/api/documents/${docId}`).set(CSRF);
      assert.equal(del.status, 204);
      const after = await founder1.get(`/api/startups/${startupId}/documents`);
      assert.equal(after.body.documents.length, 0);

      // Wrong roles & another founder cannot upload to startupId
      const f2Up = await founder2.post(`/api/startups/${startupId}/documents`).set(CSRF).send({
        originalName: 'other.pdf', mimeType: 'application/pdf', dataBase64: validPdfB64,
      });
      assert.equal(f2Up.status, 404);
      const mUp = await mentor.post(`/api/startups/${startupId}/documents`).set(CSRF).send({
        originalName: 'm.pdf', mimeType: 'application/pdf', dataBase64: validPdfB64,
      });
      assert.equal(mUp.status, 403);
    });

    it('rejects spoofed magic bytes (415) and oversized > 5 MB file (413)', async () => {
      const { founder1, startupId } = await seedActors();

      const spoof = await founder1.post(`/api/startups/${startupId}/documents`).set(CSRF).send({
        originalName: 'malware.pdf',
        mimeType: 'application/pdf',
        dataBase64: spoofedExeB64,
      });
      assert.equal(spoof.status, 415);

      const bigBuf = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(5 * 1024 * 1024 + 100, 65)]);
      const big = await founder1.post(`/api/startups/${startupId}/documents`).set(CSRF).send({
        originalName: 'huge.pdf',
        mimeType: 'application/pdf',
        dataBase64: bigBuf.toString('base64'),
      });
      assert.equal(big.status, 413);
    });

    it('blocks upload after startup is submitted', async () => {
      const { founder1, startupId } = await seedActors();
      await founder1.post(`/api/startups/${startupId}/submit`).set(CSRF);

      const up = await founder1.post(`/api/startups/${startupId}/documents`).set(CSRF).send({
        originalName: 'late.pdf',
        mimeType: 'application/pdf',
        dataBase64: validPdfB64,
      });
      assert.equal(up.status, 400);
      assert.equal(up.body.error.code, 'NOT_A_DRAFT');
    });
  });

  describe('Funding Opportunities, Recommendations, Applications & Comments', () => {
    it('ranks eligible opportunities deterministically by 35C + 25S + 25A + 15D', () => {
      const now = new Date('2026-06-01T00:00:00Z');
      const ranked = recommendOpportunities({
        startup: { sector: 'edtech', stage: 'mvp', fundingRequestedINR: 1500000, score: 75 },
        opportunities: [
          {
            _id: 'oppA',
            title: 'EdTech Seed',
            status: 'open',
            sector: 'edtech',
            minStageRank: 2,
            maxStageRank: 3,
            minAmountINR: 500000,
            maxAmountINR: 2500000,
            minScore: 50,
            opensAt: '2026-05-01T00:00:00Z',
            deadline: '2026-07-16T00:00:00Z',
          },
          {
            _id: 'oppB',
            title: 'General MVP',
            status: 'open',
            sector: null,
            minStageRank: 3,
            maxStageRank: 3,
            minAmountINR: 1000000,
            maxAmountINR: 5000000,
            minScore: 50,
            opensAt: '2026-05-01T00:00:00Z',
            deadline: '2026-06-16T00:00:00Z',
          },
          {
            _id: 'oppC',
            title: 'Health Only',
            status: 'open',
            sector: 'health',
            minStageRank: 1,
            maxStageRank: 4,
            minAmountINR: 100000,
            maxAmountINR: 2000000,
            minScore: 0,
            opensAt: '2026-05-01T00:00:00Z',
            deadline: '2026-08-01T00:00:00Z',
          },
        ],
        now,
      });

      assert.equal(ranked.length, 2);
      assert.equal(ranked[0].opportunity._id, 'oppA');
      assert.equal(ranked[0].matchScore, 87.5);
      assert.equal(ranked[1].opportunity._id, 'oppB');
    });

    it('enforces RBAC, eligibility locking, duplicate 409, deadline 422, status transitions & anonymized comments', async () => {
      const { admin, founder1, founder2, mentor, unassignedMentor, mentorId, startupId } = await seedActors();

      // Founder and mentor cannot create opportunity
      const fOpp = await founder1.post('/api/opportunities').set(CSRF).send({
        title: 'Hack Fund',
        description: 'Should fail for founder role',
        minStageRank: 1,
        maxStageRank: 4,
        minAmountINR: 100000,
        maxAmountINR: 2000000,
        opensAt: '2026-01-01',
        deadline: '2028-01-01',
        status: 'open',
      });
      assert.equal(fOpp.status, 403);
      assert.equal((await mentor.post('/api/opportunities').set(CSRF).send({})).status, 403);

      // Admin creates draft opportunity (hidden from founder)
      const draftOpp = await admin.post('/api/opportunities').set(CSRF).send({
        title: 'Draft Grant',
        description: 'Internal draft opportunity not yet open',
        minStageRank: 1,
        maxStageRank: 4,
        minAmountINR: 100000,
        maxAmountINR: 2000000,
        opensAt: '2026-01-01',
        deadline: '2028-01-01',
        status: 'draft',
      });
      assert.equal(draftOpp.status, 201);

      // Admin creates open opportunity and expired opportunity
      const oppRes = await admin.post('/api/opportunities').set(CSRF).send({
        title: 'Seed Grant 2027',
        description: 'Non-dilutive seed grant for validated EdTech MVPs',
        sector: 'edtech',
        minStageRank: 2,
        maxStageRank: 4,
        minAmountINR: 500000,
        maxAmountINR: 2500000,
        minScore: 0,
        opensAt: '2026-01-01',
        deadline: '2028-01-01',
        status: 'open',
      });
      assert.equal(oppRes.status, 201);
      const oppId = oppRes.body.opportunity._id;

      const expiredOpp = await admin.post('/api/opportunities').set(CSRF).send({
        title: 'Past Grant',
        description: 'Already closed funding opportunity',
        minStageRank: 1,
        maxStageRank: 4,
        minAmountINR: 100000,
        maxAmountINR: 5000000,
        opensAt: '2025-01-01',
        deadline: '2025-12-31',
        status: 'open',
      });

      // Draft startup cannot get recommendations or apply (422)
      assert.equal((await founder1.get(`/api/startups/${startupId}/recommendations`)).status, 422);

      // Submit, assign mentor, evaluate, then accept startup
      await founder1.post(`/api/startups/${startupId}/submit`).set(CSRF);
      await admin.post(`/api/startups/${startupId}/reviewers`).set(CSRF).send({ reviewerIds: [mentorId] });
      const evalRes = await mentor.put(`/api/startups/${startupId}/evaluations`).set(CSRF).send({
        scores: { team: 4, product: 4, market: 5, traction: 4, financial: 4, impact: 5 },
        comment: 'Strong school pilot',
      });
      const evalId = evalRes.body.evaluation._id;

      // Founder cannot read/post evaluation comments before decision
      assert.equal((await founder1.get(`/api/evaluations/${evalId}/comments`)).status, 404);

      // Admin accepts startup
      await admin.post(`/api/startups/${startupId}/decision`).set(CSRF).send({
        outcome: 'accept',
        reason: 'Strong pilot traction and curriculum alignment',
      });

      // Mentor posts comment; founder reads anonymized 'Reviewer'
      const mComment = await mentor.post(`/api/evaluations/${evalId}/comments`).set(CSRF).send({
        body: 'Verify school renewal contracts in Q1',
      });
      assert.equal(mComment.status, 201);

      const fComments = await founder1.get(`/api/evaluations/${evalId}/comments`);
      assert.equal(fComments.status, 200);
      assert.equal(fComments.body.comments[0].authorName, 'Reviewer');
      assert.equal((await founder2.get(`/api/evaluations/${evalId}/comments`)).status, 404);
      assert.equal((await unassignedMentor.get(`/api/evaluations/${evalId}/comments`)).status, 404);
      assert.equal(
        (await unassignedMentor.post(`/api/evaluations/${evalId}/comments`).set(CSRF).send({ body: 'Unauthorized note' })).status,
        404
      );

      // GET /api/opportunities hides draft from founder, shows to admin
      assert.equal((await founder1.get('/api/opportunities')).body.items.length, 2);
      assert.equal((await admin.get('/api/opportunities')).body.items.length, 3);

      // Founder2 cannot view founder1's recommendations (404)
      assert.equal((await founder2.get(`/api/startups/${startupId}/recommendations`)).status, 404);

      // Now startup gets recommendations
      const recs = await founder1.get(`/api/startups/${startupId}/recommendations`);
      assert.equal(recs.status, 200);
      assert.equal(recs.body.recommendations.length, 1);

      // Founder2 cannot apply on behalf of founder1's startup (404); mentor gets 403
      assert.equal(
        (await founder2.post(`/api/opportunities/${oppId}/applications`).set(CSRF).send({ startupId, amountRequestedINR: 1000000 })).status,
        404
      );
      assert.equal(
        (await mentor.post(`/api/opportunities/${oppId}/applications`).set(CSRF).send({ startupId, amountRequestedINR: 1000000 })).status,
        403
      );

      // Apply to expired opportunity -> 422
      const lateApp = await founder1.post(`/api/opportunities/${expiredOpp.body.opportunity._id}/applications`).set(CSRF).send({
        startupId,
        amountRequestedINR: 1000000,
      });
      assert.equal(lateApp.status, 422);

      // Apply to open opportunity -> 201
      const app1 = await founder1.post(`/api/opportunities/${oppId}/applications`).set(CSRF).send({
        startupId,
        amountRequestedINR: 1500000,
        coverNote: 'Expanding to 20 schools',
      });
      assert.equal(app1.status, 201);
      const appId = app1.body.application._id;

      // Duplicate application -> 409
      const dup = await founder1.post(`/api/opportunities/${oppId}/applications`).set(CSRF).send({
        startupId,
        amountRequestedINR: 1500000,
      });
      assert.equal(dup.status, 409);

      // Eligibility locked after first application -> 409; non-eligibility title update -> 200; founder -> 403
      assert.equal((await founder1.patch(`/api/opportunities/${oppId}`).set(CSRF).send({ title: 'X' })).status, 403);
      const lockCheck = await admin.patch(`/api/opportunities/${oppId}`).set(CSRF).send({ minAmountINR: 600000 });
      assert.equal(lockCheck.status, 409);
      const titleUpdate = await admin.patch(`/api/opportunities/${oppId}`).set(CSRF).send({ title: 'Seed Grant 2027 Updated' });
      assert.equal(titleUpdate.status, 200);
      assert.equal(titleUpdate.body.opportunity.title, 'Seed Grant 2027 Updated');

      // Transition submitted -> under-review -> accepted (founder gets 403)
      assert.equal((await founder1.patch(`/api/applications/${appId}/status`).set(CSRF).send({ status: 'under-review' })).status, 403);
      const r1 = await admin.patch(`/api/applications/${appId}/status`).set(CSRF).send({ status: 'under-review' });
      assert.equal(r1.status, 200);
      const r2 = await admin.patch(`/api/applications/${appId}/status`).set(CSRF).send({ status: 'accepted' });
      assert.equal(r2.status, 200);
      assert.equal((await admin.patch(`/api/applications/${appId}/status`).set(CSRF).send({ status: 'declined' })).status, 409);

      // GET /api/applications scoped: founder2 sees 0, founder1 & admin see 1, mentor 403
      assert.equal((await founder2.get('/api/applications')).body.items.length, 0);
      assert.equal((await founder1.get('/api/applications')).body.items.length, 1);
      assert.equal((await admin.get('/api/applications')).body.items.length, 1);
      assert.equal((await mentor.get('/api/applications')).status, 403);

      // Founder2 cannot withdraw founder1's application (404)
      assert.equal((await founder2.post(`/api/applications/${appId}/withdraw`).set(CSRF)).status, 404);

      // Cannot withdraw already accepted application -> 409
      const wFail = await founder1.post(`/api/applications/${appId}/withdraw`).set(CSRF);
      assert.equal(wFail.status, 409);

      // Valid withdraw of a submitted application -> 200
      const opp2 = await admin.post('/api/opportunities').set(CSRF).send({
        title: 'Second Grant',
        description: 'Open grant for withdrawal test case',
        minStageRank: 1,
        maxStageRank: 4,
        minAmountINR: 100000,
        maxAmountINR: 5000000,
        opensAt: '2026-01-01',
        deadline: '2028-01-01',
        status: 'open',
      });
      const app2 = await founder1.post(`/api/opportunities/${opp2.body.opportunity._id}/applications`).set(CSRF).send({
        startupId,
        amountRequestedINR: 1000000,
      });
      assert.equal(app2.status, 201);
      const wOk = await founder1.post(`/api/applications/${app2.body.application._id}/withdraw`).set(CSRF);
      assert.equal(wOk.status, 200);
      assert.equal(wOk.body.application.status, 'withdrawn');
    });
  });
});
