import { prisma } from "../infrastructure/prisma.js";
import { logger } from "../infrastructure/logger.js";
import { ScoringCalculator } from "../engine/ScoringCalculator.js";
import { mockSourcesConfigured } from "./mockSources.js";
import { replacePortfolioFromMockWebsites } from "./portfolioSync.js";

export async function acquireLock(name: string): Promise<boolean> {
  try {
    await prisma.jobLock.create({ data: { name, lockedAt: new Date() } });
    return true;
  } catch {
    const existing = await prisma.jobLock.findUnique({ where: { name } });
    if (existing && Date.now() - existing.lockedAt.getTime() > 10 * 60_000) {
      await prisma.jobLock.delete({ where: { name } }).catch(() => undefined);
      return acquireLock(name);
    }
    return false;
  }
}

export async function releaseLock(name: string) {
  await prisma.jobLock.delete({ where: { name } }).catch(() => undefined);
}

export async function runIngestion() {
  const locked = await acquireLock("ingestion");
  if (!locked) {
    logger.warn("ingestion skipped — lock held");
    return { skipped: true, accounts: 0 };
  }

  try {
    if (!mockSourcesConfigured()) {
      throw new Error(
        "Mock source URLs are not configured (STRIPE_MOCK_URL, ZENDESK_MOCK_URL, PRODUCT_MOCK_URL)",
      );
    }

    await prisma.systemState.upsert({
      where: { id: "singleton" },
      create: { id: "singleton", cronStatus: "running" },
      update: { cronStatus: "running" },
    });

    // Portfolio + metrics both come from the three mock websites (GET catalogs).
    const portfolio = await replacePortfolioFromMockWebsites({ backfillHistory: false });

    await prisma.systemState.upsert({
      where: { id: "singleton" },
      create: { id: "singleton", cronStatus: "idle", lastIngestionAt: new Date() },
      update: { cronStatus: "idle", lastIngestionAt: new Date() },
    });
    logger.info(
      {
        accounts: portfolio.scored,
        updated: portfolio.applied,
        mode: "mock-websites-catalog",
      },
      "ingestion complete",
    );
    return {
      skipped: false,
      accounts: portfolio.scored,
      updated: portfolio.applied,
      mode: "mock-websites-catalog" as const,
    };
  } catch (err) {
    await prisma.systemState
      .update({
        where: { id: "singleton" },
        data: { cronStatus: "stalled" },
      })
      .catch(() => undefined);
    logger.error({ err }, "ingestion failed");
    throw err;
  } finally {
    await releaseLock("ingestion");
  }
}

export async function runDailySnapshots() {
  const locked = await acquireLock("snapshots");
  if (!locked) return;
  try {
    const accounts = await prisma.account.findMany();
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    await prisma.scoreSnapshot.createMany({
      data: accounts.map((a) => ({
        accountId: a.id,
        calculatedScore: a.currentScore,
        healthStatus: a.healthStatus || ScoringCalculator.getStatusTier(a.currentScore),
        recordedAt: today,
      })),
    });
    logger.info({ count: accounts.length }, "daily snapshots written");
  } finally {
    await releaseLock("snapshots");
  }
}
