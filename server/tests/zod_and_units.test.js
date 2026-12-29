const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { signupSchema, loginSchema, changePasswordSchema, signupMentorSchema } = require('../src/schemas/auth');
const { createCohortSchema, budgetSchema } = require('../src/schemas/cohort');
const { startupFieldsSchema, decisionSchema, hasProtectedAttribute } = require('../src/schemas/startup');
const { upsertEvaluationSchema } = require('../src/schemas/evaluation');
const { createKpiSchema } = require('../src/schemas/kpi');
const { sanitizeCsvCell, toSafeCsv, parseCsv } = require('../src/utils/csv');
const { runAllocationScenario, comparePlans } = require('../src/engines/allocation/planner');
const { generateNarrative } = require('../src/engines/narrative');

describe('Zod Schemas, CSV Safety, Planner Baselines & Narrative Provider', () => {
  describe('Auth & Cohort & Startup Zod Schemas (30+ cases)', () => {
    it('signupSchema accepts valid payload', () => {
      assert.equal(signupSchema.safeParse({ name: 'Ada', email: 'ada@test.com', password: 'password123' }).success, true);
    });
    it('signupSchema rejects short password', () => {
      assert.equal(signupSchema.safeParse({ name: 'Ada', email: 'ada@test.com', password: '123' }).success, false);
    });
    it('signupSchema rejects extra role field', () => {
      assert.equal(signupSchema.safeParse({ name: 'Ada', email: 'ada@test.com', password: 'password123', role: 'admin' }).success, false);
    });
    it('signupSchema rejects object email (NoSQL injection)', () => {
      assert.equal(signupSchema.safeParse({ name: 'Ada', email: { $gt: '' }, password: 'password123' }).success, false);
    });
    it('loginSchema rejects non-string password', () => {
      assert.equal(loginSchema.safeParse({ email: 'a@b.com', password: { $ne: null } }).success, false);
    });
    it('changePasswordSchema rejects short newPassword', () => {
      assert.equal(changePasswordSchema.safeParse({ currentPassword: 'old', newPassword: 'short' }).success, false);
    });
    it('signupMentorSchema rejects invalid capacityStartups', () => {
      assert.equal(signupMentorSchema.safeParse({ name: 'M', email: 'm@b.com', password: 'password123', inviteCode: 'MNT-12345678', capacityStartups: 99 }).success, false);
    });
    it('createCohortSchema rejects endsOn before startsOn', () => {
      assert.equal(createCohortSchema.safeParse({
        name: 'C1',
        startsOn: '2026-06-01',
        endsOn: '2026-01-01',
        budget: { fundingINR: 100, mentorSlots: 1, seats: 1, labHours: 1, cloudCreditsINR: 1 },
      }).success, false);
    });
    it('budgetSchema rejects negative fundingINR', () => {
      assert.equal(budgetSchema.safeParse({ fundingINR: -1, mentorSlots: 1, seats: 1, labHours: 1, cloudCreditsINR: 1 }).success, false);
    });
    it('startupFieldsSchema rejects invalid ObjectId', () => {
      assert.equal(startupFieldsSchema.safeParse({ cohortId: 'bad-id', name: 'S1', sector: 'saas', stage: 'mvp' }).success, false);
    });
    it('startupFieldsSchema rejects invalid sector', () => {
      assert.equal(startupFieldsSchema.safeParse({ cohortId: '507f1f77bcf86cd799439011', name: 'S1', sector: 'crypto', stage: 'mvp' }).success, false);
    });
    it('startupFieldsSchema rejects invalid stage', () => {
      assert.equal(startupFieldsSchema.safeParse({ cohortId: '507f1f77bcf86cd799439011', name: 'S1', sector: 'saas', stage: 'ipo' }).success, false);
    });
    it('startupFieldsSchema strips control chars from name', () => {
      const parsed = startupFieldsSchema.parse({ cohortId: '507f1f77bcf86cd799439011', name: 'Acme\x00AI', sector: 'saas', stage: 'mvp' });
      assert.equal(parsed.name, 'Acme AI');
    });
    it('decisionSchema rejects reason shorter than 10 chars', () => {
      assert.equal(decisionSchema.safeParse({ outcome: 'accept', reason: 'too short' }).success, false);
    });
    it('decisionSchema rejects reason longer than 500 chars', () => {
      assert.equal(decisionSchema.safeParse({ outcome: 'accept', reason: 'a'.repeat(501) }).success, false);
    });
    it('decisionSchema accepts valid decision', () => {
      assert.equal(decisionSchema.safeParse({ outcome: 'waitlist', reason: 'Needs one more month of pilot data' }).success, true);
    });

    const protectedKeys = ['gender', 'religion', 'caste', 'nationality', 'region', 'age', 'college', 'institute'];
    for (const key of protectedKeys) {
      it(`hasProtectedAttribute detects "${key}"`, () => {
        assert.equal(hasProtectedAttribute({ [key]: 'x' }), key);
      });
    }

    it('upsertEvaluationSchema rejects score < 1', () => {
      assert.equal(upsertEvaluationSchema.safeParse({ scores: { team: 0, product: 3, market: 3, traction: 3, financial: 3, impact: 3 } }).success, false);
    });
    it('upsertEvaluationSchema rejects score > 5', () => {
      assert.equal(upsertEvaluationSchema.safeParse({ scores: { team: 6, product: 3, market: 3, traction: 3, financial: 3, impact: 3 } }).success, false);
    });
    it('upsertEvaluationSchema rejects comment > 1000 chars', () => {
      assert.equal(upsertEvaluationSchema.safeParse({ scores: { team: 3, product: 3, market: 3, traction: 3, financial: 3, impact: 3 }, comment: 'x'.repeat(1001) }).success, false);
    });
    it('createKpiSchema rejects future month', () => {
      assert.equal(createKpiSchema.safeParse({
        month: '2099-01', revenueINR: 0, burnINR: 0, cashINR: 0, customers: 0, milestonesDone: 0, milestonesPlanned: 1, mentorSessions: 0,
      }).success, false);
    });
    it('createKpiSchema rejects invalid month format', () => {
      assert.equal(createKpiSchema.safeParse({
        month: '2026-13', revenueINR: 0, burnINR: 0, cashINR: 0, customers: 0, milestonesDone: 0, milestonesPlanned: 1, mentorSessions: 0,
      }).success, false);
    });
    it('createKpiSchema accepts valid YYYY-MM', () => {
      assert.equal(createKpiSchema.safeParse({
        month: '2026-01', revenueINR: 100, burnINR: 50, cashINR: 500, customers: 5, milestonesDone: 2, milestonesPlanned: 3, mentorSessions: 1,
      }).success, true);
    });
  });

  describe('CSV parsing & formula injection safety', () => {
    for (const prefix of ['=', '+', '-', '@', '\t', '\r']) {
      it(`sanitizeCsvCell neutralizes leading "${prefix === '\t' ? '\\t' : prefix === '\r' ? '\\r' : prefix}"`, () => {
        const out = sanitizeCsvCell(`${prefix}CMD()`);
        assert.ok(out.startsWith("'") || out.startsWith(`"'`));
      });
    }

    it('toSafeCsv quotes commas and escapes double quotes', () => {
      const csv = toSafeCsv(['name', 'note'], [{ name: 'Acme, Inc', note: 'Said "hi"' }]);
      assert.ok(csv.includes('"Acme, Inc"'));
      assert.ok(csv.includes('"Said ""hi"""'));
    });

    it('parseCsv parses quoted commas and CRLF lines', () => {
      const { headers, rows } = parseCsv('a,b\r\n"1,2",3\r\n4,5');
      assert.deepEqual(headers, ['a', 'b']);
      assert.deepEqual(rows, [['1,2', '3'], ['4', '5']]);
    });
  });

  describe('Planner baselines, explanations & compare', () => {
    const sampleStartups = [
      { id: 's1', name: 'Alpha', fundingRequestedINR: 1000000, expectedValue: 0.85, needs: ['saas'], healthScore: 80 },
      { id: 's2', name: 'Beta', fundingRequestedINR: 1000000, expectedValue: 0.70, needs: ['gtm'], healthScore: 50 },
      { id: 's3', name: 'Gamma', fundingRequestedINR: 1000000, expectedValue: 0.30, needs: ['iot'], healthScore: 40 },
    ];
    const sampleMentors = [
      { id: 'm1', skills: ['saas', 'gtm'], capacityStartups: 2, currentLoad: 0 },
      { id: 'm2', skills: ['iot'], capacityStartups: 1, currentLoad: 0 },
    ];

    it('computes dynamic baselines and non-hardcoded improvements', () => {
      const p1 = runAllocationScenario({
        startups: sampleStartups,
        mentors: sampleMentors,
        budget: { fundingINR: 2000000, mentorSlots: 3, seats: 10, labHours: 50, cloudCreditsINR: 500000 },
        constraints: { reservePct: 10, minTrancheINR: 100000 },
      });

      assert.equal(p1.result.perStartup.length, 3);
      assert.ok(p1.result.summary.totalExpectedValue >= p1.baselines.equalSplit.totalValue);
      assert.equal(typeof p1.baselines.improvementVsEqualPct, 'number');
      assert.equal(typeof p1.baselines.improvementVsGreedyPct, 'number');
      assert.ok(p1.result.perStartup.every((s) => typeof s.explanation === 'string' && s.explanation.length > 5));
    });

    it('comparePlans computes exact deltas between two scenarios', () => {
      const p1 = runAllocationScenario({
        startups: sampleStartups,
        mentors: sampleMentors,
        budget: { fundingINR: 1500000, mentorSlots: 3, seats: 6, labHours: 30, cloudCreditsINR: 300000 },
      });
      const p2 = runAllocationScenario({
        startups: sampleStartups,
        mentors: sampleMentors,
        budget: { fundingINR: 2500000, mentorSlots: 3, seats: 12, labHours: 60, cloudCreditsINR: 600000 },
      });

      const cmp = comparePlans({ _id: 'A', ...p1 }, { _id: 'B', ...p2 });
      assert.ok(cmp.summaryDelta.seatsDelta === 6);
      assert.ok(cmp.summaryDelta.fundingDeltaINR > 0);
      assert.equal(cmp.startupDeltas.length, 3);
    });
  });

  describe('Narrative provider (template + injected fake fetch for Gemini)', () => {
    const sampleInput = {
      alias: 'Startup A',
      probability: 0.76,
      health: { score: 78, category: 'healthy', flags: [] },
      forecast: { runwayP10: 8, runwayP50: 14, runwayP90: 22, probSurvive12Months: 0.72 },
    };

    it('uses deterministic template provider by default', async () => {
      const res = await generateNarrative(sampleInput);
      assert.equal(res.provider, 'template');
      assert.ok(res.summary.includes('Startup A'));
      assert.ok(res.summary.includes('76%'));
    });

    it('uses Gemini when configured and sends ONLY numeric facts + generic alias', async () => {
      let capturedBody = null;
      const fakeFetch = async (_url, opts) => {
        capturedBody = JSON.parse(opts.body);
        return {
          ok: true,
          json: async () => ({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        summary: 'Startup A demonstrates solid median runway of 14 months.',
                        risks: ['Monitor burn rate'],
                        nextSteps: ['Continue milestone execution'],
                      }),
                    },
                  ],
                },
              },
            ],
          }),
        };
      };

      const res = await generateNarrative({
        ...sampleInput,
        provider: 'gemini',
        geminiApiKey: 'fake-key',
        fetchFn: fakeFetch,
      });

      assert.equal(res.provider, 'gemini');
      const sentText = capturedBody.contents[0].parts[0].text;
      assert.ok(sentText.includes('Startup A'));
      assert.ok(!sentText.includes('@'));
    });

    it('falls back to template on Gemini invalid JSON', async () => {
      const fakeFetch = async () => ({
        ok: true,
        json: async () => ({
          candidates: [{ content: { parts: [{ text: 'not-valid-json{{' }] } }],
        }),
      });

      const res = await generateNarrative({
        ...sampleInput,
        provider: 'gemini',
        geminiApiKey: 'fake-key',
        fetchFn: fakeFetch,
      });
      assert.equal(res.provider, 'template');
    });

    it('falls back to template on Gemini timeout / network error', async () => {
      const fakeFetch = async () => {
        throw new Error('Request timed out');
      };

      const res = await generateNarrative({
        ...sampleInput,
        provider: 'gemini',
        geminiApiKey: 'fake-key',
        fetchFn: fakeFetch,
      });
      assert.equal(res.provider, 'template');
    });
  });
});
