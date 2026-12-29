const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { setupTestApp, clearDatabase, teardownTestApp } = require('./helpers/testDb');
const { loadConfig } = require('../src/config');
const { AuditLog } = require('../src/models/AuditLog');
const { MentorInvite } = require('../src/models/MentorInvite');

const CSRF = { 'X-Requested-With': 'incubai' };

describe('Config, Auth, Security, RBAC, and AuditLog', () => {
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

  describe('Config validation', () => {
    it('throws when MONGODB_URI is missing', () => {
      assert.throws(() => loadConfig({ JWT_SECRET: 'a'.repeat(32) }), /MONGODB_URI/);
    });

    it('throws when JWT_SECRET is shorter than 32 chars', () => {
      assert.throws(
        () => loadConfig({ MONGODB_URI: 'mongodb://localhost/x', JWT_SECRET: 'short' }),
        /JWT_SECRET/
      );
    });
  });

  describe('Health & CSRF & Validation', () => {
    it('GET /health returns 200 ok', async () => {
      const res = await request(app).get('/health');
      assert.equal(res.status, 200);
      assert.equal(res.body.ok, true);
    });

    it('rejects POST without X-Requested-With: incubai', async () => {
      const res = await request(app)
        .post('/api/auth/signup')
        .send({ name: 'Alice', email: 'alice@test.com', password: 'password123' });
      assert.equal(res.status, 403);
      assert.equal(res.body.error.code, 'CSRF_FAILED');
    });

    it('rejects NoSQL operator object where string is expected', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .set(CSRF)
        .send({ email: { $ne: '' }, password: 'password123' });
      assert.equal(res.status, 400);
      assert.equal(res.body.error.code, 'VALIDATION_ERROR');
    });

    it('rejects role injection on signup', async () => {
      const res = await request(app)
        .post('/api/auth/signup')
        .set(CSRF)
        .send({
          name: 'Mallory',
          email: 'mallory@test.com',
          password: 'password123',
          role: 'admin',
        });
      assert.equal(res.status, 400);
    });
  });

  describe('Auth flows & tokenVersion invalidation', () => {
    it('creates founder by default and admin when email is in ADMIN_EMAILS', async () => {
      const fRes = await request(app)
        .post('/api/auth/signup')
        .set(CSRF)
        .send({ name: 'Founder One', email: 'f1@test.com', password: 'password123' });
      assert.equal(fRes.status, 201);
      assert.equal(fRes.body.user.role, 'founder');
      assert.equal(fRes.body.user.passwordHash, undefined);

      const aRes = await request(app)
        .post('/api/auth/signup')
        .set(CSRF)
        .send({ name: 'Admin', email: 'admin@incubai.test', password: 'password123' });
      assert.equal(aRes.status, 201);
      assert.equal(aRes.body.user.role, 'admin');
    });

    it('invalidates old cookie on logout-all and change-password', async () => {
      const agent = request.agent(app);
      await agent
        .post('/api/auth/signup')
        .set(CSRF)
        .send({ name: 'Bob', email: 'bob@test.com', password: 'password123' });

      const loginRes = await request(app)
        .post('/api/auth/login')
        .set(CSRF)
        .send({ email: 'bob@test.com', password: 'password123' });
      const oldCookie = loginRes.headers['set-cookie'];

      // Logout-all from agent increments tokenVersion
      const outAll = await agent.post('/api/auth/logout-all').set(CSRF);
      assert.equal(outAll.status, 200);

      // Old cookie is now rejected
      const meWithOld = await request(app).get('/api/auth/me').set('Cookie', oldCookie);
      assert.equal(meWithOld.status, 401);

      // Re-login and change password
      const login2 = await agent
        .post('/api/auth/login')
        .set(CSRF)
        .send({ email: 'bob@test.com', password: 'password123' });
      const cookieBeforeChange = login2.headers['set-cookie'];

      const chg = await agent
        .post('/api/auth/change-password')
        .set(CSRF)
        .send({ currentPassword: 'password123', newPassword: 'newpassword123' });
      assert.equal(chg.status, 200);

      const meOld2 = await request(app).get('/api/auth/me').set('Cookie', cookieBeforeChange);
      assert.equal(meOld2.status, 401);
    });

    it('returns generic error on wrong password or unknown email', async () => {
      await request(app)
        .post('/api/auth/signup')
        .set(CSRF)
        .send({ name: 'Cara', email: 'cara@test.com', password: 'password123' });

      const r1 = await request(app)
        .post('/api/auth/login')
        .set(CSRF)
        .send({ email: 'cara@test.com', password: 'wrongpassword' });
      const r2 = await request(app)
        .post('/api/auth/login')
        .set(CSRF)
        .send({ email: 'nobody@test.com', password: 'wrongpassword' });

      assert.equal(r1.status, 401);
      assert.equal(r2.status, 401);
      assert.equal(r1.body.error.message, r2.body.error.message);
    });
  });

  describe('Mentor invites, RBAC 404 rule, Protected attributes, AuditLog', () => {
    async function createUsersAndCohort() {
      const adminAgent = request.agent(app);
      await adminAgent
        .post('/api/auth/signup')
        .set(CSRF)
        .send({ name: 'Admin', email: 'admin@incubai.test', password: 'password123' });

      const founder1 = request.agent(app);
      await founder1
        .post('/api/auth/signup')
        .set(CSRF)
        .send({ name: 'Founder 1', email: 'f1@test.com', password: 'password123' });

      const founder2 = request.agent(app);
      await founder2
        .post('/api/auth/signup')
        .set(CSRF)
        .send({ name: 'Founder 2', email: 'f2@test.com', password: 'password123' });

      const invRes = await adminAgent.post('/api/admin/mentor-invites').set(CSRF).send({});
      assert.equal(invRes.status, 201);

      const mentorAgent = request.agent(app);
      const mSign = await mentorAgent
        .post('/api/auth/signup-mentor')
        .set(CSRF)
        .send({
          name: 'Mentor 1',
          email: 'm1@test.com',
          password: 'password123',
          inviteCode: invRes.body.invite.code,
          skills: ['saas', 'gtm'],
          capacityStartups: 4,
        });
      assert.equal(mSign.status, 201);
      assert.equal(mSign.body.user.role, 'mentor');

      // Reusing single-use invite fails
      const reuse = await request(app)
        .post('/api/auth/signup-mentor')
        .set(CSRF)
        .send({
          name: 'Mentor 2',
          email: 'm2@test.com',
          password: 'password123',
          inviteCode: invRes.body.invite.code,
        });
      assert.equal(reuse.status, 400);

      const cohortRes = await adminAgent
        .post('/api/cohorts')
        .set(CSRF)
        .send({
          name: 'Cohort Alpha',
          startsOn: '2026-01-01',
          endsOn: '2026-06-30',
          status: 'open',
          budget: {
            fundingINR: 5000000,
            mentorSlots: 10,
            seats: 20,
            labHours: 200,
            cloudCreditsINR: 1000000,
          },
        });
      assert.equal(cohortRes.status, 201);

      return {
        adminAgent,
        founder1,
        founder2,
        mentorAgent,
        mentorId: mSign.body.user.id,
        cohortId: cohortRes.body.cohort._id,
      };
    }

    it('enforces RBAC, 404 visibility, protected attributes, decision reason, and append-only audit', async () => {
      const { adminAgent, founder1, founder2, mentorAgent, mentorId, cohortId } =
        await createUsersAndCohort();

      // Founder cannot create mentor invite or cohort
      const fInv = await founder1.post('/api/admin/mentor-invites').set(CSRF).send({});
      assert.equal(fInv.status, 403);
      const fCoh = await founder1.post('/api/cohorts').set(CSRF).send({});
      assert.equal(fCoh.status, 403);

      // Rejects protected attributes
      const protRes = await founder1
        .post('/api/startups')
        .set(CSRF)
        .send({
          cohortId,
          name: 'BiasTest',
          sector: 'saas',
          stage: 'mvp',
          gender: 'female',
        });
      assert.equal(protRes.status, 400);
      assert.equal(protRes.body.error.code, 'PROTECTED_ATTRIBUTE_REJECTED');

      // Founder1 creates draft and submits
      const sRes = await founder1
        .post('/api/startups')
        .set(CSRF)
        .send({
          cohortId,
          name: 'AgroSense [AI]+',
          sector: 'agri',
          stage: 'mvp',
          tagline: 'Precision irrigation sensors for small farms',
          teamSize: 4,
          marketSizeCroresINR: 1200,
          needs: ['gtm', 'iot'],
        });
      assert.equal(sRes.status, 201);
      const startupId = sRes.body.startup._id;

      const subRes = await founder1.post(`/api/startups/${startupId}/submit`).set(CSRF);
      assert.equal(subRes.status, 200);
      assert.equal(subRes.body.startup.status, 'submitted');

      // Regex special chars in search work safely
      const searchRes = await adminAgent.get('/api/startups?search=[AI]+');
      assert.equal(searchRes.status, 200);
      assert.equal(searchRes.body.items.length, 1);

      // Founder2 and unassigned mentor get 404 on GET /api/startups/:id
      const f2Get = await founder2.get(`/api/startups/${startupId}`);
      assert.equal(f2Get.status, 404);
      const mGetBefore = await mentorAgent.get(`/api/startups/${startupId}`);
      assert.equal(mGetBefore.status, 404);

      // Admin assigns mentor
      const revRes = await adminAgent
        .post(`/api/startups/${startupId}/reviewers`)
        .set(CSRF)
        .send({ reviewerIds: [mentorId] });
      assert.equal(revRes.status, 200);
      assert.equal(revRes.body.startup.status, 'in-review');

      // Now mentor can view and evaluate
      const mEval = await mentorAgent
        .put(`/api/startups/${startupId}/evaluations`)
        .set(CSRF)
        .send({
          scores: { team: 4, product: 5, market: 4, traction: 3, financial: 4, impact: 5 },
          comment: 'Strong domain fit.',
        });
      assert.equal(mEval.status, 200);

      // Founder cannot view evaluations
      const fEval = await founder1.get(`/api/startups/${startupId}/evaluations`);
      assert.equal(fEval.status, 403);

      // Decision without valid reason fails
      const badDec = await adminAgent
        .post(`/api/startups/${startupId}/decision`)
        .set(CSRF)
        .send({ outcome: 'accept', reason: 'ok' });
      assert.equal(badDec.status, 400);

      // Decision with valid reason succeeds and writes AuditLog
      const goodDec = await adminAgent
        .post(`/api/startups/${startupId}/decision`)
        .set(CSRF)
        .send({ outcome: 'accept', reason: 'Strong team and validated farm pilot metrics' });
      assert.equal(goodDec.status, 200);
      assert.equal(goodDec.body.startup.status, 'accepted');

      const auditRes = await adminAgent.get('/api/audit');
      assert.equal(auditRes.status, 200);
      assert.equal(auditRes.body.items.length, 1);
      assert.equal(auditRes.body.items[0].action, 'startup.decision.accept');

      // AuditLog is append-only
      assert.throws(() => AuditLog.updateOne({}, { summary: 'tampered' }), /append-only/);
      assert.throws(() => AuditLog.deleteOne({}), /append-only/);
      assert.throws(() => AuditLog.findOneAndUpdate({}, { summary: 'tampered' }), /append-only/);
      assert.throws(() => AuditLog.findOneAndDelete({}), /append-only/);

      // Admin owning cohorts cannot delete self
      const adminDel = await adminAgent
        .delete('/api/me')
        .set(CSRF)
        .send({ password: 'password123' });
      assert.equal(adminDel.status, 403);

      // Founder can delete self and cascade-deletes startup
      const fDel = await founder1
        .delete('/api/me')
        .set(CSRF)
        .send({ password: 'password123' });
      assert.equal(fDel.status, 200);
      const afterDel = await adminAgent.get(`/api/startups/${startupId}`);
      assert.equal(afterDel.status, 404);
    });

    it('rejects expired mentor invite', async () => {
      const adminAgent = request.agent(app);
      await adminAgent
        .post('/api/auth/signup')
        .set(CSRF)
        .send({ name: 'Admin', email: 'admin@incubai.test', password: 'password123' });
      const invRes = await adminAgent.post('/api/admin/mentor-invites').set(CSRF).send({});
      await MentorInvite.updateOne(
        { _id: invRes.body.invite.id },
        { $set: { expiresAt: new Date(Date.now() - 1000) } }
      );

      const res = await request(app)
        .post('/api/auth/signup-mentor')
        .set(CSRF)
        .send({
          name: 'Late Mentor',
          email: 'late@test.com',
          password: 'password123',
          inviteCode: invRes.body.invite.code,
        });
      assert.equal(res.status, 400);
    });
  });
});
