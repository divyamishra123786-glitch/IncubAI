const path = require('path');
const dotenv = require('dotenv');
const mongoose = require('mongoose');
const { connectDb } = require('../src/db');
const { User, hashPassword } = require('../src/models/User');
const { Cohort } = require('../src/models/Cohort');
const { Startup, SECTORS, STAGES } = require('../src/models/Startup');
const { Evaluation } = require('../src/models/Evaluation');
const { KpiReport } = require('../src/models/KpiReport');
const { HistoricalRecord } = require('../src/models/HistoricalRecord');
const { ModelVersion } = require('../src/models/ModelVersion');
const { AllocationPlan } = require('../src/models/AllocationPlan');
const { AuditLog } = require('../src/models/AuditLog');
const { generateSyntheticDataset, mulberry32 } = require('../src/engines/synthetic');
const { trainLogisticModel, predict } = require('../src/engines/logistic');
const { computeHealthScore } = require('../src/engines/health');
const { runAllocationScenario } = require('../src/engines/allocation/planner');

const STARTUP_PROFILES = [
  { name: 'FinLedger AI', sector: 'fintech', stage: 'revenue', rev: 420000, burn: 280000, cash: 3600000, cust: 85, growth: 22, req: 1500000, needs: ['fintech', 'gtm'] },
  { name: 'KrishiPulse', sector: 'agri', stage: 'mvp', rev: 110000, burn: 190000, cash: 1800000, cust: 42, growth: 18, req: 1200000, needs: ['iot', 'supply-chain'] },
  { name: 'MedBridge Care', sector: 'health', stage: 'revenue', rev: 560000, burn: 340000, cash: 4800000, cust: 130, growth: 28, req: 2000000, needs: ['compliance', 'gtm'] },
  { name: 'SkillForge Labs', sector: 'edtech', stage: 'mvp', rev: 85000, burn: 210000, cash: 950000, cust: 64, growth: 12, req: 1000000, needs: ['edtech', 'pricing'] },
  { name: 'CloudDock Ops', sector: 'saas', stage: 'revenue', rev: 690000, burn: 410000, cash: 5500000, cust: 160, growth: 31, req: 2200000, needs: ['saas', 'enterprise'] },
  { name: 'VoltGrid Storage', sector: 'climate', stage: 'prototype', rev: 0, burn: 240000, cash: 1600000, cust: 3, growth: 0, req: 1800000, needs: ['hardware', 'fundraising'] },
  { name: 'CartCraft B2B', sector: 'ecommerce', stage: 'mvp', rev: 195000, burn: 260000, cash: 1100000, cust: 55, growth: -4, req: 1400000, needs: ['gtm', 'unit-economics'] },
  { name: 'NanoSieve Water', sector: 'deeptech', stage: 'prototype', rev: 25000, burn: 270000, cash: 2200000, cust: 6, growth: 8, req: 2000000, needs: ['ip', 'hardware'] },
  { name: 'PaySettle SME', sector: 'fintech', stage: 'mvp', rev: 230000, burn: 220000, cash: 2600000, cust: 74, growth: 19, req: 1300000, needs: ['fintech', 'compliance'] },
  { name: 'CarbonTrace', sector: 'climate', stage: 'revenue', rev: 340000, burn: 250000, cash: 3100000, cust: 48, growth: 24, req: 1500000, needs: ['saas', 'enterprise'] },
  { name: 'LearnLoop AI', sector: 'edtech', stage: 'idea', rev: 0, burn: 95000, cash: 650000, cust: 0, growth: 0, req: 600000, needs: ['product', 'gtm'] },
  { name: 'BioSense Dx', sector: 'health', stage: 'mvp', rev: 145000, burn: 230000, cash: 1900000, cust: 29, growth: 15, req: 1600000, needs: ['compliance', 'clinical'] },
  { name: 'FleetMind SaaS', sector: 'saas', stage: 'revenue', rev: 480000, burn: 310000, cash: 4200000, cust: 92, growth: 21, req: 1700000, needs: ['saas', 'gtm'] },
  { name: 'PackZero Bio', sector: 'other', stage: 'prototype', rev: 40000, burn: 175000, cash: 1200000, cust: 11, growth: 10, req: 900000, needs: ['supply-chain', 'pricing'] },
];

async function runSeed(mongoUri) {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to run seed script in production environment.');
  }

  const shouldDisconnect = mongoose.connection.readyState === 0;
  if (shouldDisconnect) {
    await connectDb(mongoUri);
  }

  // Clear existing collections for clean repeatable demo state
  await Promise.all([
    User.deleteMany({}),
    Cohort.deleteMany({}),
    Startup.deleteMany({}),
    Evaluation.deleteMany({}),
    KpiReport.deleteMany({}),
    HistoricalRecord.deleteMany({}),
    ModelVersion.deleteMany({}),
    AllocationPlan.deleteMany({}),
  ]);

  const adminPass = await hashPassword('AdminPass123!');
  const mentorPass = await hashPassword('MentorPass123!');
  const founderPass = await hashPassword('FounderPass123!');

  const admin = await User.create({
    name: 'Dr. Kavita Rao',
    email: 'admin@incubai.local',
    passwordHash: adminPass,
    role: 'admin',
  });

  const mentors = await User.insertMany([
    {
      name: 'Rohan Mehta',
      email: 'mentor1@incubai.local',
      passwordHash: mentorPass,
      role: 'mentor',
      skills: ['saas', 'gtm', 'enterprise', 'pricing'],
      capacityStartups: 6,
    },
    {
      name: 'Ananya Iyer',
      email: 'mentor2@incubai.local',
      passwordHash: mentorPass,
      role: 'mentor',
      skills: ['fintech', 'compliance', 'fundraising', 'unit-economics'],
      capacityStartups: 5,
    },
    {
      name: 'Vikram Kulkarni',
      email: 'mentor3@incubai.local',
      passwordHash: mentorPass,
      role: 'mentor',
      skills: ['iot', 'hardware', 'ip', 'supply-chain', 'clinical'],
      capacityStartups: 5,
    },
  ]);

  const closedCohort = await Cohort.create({
    name: 'Cohort 2025-Q4',
    startsOn: new Date('2025-10-01'),
    endsOn: new Date('2026-03-31'),
    status: 'closed',
    budget: {
      fundingINR: 6000000,
      mentorSlots: 10,
      seats: 20,
      labHours: 300,
      cloudCreditsINR: 1500000,
    },
    createdBy: admin._id,
  });

  const activeCohort = await Cohort.create({
    name: 'Cohort 2026-Q1',
    startsOn: new Date('2026-04-01'),
    endsOn: new Date('2026-12-31'),
    status: 'running',
    budget: {
      fundingINR: 9000000,
      mentorSlots: 14,
      seats: 30,
      labHours: 500,
      cloudCreditsINR: 2500000,
    },
    createdBy: admin._id,
  });

  // Synthetic historical dataset (800 records) + active model
  const synthetic = generateSyntheticDataset({ count: 800, seed: 42 });
  await HistoricalRecord.insertMany(synthetic.records);
  const trained = trainLogisticModel(synthetic.records, {
    seed: 42,
    lambda: 1.0,
    dataSource: 'synthetic',
  });

  const activeModel = await ModelVersion.create({
    name: 'logreg-synthetic-v1',
    trainedAt: new Date(),
    seed: 42,
    datasetHash: synthetic.datasetHash,
    dataSource: 'synthetic',
    featureSpec: trained.featureSpec,
    weights: trained.weights,
    intercept: trained.intercept,
    scaler: trained.scaler,
    metrics: trained.metrics,
    calibrationBins: trained.calibrationBins,
    importances: trained.importances,
    hyperparameters: trained.hyperparameters,
    convergence: trained.convergence,
    disclaimer: trained.disclaimer,
    isActive: true,
  });

  const rng = mulberry32(101);
  const months = [
    '2026-05',
    '2026-06',
    '2026-07',
    '2026-08',
    '2026-09',
    '2026-10',
    '2026-11',
    '2026-12',
  ];

  const createdStartups = [];
  for (let i = 0; i < STARTUP_PROFILES.length; i += 1) {
    const p = STARTUP_PROFILES[i];
    const founder = await User.create({
      name: `Founder ${i + 1}`,
      email: `founder${i + 1}@incubai.local`,
      passwordHash: founderPass,
      role: 'founder',
    });

    const status = i < 10 ? 'accepted' : i < 12 ? 'in-review' : 'submitted';
    const assignedMentors = [mentors[i % 3]._id, mentors[(i + 1) % 3]._id];

    const startup = await Startup.create({
      cohortId: activeCohort._id,
      founderId: founder._id,
      name: p.name,
      sector: SECTORS.includes(p.sector) ? p.sector : 'other',
      stage: STAGES.includes(p.stage) ? p.stage : 'mvp',
      tagline: `${p.name} delivers measurable operational efficiency in ${p.sector}.`,
      teamSize: 2 + (i % 7),
      founderExperienceYears: 2 + (i % 9),
      priorStartups: i % 3,
      hasTechCofounder: i % 4 !== 0,
      hasPrototype: p.stage !== 'idea',
      hasIP: i % 3 === 0,
      monthlyRevenueINR: p.rev,
      monthlyBurnINR: p.burn,
      cashOnHandINR: p.cash,
      customers: p.cust,
      monthlyGrowthPct: p.growth,
      marketSizeCroresINR: 500 + i * 350,
      fundingRequestedINR: p.req,
      needs: p.needs,
      reviewerIds: assignedMentors,
      status,
      decision:
        status === 'accepted'
          ? {
              by: admin._id,
              at: new Date('2026-04-15'),
              outcome: 'accepted',
              reason: 'Strong product-market fit and validated early customer traction',
            }
          : undefined,
    });
    createdStartups.push(startup);

    // 8 months of KPI history
    let rev = Math.max(0, Math.round(p.rev * 0.55));
    let cash = Math.round(p.cash + p.burn * 4);
    let cust = Math.max(0, Math.round(p.cust * 0.5));
    const kpiDocs = [];
    for (let m = 0; m < months.length; m += 1) {
      const growthFactor = 1 + (p.growth / 100) * (0.7 + 0.6 * rng());
      rev = p.rev === 0 ? 0 : Math.round(rev * Math.max(0.75, growthFactor));
      const burn = Math.round(p.burn * (0.95 + 0.1 * rng()));
      cash = Math.max(50000, cash + rev - burn);
      cust = p.cust === 0 ? 0 : Math.max(1, Math.round(cust * Math.max(0.9, growthFactor)));

      kpiDocs.push({
        startupId: startup._id,
        month: months[m],
        revenueINR: rev,
        burnINR: burn,
        cashINR: cash,
        customers: cust,
        milestonesDone: 2 + Math.floor(rng() * 3),
        milestonesPlanned: 4,
        mentorSessions: i === 6 && m >= 6 ? 0 : 1 + Math.floor(rng() * 2),
        note: `Monthly update for ${months[m]}`,
      });
    }
    await KpiReport.insertMany(kpiDocs);

    // Mentor evaluations
    for (const mId of assignedMentors) {
      const base = p.stage === 'revenue' ? 4 : p.stage === 'mvp' ? 3 : 2;
      await Evaluation.create({
        startupId: startup._id,
        mentorId: mId,
        scores: {
          team: Math.min(5, base + (i % 2)),
          product: Math.min(5, base + 1),
          market: Math.min(5, base + (rng() > 0.5 ? 1 : 0)),
          traction: Math.max(1, Math.min(5, p.rev > 200000 ? 4 : 3)),
          financial: Math.max(1, Math.min(5, p.cash / p.burn > 8 ? 4 : 3)),
          impact: 4,
        },
        comment: `Evaluated ${p.name} on core rubric dimensions.`,
      });
    }
  }

  // Create 1 draft allocation plan for the active cohort
  const enriched = [];
  for (const s of createdStartups.filter((st) => st.status === 'accepted')) {
    const kpis = await KpiReport.find({ startupId: s._id }).sort({ month: 1 }).lean();
    const prob = predict(activeModel, s).probability;
    const health = computeHealthScore({ modelProbability: prob, kpis, now: new Date() });
    enriched.push({
      id: String(s._id),
      name: s.name,
      fundingRequestedINR: s.fundingRequestedINR,
      expectedValue: prob,
      needs: s.needs,
      healthScore: health.score,
    });
  }

  const scenario = runAllocationScenario({
    startups: enriched,
    mentors: mentors.map((m) => ({
      id: String(m._id),
      skills: m.skills,
      capacityStartups: m.capacityStartups,
      currentLoad: 0,
    })),
    budget: activeCohort.budget,
    constraints: { reservePct: 10, minTrancheINR: 100000 },
    dataSource: 'synthetic',
  });

  await AllocationPlan.create({
    cohortId: activeCohort._id,
    name: 'Baseline Q1 Allocation Draft',
    status: 'draft',
    inputs: { budget: activeCohort.budget, constraints: { reservePct: 10, minTrancheINR: 100000 } },
    result: scenario.result,
    baselines: scenario.baselines,
    dataSource: scenario.dataSource,
    disclaimer: scenario.disclaimer,
    createdBy: admin._id,
  });

  await AuditLog.create({
    actorId: admin._id,
    role: 'admin',
    action: 'seed.initialize',
    targetType: 'Cohort',
    targetId: String(activeCohort._id),
    summary: `Initialized demo cohort ${activeCohort.name} with 14 startups and synthetic model`,
    reason: 'Initial demo environment seed',
  });

  if (shouldDisconnect) {
    await mongoose.disconnect();
  }

  return {
    cohorts: [closedCohort.name, activeCohort.name],
    startupsCount: createdStartups.length,
    modelMetrics: activeModel.metrics,
  };
}

if (require.main === module) {
  dotenv.config({ path: path.resolve(process.cwd(), '.env') });
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error('MONGODB_URI is required to run seed.');
    process.exit(1);
  }
  runSeed(uri)
    .then((res) => {
      console.log('Seed completed successfully:');
      console.log('  Admin login:   admin@incubai.local / AdminPass123!');
      console.log('  Mentor logins: mentor1@incubai.local .. mentor3@incubai.local / MentorPass123!');
      console.log('  Founder logins: founder1@incubai.local .. founder14@incubai.local / FounderPass123!');
      console.log('  Model test metrics:', JSON.stringify(res.modelMetrics));
    })
    .catch((err) => {
      console.error('Seed failed:', err.message);
      process.exit(1);
    });
}

module.exports = { runSeed };
