import type { AccountMetric, MetricName, ScoringRule, SourceApi } from "@/types/api";

/** Deterministic PRNG so reloads produce the same portfolio. */
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeUuid(rand: () => number) {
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

/** Same catalog the Stripe / Zendesk / Product mock websites expose on GET. */
export const MOCK_WEBSITE_CATALOG = [
  { id: "demo-acme", domain: "acmecorp.com", company_name: "Acme Corp" },
  { id: "demo-northwind", domain: "northwindlabs.com", company_name: "Northwind Labs" },
  { id: "demo-globex", domain: "globexsystems.com", company_name: "Globex Systems" },
  { id: "demo-initech", domain: "initechtechnologies.com", company_name: "Initech Technologies" },
  { id: "demo-umbrella", domain: "umbrelladigital.com", company_name: "Umbrella Digital" },
  { id: "demo-stark", domain: "starkindustries.com", company_name: "Stark Industries" },
  { id: "demo-wayne", domain: "wayneenterprises.com", company_name: "Wayne Enterprises" },
  { id: "demo-hooli", domain: "hoolisoftware.com", company_name: "Hooli Software" },
  { id: "demo-piedpiper", domain: "piedpipercloud.com", company_name: "Pied Piper Cloud" },
  { id: "demo-aperture", domain: "aperturesystems.com", company_name: "Aperture Systems" },
  { id: "demo-tyrell", domain: "tyrellrobotics.com", company_name: "Tyrell Robotics" },
  { id: "demo-wonka", domain: "wonkatechnologies.com", company_name: "Wonka Technologies" },
  { id: "demo-cyberdyne", domain: "cyberdynelabs.com", company_name: "Cyberdyne Labs" },
  { id: "demo-soylent", domain: "soylentcorp.com", company_name: "Soylent Corp" },
  { id: "demo-massive", domain: "massivedynamic.com", company_name: "Massive Dynamic" },
  { id: "demo-dunder", domain: "dundermifflin.com", company_name: "Dunder Mifflin" },
  { id: "demo-bluth", domain: "bluthcompany.com", company_name: "Bluth Company" },
  { id: "demo-sterling", domain: "sterlingcooper.com", company_name: "Sterling Cooper" },
  { id: "demo-prestige", domain: "prestigeworldwide.com", company_name: "Prestige Worldwide" },
  { id: "demo-oceanic", domain: "oceanicairlines.com", company_name: "Oceanic Airlines" },
  { id: "demo-virtucon", domain: "virtuconindustries.com", company_name: "Virtucon Industries" },
  { id: "demo-gringotts", domain: "gringottsbank.com", company_name: "Gringotts Capital" },
  { id: "demo-monarch", domain: "monarchservices.com", company_name: "Monarch Services" },
  { id: "demo-lumon", domain: "lumonindustries.com", company_name: "Lumon Industries" },
  { id: "demo-arasaka", domain: "arasakacorp.com", company_name: "Arasaka Corp" },
  { id: "demo-weyland", domain: "weylandyutani.com", company_name: "Weyland-Yutani" },
  { id: "demo-rekall", domain: "rekallmemory.com", company_name: "Rekall Memory" },
  { id: "demo-nakatomi", domain: "nakatomiplaza.com", company_name: "Nakatomi Plaza" },
  { id: "demo-zorg", domain: "zorgindustries.com", company_name: "Zorg Industries" },
  { id: "demo-oscorp", domain: "oscorplabs.com", company_name: "Oscorp Labs" },
  { id: "demo-ollivander", domain: "ollivanders.com", company_name: "Ollivander Systems" },
  { id: "demo-kaiba", domain: "kaibacorp.com", company_name: "Kaiba Corp" },
  { id: "demo-shinra", domain: "shinraelectric.com", company_name: "Shinra Electric" },
  { id: "demo-abstergo", domain: "abstergoindustries.com", company_name: "Abstergo Industries" },
  { id: "demo-blackwood", domain: "blackwoodgroup.com", company_name: "Blackwood Group" },
  { id: "demo-helix", domain: "helixbiotech.com", company_name: "Helix Biotech" },
  { id: "demo-nimbus", domain: "nimbuscloud.com", company_name: "Nimbus Cloud" },
  { id: "demo-quantum", domain: "quantumcapital.com", company_name: "Quantum Capital" },
  { id: "demo-vertex", domain: "vertexanalytics.com", company_name: "Vertex Analytics" },
  { id: "demo-zenith", domain: "zenithhealth.com", company_name: "Zenith Health" },
  { id: "demo-harbor", domain: "harborlogistics.com", company_name: "Harbor Logistics" },
  { id: "demo-beacon", domain: "beaconnetworks.com", company_name: "Beacon Networks" },
  { id: "demo-summit", domain: "summitdynamics.com", company_name: "Summit Dynamics" },
  { id: "demo-cobalt", domain: "cobaltdigital.com", company_name: "Cobalt Digital" },
  { id: "demo-granite", domain: "graniteholdings.com", company_name: "Granite Holdings" },
  { id: "demo-ember", domain: "embersoftware.com", company_name: "Ember Software" },
  { id: "demo-juniper", domain: "juniperlabs.com", company_name: "Juniper Labs" },
  { id: "demo-meridian", domain: "meridianindustries.com", company_name: "Meridian Industries" },
  { id: "demo-vandelay", domain: "vandelayindustries.com", company_name: "Vandelay Industries" },
  { id: "demo-initechwest", domain: "initechwest.com", company_name: "Initech West" },
] as const;

const PLANS = ["Starter", "Growth", "Business", "Enterprise"] as const;
const CSMS = ["Sarah Lopez", "Marcus Reed", "Priya Nair", "Tom Becker", "Elena Rossi"];

export interface SeedAccount {
  id: string;
  company_name: string;
  domain: string;
  plan: (typeof PLANS)[number];
  owner_csm: string;
  arr: number;
  created_at: string;
  last_active_at: string | null;
  /** raw ingested metrics keyed by metric name */
  raw: Record<MetricName, number>;
  /** 90-day score history, oldest first; last element is replaced by current score at runtime */
  history: number[];
}

export const METRIC_META: Record<
  MetricName,
  { source: SourceApi; label: string; unit: string; normaliseBy: number }
> = {
  product_usage: { source: "product", label: "Active logins (30d)", unit: "logins", normaliseBy: 60 },
  support_tickets: { source: "zendesk", label: "Open support tickets", unit: "tickets", normaliseBy: 10 },
  overdue_invoice: { source: "stripe", label: "Overdue invoices", unit: "invoices", normaliseBy: 5 },
};

export function defaultRules(rand: () => number): ScoringRule[] {
  const ts = new Date(Date.now() - 1000 * 60 * 60 * 24 * 19).toISOString();
  return [
    {
      id: makeUuid(rand),
      metric_name: "product_usage",
      weight_percentage: 40,
      impact_direction: "positive",
      threshold: null,
      is_active: true,
      updated_at: ts,
    },
    {
      id: makeUuid(rand),
      metric_name: "support_tickets",
      weight_percentage: 30,
      impact_direction: "negative",
      threshold: 40,
      is_active: true,
      updated_at: ts,
    },
    {
      id: makeUuid(rand),
      metric_name: "overdue_invoice",
      weight_percentage: 30,
      impact_direction: "negative",
      threshold: 40,
      is_active: true,
      updated_at: ts,
    },
  ];
}

/**
 * Portfolio from the mock-website catalog — metric values start at 0 and are
 * filled from the live Stripe / Zendesk / product feeds (see mockSources.ts).
 */
export function buildSeedAccounts(_count: number, rand: () => number): SeedAccount[] {
  const out: SeedAccount[] = [];
  const now = Date.now();
  const DAY = 86_400_000;

  for (const row of MOCK_WEBSITE_CATALOG) {
    const plan = PLANS[Math.floor(rand() * PLANS.length)];
    const planBase = { Starter: 12_000, Growth: 36_000, Business: 96_000, Enterprise: 240_000 }[plan];
    const arr = planBase + Math.floor(rand() * 40) * 100;
    const inactiveDays = Math.floor(rand() * 14);
    const createdDaysAgo = 120 + Math.floor(rand() * 700);

    out.push({
      id: row.id,
      company_name: row.company_name,
      domain: row.domain,
      plan,
      owner_csm: CSMS[Math.floor(rand() * CSMS.length)],
      arr,
      created_at: new Date(now - createdDaysAgo * DAY).toISOString(),
      last_active_at: new Date(now - inactiveDays * DAY - Math.floor(rand() * DAY)).toISOString(),
      raw: { product_usage: 0, support_tickets: 0, overdue_invoice: 0 },
      history: new Array(90).fill(0),
    });
  }

  return out;
}

export function metricsFor(account: SeedAccount, recordedAt: string): AccountMetric[] {
  return (Object.keys(METRIC_META) as MetricName[]).map((name) => ({
    id: `${account.id}:${name}`,
    source_api: METRIC_META[name].source,
    metric_type: name,
    label: METRIC_META[name].label,
    metric_value: account.raw[name],
    unit: METRIC_META[name].unit,
    recorded_at: recordedAt,
  }));
}
