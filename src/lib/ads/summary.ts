import { addDays, suggestionWindow } from "../dates";
import { formatMoney, formatNumber, formatPercent, formatRoas, deltaLabel } from "../format";
import { platformLabel, resultLabel } from "./labels";
import { campaignDays, rates, sumDaily } from "./metrics";
import type { Suggestion } from "./rules";
import type { PlatformScope } from "./scope";
import type { Account, Platform } from "./types";
import type { PlatformWeek, WeeklyReport } from "./view";

/**
 * Düz Türkçe özet.
 * İleride bir dil modeli bağlamak için aynı girdiyi kullan.
 * Şu an kural cümlesi kurar; reklam verisi hiçbir dış servise gitmez.
 */
export type SummarySource = {
  accountName: string;
  currency: string;
  spend: number;
  clicks: number;
  ctr: number | null;
  findings: { title: string }[];
};

export interface PerformanceSummarizer {
  summarize(source: SummarySource): Promise<string>;
}

export function ruleBasedSummary(source: SummarySource): string {
  const finding = source.findings[0]?.title;
  const lead = `${source.accountName} son 30 günde ${formatMoney(source.spend, source.currency)} harcadı, ${formatNumber(source.clicks)} tıklama aldı.`;
  const ctr = source.ctr == null ? "" : ` Tıklama oranı ${formatPercent(source.ctr)}.`;
  if (!finding) return `${lead}${ctr} Bu hesapta şu an öne çıkan bir uyarı yok.`;
  return `${lead}${ctr} Öne çıkan yorum: ${finding}.`;
}

export const summarizer: PerformanceSummarizer = {
  async summarize(source) {
    return ruleBasedSummary(source);
  },
};

export function weeklyReports(accounts: Account[], today: string, suggestions: Suggestion[]): WeeklyReport[] {
  const yesterday = addDays(today, -1);
  const from = addDays(yesterday, -6);
  const prevTo = addDays(from, -1);
  const prevFrom = addDays(prevTo, -6);
  return accounts
    .filter((account) => account.tracked && account.metricsLoaded)
    .map((account) => weeklyOne(account, from, yesterday, prevFrom, prevTo, suggestions));
}

function weeklyOne(
  account: Account,
  from: string,
  to: string,
  prevFrom: string,
  prevTo: string,
  suggestions: Suggestion[],
): WeeklyReport {
  const current = fold(account, from, to);
  const previous = fold(account, prevFrom, prevTo);
  const currentRates = rates(current);
  const previousRates = rates(previous);
  const open = suggestions.filter((item) => item.accountId === account.id);
  const best = topCampaign(account, from, to);
  const quiet = quietCampaign(account, from, to);
  const spendDelta = deltaLabel(current.spend, previous.spend);
  const resultBits = breakdownText(account, from, to);
  const paragraphs = [
    `${account.name} için son 7 günün özeti. Önceki 7 günle yan yana.`,
    `Harcama ${formatMoney(current.spend, account.currency)}. Önceki dönem ${formatMoney(previous.spend, account.currency)}${spendDelta ? ` (${spendDelta})` : ""}. Tıklama ${formatNumber(current.clicks)}, tıklama oranı ${formatPercent(currentRates.ctr)}.`,
    resultBits,
  ];
  if (best) paragraphs.push(`En çok sonuç getiren kampanya: ${best}.`);
  if (quiet) paragraphs.push(`Dikkat: ${quiet}`);
  if (open.length === 0) paragraphs.push("Bu hesapta bekleyen öneri yok.");
  else paragraphs.push(`${open.length} öneri onayını bekliyor. Hiçbiri, sen «Evet, uygula» demeden reklamlara gitmez.`);

  const rows = [
    row("Harcama", formatMoney(current.spend, account.currency), formatMoney(previous.spend, account.currency), spendDelta),
    row("Gösterim", formatNumber(current.impressions), formatNumber(previous.impressions), deltaLabel(current.impressions, previous.impressions)),
    row("Tıklama", formatNumber(current.clicks), formatNumber(previous.clicks), deltaLabel(current.clicks, previous.clicks)),
    row("CTR", formatPercent(currentRates.ctr), formatPercent(previousRates.ctr), deltaLabel(currentRates.ctr ?? 0, previousRates.ctr)),
    row("CPC", moneyOrDash(currentRates.cpc, account.currency), moneyOrDash(previousRates.cpc, account.currency), deltaLabel(currentRates.cpc ?? 0, previousRates.cpc)),
    row("CPM", moneyOrDash(currentRates.cpm, account.currency), moneyOrDash(previousRates.cpm, account.currency), deltaLabel(currentRates.cpm ?? 0, previousRates.cpm)),
    row("ROAS", formatRoas(currentRates.roas), formatRoas(previousRates.roas), currentRates.roas != null && previousRates.roas != null ? deltaLabel(currentRates.roas, previousRates.roas) : null),
  ];
  const copyText = [`${account.client} · ${account.name} · ${platformLabel(account.platform)}`, ...paragraphs].join("\n\n");
  return {
    accountId: account.id,
    platform: account.platform,
    title: `${account.name} · ${platformLabel(account.platform)}`,
    sample: account.sample,
    currency: account.currency,
    paragraphs,
    rows,
    copyText,
  };
}

export function weeklyPlatformWeeks(accounts: Account[], today: string, scope: PlatformScope = "all"): PlatformWeek[] {
  const yesterday = addDays(today, -1);
  const from = addDays(yesterday, -6);
  const prevTo = addDays(from, -1);
  const prevFrom = addDays(prevTo, -6);
  const buckets = new Map<string, PlatformWeek & { liveCount: number; sampleCount: number }>();
  const order: Platform[] = scope === "all" ? ["meta", "google"] : [scope];
  for (const account of accounts) {
    if (!order.includes(account.platform) || !account.tracked || !account.metricsLoaded) continue;
    const key = `${account.platform}:${account.currency}`;
    const current = fold(account, from, yesterday);
    const previous = fold(account, prevFrom, prevTo);
    const row = buckets.get(key) ?? {
      platform: account.platform,
      currency: account.currency,
      accounts: 0,
      sample: null,
      liveCount: 0,
      sampleCount: 0,
      spend: 0,
      previousSpend: 0,
      clicks: 0,
      previousClicks: 0,
    };
    row.accounts += 1;
    if (account.sample) row.sampleCount += 1;
    else row.liveCount += 1;
    row.spend += current.spend;
    row.previousSpend += previous.spend;
    row.clicks += current.clicks;
    row.previousClicks += previous.clicks;
    buckets.set(key, row);
  }
  return [...buckets.values()]
    .map((row) => ({
      platform: row.platform,
      currency: row.currency,
      accounts: row.accounts,
      sample: row.liveCount === 0 ? true : row.sampleCount === 0 ? false : null,
      spend: row.spend,
      previousSpend: row.previousSpend,
      clicks: row.clicks,
      previousClicks: row.previousClicks,
    }))
    .sort((a, b) => order.indexOf(a.platform) - order.indexOf(b.platform) || (a.currency === "TRY" ? -1 : b.currency === "TRY" ? 1 : a.currency.localeCompare(b.currency)));
}

function row(label: string, current: string, previous: string, delta: string | null) {
  return { label, current, previous, delta };
}

function moneyOrDash(value: number | null, currency: string): string {
  if (value == null) return "—";
  return formatMoney(value, currency, value < 100 ? 2 : 0);
}

function fold(account: Account, from: string, to: string) {
  return account.campaigns.reduce(
    (totals, campaign) => {
      const part = sumDaily(campaignDays(campaign), from, to);
      return {
        spend: totals.spend + part.spend,
        impressions: totals.impressions + part.impressions,
        reach: totals.reach + part.reach,
        clicks: totals.clicks + part.clicks,
        results: totals.results + part.results,
        value: totals.value + part.value,
      };
    },
    { spend: 0, impressions: 0, reach: 0, clicks: 0, results: 0, value: 0 },
  );
}

function breakdownText(account: Account, from: string, to: string): string {
  const map = new Map<string, number>();
  for (const campaign of account.campaigns) {
    const totals = sumDaily(campaignDays(campaign), from, to);
    const label = resultLabel(campaign.objective);
    map.set(label, (map.get(label) ?? 0) + totals.results);
  }
  const parts = [...map.entries()].filter(([, value]) => value > 0).map(([label, value]) => `${formatNumber(value)} ${label}`);
  if (parts.length === 0) return "Bu 7 günde ölçülen sonuç yok.";
  return `Sonuçlar: ${parts.join(", ")}.`;
}

function topCampaign(account: Account, from: string, to: string): string | null {
  let best: { name: string; results: number; label: string } | null = null;
  for (const campaign of account.campaigns) {
    const totals = sumDaily(campaignDays(campaign), from, to);
    if (!best || totals.results > best.results) {
      best = { name: campaign.name, results: totals.results, label: resultLabel(campaign.objective) };
    }
  }
  if (!best || best.results <= 0) return null;
  return `${best.name} (${formatNumber(best.results)} ${best.label})`;
}

function quietCampaign(account: Account, from: string, to: string): string | null {
  let worst: { name: string; spend: number } | null = null;
  for (const campaign of account.campaigns) {
    if (campaign.status !== "ACTIVE") continue;
    const totals = sumDaily(campaignDays(campaign), from, to);
    if (totals.results > 0 || totals.spend <= 0) continue;
    if (!worst || totals.spend > worst.spend) worst = { name: campaign.name, spend: totals.spend };
  }
  if (!worst) return null;
  return `${worst.name} kampanyası bu 7 günde ${formatMoney(worst.spend, account.currency)} harcadı ve sonuç getirmedi.`;
}

export function commentSource(account: Account, today: string, suggestions: Suggestion[]): SummarySource {
  const window = suggestionWindow(today);
  const totals = fold(account, window.from, window.to);
  return {
    accountName: account.name,
    currency: account.currency,
    spend: totals.spend,
    clicks: totals.clicks,
    ctr: rates(totals).ctr,
    findings: suggestions.filter((item) => item.accountId === account.id).map((item) => ({ title: item.title })),
  };
}
