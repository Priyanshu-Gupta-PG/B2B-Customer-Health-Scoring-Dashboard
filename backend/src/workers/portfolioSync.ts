import { prisma } from "../infrastructure/prisma.js";
import { logger } from "../infrastructure/logger.js";
import { recalculateAll } from "../engine/RecalculationService.js";
import { backfillScoreHistory } from "../bootstrap/historyBackfill.js";
import {
  fetchCatalogFromMockSources,
  type CatalogAccount,
} from "./mockSources.js";

const PLANS = ["Starter", "Growth", "Business", "Enterprise"] as const;
const CSMS = ["Sarah Lopez", "Marcus Reed", "Priya Nair", "Tom Becker", "Elena Rossi"];

/** Stable demo plan / ARR / CSM derived from account id (mock sites don't provide CRM fields). */
export function crmDefaultsFor(accountId: string) {
  let hash = 0;
  for (let i = 0; i < accountId.length; i++) {
    hash = (hash * 31 + accountId.charCodeAt(i)) >>> 0;
  }
  const plan = PLANS[hash % PLANS.length];
  const planBase = { Starter: 12_000, Growth: 36_000, Business: 96_000, Enterprise: 240_000 }[plan];
  const arr = planBase + (hash % 40) * 100;
  const ownerCsm = CSMS[hash % CSMS.length];
  return { plan, arr, ownerCsm };
}

async function applyMetrics(accountId: string, metrics: CatalogAccount["metrics"], recordedAt: Date) {
  for (const [type, value] of Object.entries(metrics)) {
    const source = type === "product_usage" ? "product" : type === "support_tickets" ? "zendesk" : "stripe";
    await prisma.accountMetric.upsert({
      where: { accountId_metricType: { accountId, metricType: type } },
      create: {
        accountId,
        sourceApi: source,
        metricType: type,
        metricValue: value,
        recordedAt,
      },
      update: { metricValue: value, recordedAt },
    });
  }
}

/**
 * Replace the dashboard portfolio with the account catalog from the three mock websites,
 * apply their live metrics, recalculate scores, and backfill history when needed.
 */
export async function replacePortfolioFromMockWebsites(opts?: { backfillHistory?: boolean }) {
  const catalog = await fetchCatalogFromMockSources();
  const catalogIds = catalog.map((a) => a.id);
  const recordedAt = new Date();

  await prisma.$transaction(async (tx) => {
    await tx.account.deleteMany({
      where: { id: { notIn: catalogIds } },
    });

    for (const account of catalog) {
      const crm = crmDefaultsFor(account.id);
      await tx.account.upsert({
        where: { id: account.id },
        create: {
          id: account.id,
          companyName: account.company_name,
          domain: account.domain,
          plan: crm.plan,
          ownerCsm: crm.ownerCsm,
          arr: crm.arr,
          currentScore: 0,
          healthStatus: "Critical",
          lastActiveAt: recordedAt,
        },
        update: {
          companyName: account.company_name,
          domain: account.domain,
          lastActiveAt: recordedAt,
        },
      });
    }
  });

  // companyName is unique — if an upsert failed due to rename collisions, fix by updating names first.
  // (Handled above via deleteMany of non-catalog ids before upsert.)

  let applied = 0;
  for (const account of catalog) {
    await applyMetrics(account.id, account.metrics, recordedAt);
    applied += 1;
  }

  const { accounts: scored } = await recalculateAll();
  let historyInserted = 0;
  if (opts?.backfillHistory) {
    const history = await backfillScoreHistory(90);
    historyInserted = history.inserted;
  }

  logger.info(
    { catalog: catalog.length, applied, scored, historyInserted },
    "Portfolio replaced from mock websites",
  );

  return { catalog: catalog.length, applied, scored, historyInserted, accounts: catalog };
}

/** True when the DB still holds the old locally-generated Meridian/Vandelay-style portfolio. */
export async function portfolioNeedsMockReplace() {
  const total = await prisma.account.count();
  if (total === 0) return true;
  const fromMocks = await prisma.account.count({
    where: { id: { startsWith: "demo-" } },
  });
  return fromMocks !== total;
}
