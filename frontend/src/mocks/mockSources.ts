import type { MetricName } from "@/types/api";

export const DEFAULT_STRIPE_MOCK_URL = "https://ledger-wire-stripe-mock.vercel.app";
export const DEFAULT_ZENDESK_MOCK_URL = "https://desk-relay-zendesk-mock.vercel.app";
export const DEFAULT_PRODUCT_MOCK_URL = "https://signal-meter-product-mock.vercel.app";

export type MockAccountRef = {
  id: string;
  domain: string;
  company_name: string;
};

export type FetchedMetrics = Record<MetricName, number>;

export type CatalogAccount = MockAccountRef & { metrics: FetchedMetrics };

type SourceRow = {
  account_id?: string;
  domain?: string;
  company_name?: string;
  metric?: { value?: number };
  overdue_invoices?: number;
  open_tickets?: number;
  active_logins_30d?: number;
};

function sourceUrls() {
  return {
    stripe: process.env.NEXT_PUBLIC_STRIPE_MOCK_URL || DEFAULT_STRIPE_MOCK_URL,
    zendesk: process.env.NEXT_PUBLIC_ZENDESK_MOCK_URL || DEFAULT_ZENDESK_MOCK_URL,
    product: process.env.NEXT_PUBLIC_PRODUCT_MOCK_URL || DEFAULT_PRODUCT_MOCK_URL,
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

async function getSource(url: string, path: string): Promise<SourceRow[]> {
  const res = await fetch(`${url.replace(/\/$/, "")}${path}`, {
    method: "GET",
    headers: { accept: "application/json" },
  });
  if (!res.ok) throw new Error(`${path} responded ${res.status}`);
  const json = (await res.json()) as { data?: SourceRow[] };
  return Array.isArray(json.data) ? json.data : [];
}

async function postSource(url: string, path: string, accounts: MockAccountRef[]): Promise<SourceRow[]> {
  const res = await fetch(`${url.replace(/\/$/, "")}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ accounts }),
  });
  if (!res.ok) {
    throw new Error(`${path} responded ${res.status}`);
  }
  const json = (await res.json()) as { data?: SourceRow[] };
  return Array.isArray(json.data) ? json.data : [];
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
          String(row.company_name ?? "").trim() || existing?.company_name || id || domain || "Unknown",
      });
    }
  }
  return [...byId.values()];
}

/** GET catalogs + metrics from the three live mock websites. */
export async function fetchCatalogFromMockSources(): Promise<CatalogAccount[]> {
  const urls = sourceUrls();
  const [stripeRows, zendeskRows, productRows] = await Promise.all([
    getSource(urls.stripe, "/mock/stripe/invoices"),
    getSource(urls.zendesk, "/mock/zendesk/tickets"),
    getSource(urls.product, "/mock/product/usage"),
  ]);

  const accounts = mergeCatalog([stripeRows, zendeskRows, productRows]);
  const stripe = indexRows(stripeRows);
  const zendesk = indexRows(zendeskRows);
  const product = indexRows(productRows);

  const out: CatalogAccount[] = [];
  for (const account of accounts) {
    const domain = account.domain.toLowerCase();
    const overdue = stripe.byId.get(account.id) ?? stripe.byDomain.get(domain);
    const tickets = zendesk.byId.get(account.id) ?? zendesk.byDomain.get(domain);
    const usage = product.byId.get(account.id) ?? product.byDomain.get(domain);
    if (overdue === undefined || tickets === undefined || usage === undefined) continue;
    out.push({
      ...account,
      metrics: {
        overdue_invoice: overdue,
        support_tickets: tickets,
        product_usage: usage,
      },
    });
  }
  return out;
}

/** Fetch product_usage / support_tickets / overdue_invoice from the three live mock sites. */
export async function fetchMetricsFromMockSources(
  accounts: MockAccountRef[],
): Promise<Map<string, FetchedMetrics>> {
  const urls = sourceUrls();
  const payload = accounts.map((a) => ({
    id: a.id,
    domain: a.domain,
    company_name: a.company_name,
  }));

  const [stripeRows, zendeskRows, productRows] = await Promise.all([
    postSource(urls.stripe, "/mock/stripe/invoices", payload),
    postSource(urls.zendesk, "/mock/zendesk/tickets", payload),
    postSource(urls.product, "/mock/product/usage", payload),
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
    if (overdue === undefined || tickets === undefined || usage === undefined) continue;
    out.set(account.id, {
      overdue_invoice: overdue,
      support_tickets: tickets,
      product_usage: usage,
    });
  }
  return out;
}
