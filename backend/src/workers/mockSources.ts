import { logger } from "../infrastructure/logger.js";
import {
  DEFAULT_PRODUCT_MOCK_URL,
  DEFAULT_STRIPE_MOCK_URL,
  DEFAULT_ZENDESK_MOCK_URL,
} from "./mockSourceDefaults.js";

export type MockAccountRef = {
  id: string;
  domain: string;
  company_name: string;
};

export type FetchedMetrics = {
  product_usage: number;
  support_tickets: number;
  overdue_invoice: number;
};

export type CatalogAccount = MockAccountRef & {
  metrics: FetchedMetrics;
};

type SourceRow = {
  account_id?: string;
  domain?: string;
  company_name?: string;
  metric?: { value?: number };
  overdue_invoices?: number;
  open_tickets?: number;
  active_logins_30d?: number;
};

const RETRY_ATTEMPTS = 3;
const RETRY_BASE_MS = 250;

const PATHS = {
  stripe: "/mock/stripe/invoices",
  zendesk: "/mock/zendesk/tickets",
  product: "/mock/product/usage",
} as const;

export function sourceUrls() {
  return {
    stripe: process.env.STRIPE_MOCK_URL || DEFAULT_STRIPE_MOCK_URL,
    zendesk: process.env.ZENDESK_MOCK_URL || DEFAULT_ZENDESK_MOCK_URL,
    product: process.env.PRODUCT_MOCK_URL || DEFAULT_PRODUCT_MOCK_URL,
  };
}

function metricValue(row: SourceRow): number | null {
  if (typeof row.metric?.value === "number") return row.metric.value;
  if (typeof row.overdue_invoices === "number") return row.overdue_invoices;
  if (typeof row.open_tickets === "number") return row.open_tickets;
  if (typeof row.active_logins_30d === "number") return row.active_logins_30d;
  return null;
}

function indexRows(rows: SourceRow[]) {
  const byId = new Map<string, number>();
  const byDomain = new Map<string, number>();
  for (const row of rows) {
    const value = metricValue(row);
    if (value === null) continue;
    if (row.account_id) byId.set(row.account_id, value);
    if (row.domain) byDomain.set(row.domain.toLowerCase(), value);
  }
  return { byId, byDomain };
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchJsonWithRetry(
  url: string,
  path: string,
  init?: RequestInit,
  attempts = RETRY_ATTEMPTS,
): Promise<SourceRow[]> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const res = await fetch(`${url.replace(/\/$/, "")}${path}`, {
        ...init,
        headers: {
          accept: "application/json",
          ...(init?.headers ?? {}),
        },
      });
      if (!res.ok) {
        throw new Error(`${path} responded ${res.status}`);
      }
      const json = (await res.json()) as { data?: SourceRow[] };
      return Array.isArray(json.data) ? json.data : [];
    } catch (err) {
      lastError = err;
      logger.warn({ err, path, attempt, attempts }, "mock source fetch failed — retrying");
      if (attempt < attempts) {
        await sleep(RETRY_BASE_MS * 2 ** (attempt - 1));
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error(`Failed to fetch ${path}`);
}

/** POST to a mock source with retries so a transient failure does not crash ingestion. */
export async function postSourceWithRetry(
  url: string,
  path: string,
  accounts: MockAccountRef[],
  attempts = RETRY_ATTEMPTS,
): Promise<SourceRow[]> {
  return fetchJsonWithRetry(
    url,
    path,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ accounts }),
    },
    attempts,
  );
}

/** True when all three mock website base URLs resolve to non-empty strings. */
export function mockSourcesConfigured() {
  const urls = sourceUrls();
  return Boolean(urls.stripe && urls.zendesk && urls.product);
}

function mergeCatalog(rowsList: SourceRow[][]): MockAccountRef[] {
  const byId = new Map<string, MockAccountRef>();
  for (const rows of rowsList) {
    for (const row of rows) {
      const id = String(row.account_id ?? "").trim();
      const domain = String(row.domain ?? "").trim().toLowerCase();
      if (!id && !domain) continue;
      const key = id || domain;
      const existing = byId.get(key);
      byId.set(key, {
        id: id || existing?.id || key,
        domain: domain || existing?.domain || `${key}.com`,
        company_name:
          String(row.company_name ?? "").trim() ||
          existing?.company_name ||
          id ||
          domain ||
          "Unknown",
      });
    }
  }
  return [...byId.values()];
}

/**
 * GET the built-in catalogs from Stripe / Zendesk / Product mock websites.
 * This is the source of truth for which accounts appear in the dashboard portfolio.
 */
export async function fetchCatalogFromMockSources(): Promise<CatalogAccount[]> {
  const urls = sourceUrls();
  if (!urls.stripe || !urls.zendesk || !urls.product) {
    throw new Error("Mock source URLs are not configured");
  }

  const [stripeRows, zendeskRows, productRows] = await Promise.all([
    fetchJsonWithRetry(urls.stripe, PATHS.stripe, { method: "GET" }),
    fetchJsonWithRetry(urls.zendesk, PATHS.zendesk, { method: "GET" }),
    fetchJsonWithRetry(urls.product, PATHS.product, { method: "GET" }),
  ]);

  const accounts = mergeCatalog([stripeRows, zendeskRows, productRows]);
  if (accounts.length === 0) {
    throw new Error("Mock websites returned an empty account catalog");
  }

  const stripe = indexRows(stripeRows);
  const zendesk = indexRows(zendeskRows);
  const product = indexRows(productRows);

  const out: CatalogAccount[] = [];
  for (const account of accounts) {
    const domain = account.domain.toLowerCase();
    const overdue = stripe.byId.get(account.id) ?? stripe.byDomain.get(domain);
    const tickets = zendesk.byId.get(account.id) ?? zendesk.byDomain.get(domain);
    const usage = product.byId.get(account.id) ?? product.byDomain.get(domain);
    if (overdue === undefined || tickets === undefined || usage === undefined) {
      logger.warn({ accountId: account.id, domain }, "mock catalog missing a metric — skipping account");
      continue;
    }
    out.push({
      ...account,
      metrics: {
        overdue_invoice: overdue,
        support_tickets: tickets,
        product_usage: usage,
      },
    });
  }

  if (out.length === 0) {
    throw new Error("Mock websites returned catalog rows but no complete metric sets");
  }
  return out;
}

/**
 * Pull fresh metrics from the three mock websites for a known account list.
 * Values change on every successful fetch.
 */
export async function fetchMetricsFromMockSources(
  accounts: MockAccountRef[],
): Promise<Map<string, FetchedMetrics>> {
  const urls = sourceUrls();
  if (!urls.stripe || !urls.zendesk || !urls.product) {
    throw new Error("Mock source URLs are not configured");
  }

  const payload = accounts.map((a) => ({
    id: a.id,
    domain: a.domain,
    company_name: a.company_name,
  }));

  const [stripeRows, zendeskRows, productRows] = await Promise.all([
    postSourceWithRetry(urls.stripe, PATHS.stripe, payload),
    postSourceWithRetry(urls.zendesk, PATHS.zendesk, payload),
    postSourceWithRetry(urls.product, PATHS.product, payload),
  ]);

  const stripe = indexRows(stripeRows);
  const zendesk = indexRows(zendeskRows);
  const product = indexRows(productRows);

  const out = new Map<string, FetchedMetrics>();
  for (const account of accounts) {
    const domain = account.domain.toLowerCase();
    const overdue = stripe.byId.get(account.id) ?? stripe.byDomain.get(domain);
    const tickets = zendesk.byId.get(account.id) ?? zendesk.byDomain.get(domain);
    const usage = product.byId.get(account.id) ?? product.byDomain.get(domain);
    if (overdue === undefined || tickets === undefined || usage === undefined) {
      logger.warn({ accountId: account.id, domain }, "mock source missing metric for account");
      continue;
    }
    out.set(account.id, {
      overdue_invoice: overdue,
      support_tickets: tickets,
      product_usage: usage,
    });
  }
  return out;
}
