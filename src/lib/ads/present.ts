import type { ResolvedRange } from "../dates";
import { objectiveLabel, platformLabel, resultLabel } from "./labels";
import { adSetDays, campaignDays, sumDaily } from "./metrics";
import { platformNote, type Suggestion } from "./rules";
import { commentSource, ruleBasedSummary } from "./summary";
import type { PlatformScope } from "./scope";
import type { Account, Ad, AdSet, Campaign, Platform, Status } from "./types";
import type {
  AccountView,
  AdSetView,
  AdView,
  CampaignView,
  ChangePreview,
  CurrencyGroup,
  MetricView,
  PlatformGroup,
  ResultSlice,
  SeriesPoint,
  SuggestionView,
} from "./view";

type Fold = {
  spend: number;
  impressions: number;
  clicks: number;
  value: number;
  metaImpressions: number;
  metaReach: number;
  slices: Map<string, number>;
};

function emptyFold(): Fold {
  return {
    spend: 0,
    impressions: 0,
    clicks: 0,
    value: 0,
    metaImpressions: 0,
    metaReach: 0,
    slices: new Map(),
  };
}

function addSlice(fold: Fold, label: string, results: number) {
  if (results === 0) return;
  fold.slices.set(label, (fold.slices.get(label) ?? 0) + results);
}

function toMetric(fold: Fold): MetricView {
  const slices: ResultSlice[] = [...fold.slices.entries()]
    .map(([label, results]) => ({ label, results }))
    .sort((a, b) => b.results - a.results);
  const single = slices.length === 1 ? slices[0].results : 0;
  const reach = fold.metaReach > 0 ? fold.metaReach : null;
  return {
    spend: fold.spend,
    impressions: fold.impressions,
    reach,
    clicks: fold.clicks,
    ctr: fold.impressions > 0 ? fold.clicks / fold.impressions : null,
    cpc: fold.clicks > 0 ? fold.spend / fold.clicks : null,
    cpm: fold.impressions > 0 ? (fold.spend / fold.impressions) * 1000 : null,
    resultBreakdown: slices,
    cpr: single > 0 ? fold.spend / single : null,
    frequency: reach != null && reach > 0 ? fold.metaImpressions / reach : null,
    roas: fold.spend > 0 && fold.value > 0 ? fold.value / fold.spend : null,
    value: fold.value,
  };
}

function foldDays(
  days: { date: string; spend: number; impressions: number; reach: number; clicks: number; results: number; value: number }[],
  from: string,
  to: string,
  platform: Account["platform"],
  label: string,
): Fold {
  const totals = sumDaily(days, from, to);
  const fold = emptyFold();
  fold.spend = totals.spend;
  fold.impressions = totals.impressions;
  fold.clicks = totals.clicks;
  fold.value = totals.value;
  if (platform === "meta") {
    fold.metaImpressions = totals.impressions;
    fold.metaReach = totals.reach;
  }
  addSlice(fold, label, totals.results);
  return fold;
}

function merge(into: Fold, extra: Fold) {
  into.spend += extra.spend;
  into.impressions += extra.impressions;
  into.clicks += extra.clicks;
  into.value += extra.value;
  into.metaImpressions += extra.metaImpressions;
  into.metaReach += extra.metaReach;
  for (const [label, results] of extra.slices) addSlice(into, label, results);
}

function seriesFrom(days: { date: string; spend: number }[], from: string, to: string): SeriesPoint[] {
  const map = new Map<string, number>();
  for (const day of days) {
    if (day.date < from || day.date > to) continue;
    map.set(day.date, (map.get(day.date) ?? 0) + day.spend);
  }
  const points: SeriesPoint[] = [];
  if (from > to) return points;
  for (let date = from; date <= to; date = nextDate(date)) {
    points.push({ date, spend: map.get(date) ?? 0 });
  }
  return points;
}

function nextDate(iso: string): string {
  const [year, month, day] = iso.split("-").map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day + 1));
  return utc.toISOString().slice(0, 10);
}

function adView(account: Account, campaign: Campaign, ad: Ad, from: string, to: string): AdView {
  return {
    id: ad.id,
    name: ad.name,
    status: ad.status,
    metrics: toMetric(foldDays(ad.daily, from, to, account.platform, resultLabel(campaign.objective))),
  };
}

function adSetView(account: Account, campaign: Campaign, adSet: AdSet, from: string, to: string): AdSetView {
  return {
    id: adSet.id,
    name: adSet.name,
    status: adSet.status,
    dailyBudget: adSet.dailyBudget,
    metrics: toMetric(foldDays(adSetDays(adSet), from, to, account.platform, resultLabel(campaign.objective))),
    ads: adSet.ads.map((ad) => adView(account, campaign, ad, from, to)),
  };
}

function campaignView(account: Account, campaign: Campaign, from: string, to: string): CampaignView {
  return {
    id: campaign.id,
    name: campaign.name,
    objectiveLabel: objectiveLabel(campaign.objective),
    status: campaign.status,
    dailyBudget: campaign.dailyBudget,
    budgetShared: campaign.budgetShared,
    trackedResults: campaign.trackedResults,
    metrics: toMetric(foldDays(campaignDays(campaign), from, to, account.platform, resultLabel(campaign.objective))),
    adSets: campaign.adSets.map((adSet) => adSetView(account, campaign, adSet, from, to)),
  };
}

export function presentAccounts(
  accounts: Account[],
  range: ResolvedRange,
  today: string,
  suggestions: Suggestion[],
): AccountView[] {
  return accounts.map((account) => {
    const fold = emptyFold();
    const previous = emptyFold();
    const days: { date: string; spend: number }[] = [];
    for (const campaign of account.campaigns) {
      const label = resultLabel(campaign.objective);
      merge(fold, foldDays(campaignDays(campaign), range.from, range.to, account.platform, label));
      if (range.compare) {
        merge(previous, foldDays(campaignDays(campaign), range.compareFrom, range.compareTo, account.platform, label));
      }
      for (const day of campaignDays(campaign)) days.push(day);
    }
    const ownSuggestions = suggestions.filter((item) => item.accountId === account.id);
    return {
      id: account.id,
      platform: account.platform,
      platformLabel: platformLabel(account.platform),
      name: account.name,
      client: account.client,
      currency: account.currency,
      sample: account.sample,
      tracked: account.tracked,
      metricsLoaded: account.metricsLoaded,
      comment: ruleBasedSummary(commentSource(account, today, ownSuggestions)),
      metrics: toMetric(fold),
      previous: range.compare ? toMetric(previous) : null,
      series: seriesFrom(days, range.from, range.to),
      campaigns: account.metricsLoaded
        ? account.campaigns.map((campaign) => campaignView(account, campaign, range.from, range.to))
        : [],
    };
  });
}

export function groupByPlatform(accounts: AccountView[], range: ResolvedRange, scope: PlatformScope = "all"): PlatformGroup[] {
  const platforms: Platform[] = scope === "all" ? ["meta", "google"] : [scope];
  return platforms.map((platform) => ({
    platform,
    platformLabel: platformLabel(platform),
    groups: groupByCurrency(
      accounts.filter((account) => account.platform === platform),
      range,
    ),
  }));
}

export function groupByCurrency(accounts: AccountView[], range: ResolvedRange): CurrencyGroup[] {
  const tracked = accounts.filter((account) => account.tracked && account.metricsLoaded);
  const currencies = [...new Set(tracked.map((account) => account.currency))];
  currencies.sort((a, b) => (a === "TRY" ? -1 : b === "TRY" ? 1 : a.localeCompare(b)));
  return currencies.map((currency) => {
    const rows = tracked.filter((account) => account.currency === currency);
    const fold = emptyFold();
    const previous = emptyFold();
    const byDate = new Map<string, number>();
    for (const account of rows) {
      merge(fold, metricToFold(account.metrics, account.platform));
      if (account.previous) merge(previous, metricToFold(account.previous, account.platform));
      for (const point of account.series) byDate.set(point.date, (byDate.get(point.date) ?? 0) + point.spend);
    }
    return {
      currency,
      metrics: toMetric(fold),
      previous: range.compare ? toMetric(previous) : null,
      series: [...byDate.entries()]
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([date, spend]) => ({ date, spend })),
      accounts: rows,
    };
  });
}

function metricToFold(metric: MetricView, platform: Account["platform"]): Fold {
  const fold = emptyFold();
  fold.spend = metric.spend;
  fold.impressions = metric.impressions;
  fold.clicks = metric.clicks;
  fold.value = metric.value;
  if (platform === "meta" && metric.reach != null) {
    fold.metaReach = metric.reach;
    fold.metaImpressions = metric.frequency != null && metric.frequency > 0 ? metric.reach * metric.frequency : metric.impressions;
  }
  for (const slice of metric.resultBreakdown) addSlice(fold, slice.label, slice.results);
  return fold;
}

export function toSuggestionViews(suggestions: Suggestion[]): SuggestionView[] {
  return suggestions.map((item) => ({
    id: item.id,
    accountId: item.accountId,
    accountName: item.accountName,
    client: item.client,
    platform: item.platform,
    platformLabel: platformLabel(item.platform),
    currency: item.currency,
    sample: item.sample,
    entityType: item.entityType,
    entityId: item.entityId,
    entityName: item.entityName,
    entityLabel: item.entityLabel,
    context: item.context,
    rule: item.rule,
    tone: item.tone,
    title: item.title,
    why: item.why,
    effect: item.effect,
    action: item.action,
    beforeLabel: item.beforeLabel,
    afterLabel: item.afterLabel,
    expectedStatus: item.expectedStatus,
    expectedBudget: item.expectedBudget,
    nextStatus: item.nextStatus,
    nextBudget: item.nextBudget,
  }));
}

export function suggestionPreview(item: SuggestionView): ChangePreview {
  return {
    sample: item.sample,
    platformLabel: item.platformLabel,
    accountName: item.accountName,
    entityLabel: item.entityLabel,
    entityName: item.entityName,
    actionLabel: item.action === "pause" ? "Duraklat" : "Günlük bütçeyi değiştir",
    beforeLabel: item.beforeLabel,
    afterLabel: item.afterLabel,
    note: platformNote(item.sample, item.platform),
    extra: item.context === item.accountName ? undefined : item.context,
    payload: {
      accountId: item.accountId,
      entityType: item.entityType,
      entityId: item.entityId,
      action: item.action,
      expectedStatus: item.expectedStatus ?? undefined,
      expectedBudget: item.expectedBudget,
      suggestionId: item.id,
      dailyBudget: item.nextBudget ?? undefined,
    },
  };
}

export function manualPreview(input: {
  account: AccountView;
  entityType: "campaign" | "adset" | "ad";
  entityId: string;
  entityName: string;
  entityLabel: string;
  context?: string;
  action: "pause" | "resume" | "set_budget";
  status: Status;
  dailyBudget: number | null;
  nextBudget?: number;
  budgetShared?: boolean;
}): ChangePreview {
  const pause = input.action === "pause";
  const before = input.action === "set_budget" && input.dailyBudget != null
    ? formatBudget(input.dailyBudget, input.account.currency)
    : input.status === "ACTIVE" ? "Yayında" : "Duraklatıldı";
  const after = input.action === "set_budget" && input.nextBudget != null
    ? formatBudget(input.nextBudget, input.account.currency)
    : pause ? "Duraklatıldı" : "Yayında";
  return {
    sample: input.account.sample,
    platformLabel: input.account.platformLabel,
    accountName: input.account.name,
    entityLabel: input.entityLabel,
    entityName: input.entityName,
    actionLabel: input.action === "pause" ? "Duraklat" : input.action === "resume" ? "Yeniden başlat" : "Günlük bütçeyi değiştir",
    beforeLabel: before,
    afterLabel: after,
    note: platformNote(input.account.sample, input.account.platform),
    extra: input.budgetShared ? "Bu bütçe birden fazla kampanyada ortak olabilir." : input.context,
    payload: {
      accountId: input.account.id,
      entityType: input.entityType,
      entityId: input.entityId,
      action: input.action,
      expectedStatus: input.status,
      expectedBudget: input.action === "set_budget" ? input.dailyBudget : null,
      dailyBudget: input.nextBudget,
    },
  };
}

function formatBudget(value: number, currency: string): string {
  return new Intl.NumberFormat("tr-TR", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(value);
}
