import bcrypt from "bcryptjs";
import { prisma } from "../infrastructure/prisma.js";
import { logger } from "../infrastructure/logger.js";
import { replacePortfolioFromMockWebsites } from "../workers/portfolioSync.js";

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeUuid(rand: () => number) {
  const hex = "0123456789abcdef";
  let out = "";
  for (let i = 0; i < 36; i++) {
    if (i === 8 || i === 13 || i === 18 || i === 23) out += "-";
    else if (i === 14) out += "4";
    else if (i === 19) out += hex[(Math.floor(rand() * 16) & 0x3) | 0x8];
    else out += hex[Math.floor(rand() * 16)];
  }
  return out;
}

/** Full demo seed. Wipes demo tables, then builds the portfolio from the mock websites. */
export async function runDemoSeed() {
  const rand = mulberry32(20260903);
  const adminHash = await bcrypt.hash("Admin123!", 12);
  const csmHash = await bcrypt.hash("Csm12345!", 12);

  await prisma.auditLog.deleteMany();
  await prisma.playbookTask.deleteMany();
  await prisma.scoreSnapshot.deleteMany();
  await prisma.accountMetric.deleteMany();
  await prisma.account.deleteMany();
  await prisma.scoringRule.deleteMany();
  await prisma.adminUser.deleteMany();
  await prisma.systemState.deleteMany();

  await prisma.adminUser.createMany({
    data: [
      {
        id: "550e8400-e29b-41d4-a716-446655440000",
        email: "admin@company.com",
        passwordHash: adminHash,
        role: "admin",
        name: "David Chen",
      },
      {
        id: "550e8400-e29b-41d4-a716-446655440001",
        email: "csm@company.com",
        passwordHash: csmHash,
        role: "csm",
        name: "Sarah Lopez",
      },
    ],
  });

  const rules = [
    { id: makeUuid(rand), metricName: "product_usage", weightPercentage: 40, impactDirection: "positive", threshold: null as number | null },
    { id: makeUuid(rand), metricName: "support_tickets", weightPercentage: 30, impactDirection: "negative", threshold: 40 },
    { id: makeUuid(rand), metricName: "overdue_invoice", weightPercentage: 30, impactDirection: "negative", threshold: 40 },
  ];
  await prisma.scoringRule.createMany({
    data: rules.map((r) => ({
      id: r.id,
      metricName: r.metricName,
      weightPercentage: r.weightPercentage,
      impactDirection: r.impactDirection,
      threshold: r.threshold,
      isActive: true,
    })),
  });

  logger.info("Seeding portfolio from Stripe / Zendesk / Product mock websites");
  const portfolio = await replacePortfolioFromMockWebsites({ backfillHistory: true });

  const recordedAt = new Date();
  await prisma.systemState.create({
    data: { id: "singleton", cronStatus: "idle", lastIngestionAt: recordedAt },
  });

  await prisma.auditLog.create({
    data: {
      actorId: "550e8400-e29b-41d4-a716-446655440000",
      actorEmail: "admin@company.com",
      action: "RULE_UPDATED",
      metricName: "overdue_invoice",
      beforeState: { weight_percentage: 20 },
      afterState: { weight_percentage: 30 },
      createdAt: new Date(Date.now() - 19 * 86_400_000),
    },
  });

  logger.info(
    { accounts: portfolio.catalog, scored: portfolio.scored, historyInserted: portfolio.historyInserted },
    "Demo seed complete (portfolio from mock websites)",
  );
}

/** Seed only when the database has no admin users (safe for Render free-tier boot). */
export async function seedIfEmpty() {
  const existing = await prisma.adminUser.count();
  if (existing > 0 && process.env.FORCE_SEED !== "true") {
    logger.info({ existing }, "Database already seeded — skipping");
    return { seeded: false };
  }
  await runDemoSeed();
  return { seeded: true };
}
