import type { EntityType, Platform, Status } from "./types";

export type ResultSlice = { label: string; results: number };

export type MetricView = {
  spend: number;
  impressions: number;
  reach: number | null;
  clicks: number;
  ctr: number | null;
  cpc: number | null;
  cpm: number | null;
  resultBreakdown: ResultSlice[];
  cpr: number | null;
  frequency: number | null;
  roas: number | null;
  value: number;
};

export type SeriesPoint = { date: string; spend: number };

export type AdView = {
  id: string;
  name: string;
  status: Status;
  metrics: MetricView;
};

export type AdSetView = {
  id: string;
  name: string;
  status: Status;
  dailyBudget: number | null;
  metrics: MetricView;
  ads: AdView[];
};

export type CampaignView = {
  id: string;
  name: string;
  objectiveLabel: string;
  status: Status;
  dailyBudget: number | null;
  budgetShared: boolean;
  trackedResults: boolean;
  metrics: MetricView;
  adSets: AdSetView[];
};

export type AccountView = {
  id: string;
  platform: Platform;
  platformLabel: string;
  name: string;
  client: string;
  currency: string;
  sample: boolean;
  tracked: boolean;
  metricsLoaded: boolean;
  comment: string;
  metrics: MetricView;
  previous: MetricView | null;
  series: SeriesPoint[];
  campaigns: CampaignView[];
};

export type SuggestionView = {
  id: string;
  accountId: string;
  accountName: string;
  client: string;
  platform: Platform;
  platformLabel: string;
  currency: string;
  sample: boolean;
  entityType: EntityType;
  entityId: string;
  entityName: string;
  entityLabel: string;
  context: string;
  rule: string;
  tone: "bad" | "warn" | "good";
  title: string;
  why: string;
  effect: string;
  action: "pause" | "resume" | "set_budget";
  beforeLabel: string;
  afterLabel: string;
  expectedStatus: Status | null;
  expectedBudget: number | null;
  nextStatus: Status | null;
  nextBudget: number | null;
};

export type ChangePreview = {
  sample: boolean;
  platformLabel: string;
  accountName: string;
  entityLabel: string;
  entityName: string;
  actionLabel: string;
  beforeLabel: string;
  afterLabel: string;
  note: string;
  extra?: string;
  payload: {
    accountId: string;
    entityType: EntityType;
    entityId: string;
    action: "pause" | "resume" | "set_budget";
    dailyBudget?: number;
    expectedStatus?: Status;
    expectedBudget?: number | null;
    suggestionId?: string;
  };
};

export type CurrencyGroup = {
  currency: string;
  metrics: MetricView;
  previous: MetricView | null;
  series: SeriesPoint[];
  accounts: AccountView[];
};

export type PlatformGroup = {
  platform: Platform;
  platformLabel: string;
  groups: CurrencyGroup[];
};

export type WeeklyRow = { label: string; current: string; previous: string; delta: string | null };

export type WeeklyReport = {
  accountId: string;
  platform: Platform;
  title: string;
  sample: boolean;
  currency: string;
  paragraphs: string[];
  rows: WeeklyRow[];
  copyText: string;
};

export type PlatformWeek = {
  platform: Platform;
  currency: string;
  accounts: number;
  /** True when every account in the bucket is sample data, false when every one is live, null when mixed. */
  sample: boolean | null;
  spend: number;
  previousSpend: number;
  clicks: number;
  previousClicks: number;
};
