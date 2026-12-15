import type { Ad, AdSet, Campaign, Daily } from "./types";

export type Totals = {
  spend: number;
  impressions: number;
  reach: number;
  clicks: number;
  results: number;
  value: number;
};

export function emptyTotals(): Totals {
  return { spend: 0, impressions: 0, reach: 0, clicks: 0, results: 0, value: 0 };
}

export function addTotals(left: Totals, right: Totals): Totals {
  return {
    spend: left.spend + right.spend,
    impressions: left.impressions + right.impressions,
    reach: left.reach + right.reach,
    clicks: left.clicks + right.clicks,
    results: left.results + right.results,
    value: left.value + right.value,
  };
}

export function sumDaily(days: Daily[], from: string, to: string): Totals {
  return days.reduce((totals, day) => {
    if (day.date < from || day.date > to) return totals;
    return addTotals(totals, day);
  }, emptyTotals());
}

export function adDays(ad: Ad): Daily[] {
  return ad.daily;
}

export function entityDays(parts: Daily[][]): Daily[] {
  const map = new Map<string, Daily>();
  for (const list of parts) {
    for (const day of list) {
      const current = map.get(day.date);
      if (!current) {
        map.set(day.date, { ...day });
        continue;
      }
      current.spend += day.spend;
      current.impressions += day.impressions;
      current.reach += day.reach;
      current.clicks += day.clicks;
      current.results += day.results;
      current.value += day.value;
    }
  }
  return [...map.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export function adSetDays(adSet: AdSet): Daily[] {
  return entityDays(adSet.ads.map((ad) => ad.daily));
}

export function campaignDays(campaign: Campaign): Daily[] {
  return entityDays(campaign.adSets.map((adSet) => adSetDays(adSet)));
}

export function rates(totals: Totals): {
  ctr: number | null;
  cpc: number | null;
  cpm: number | null;
  cpr: number | null;
  frequency: number | null;
  roas: number | null;
} {
  return {
    ctr: totals.impressions > 0 ? totals.clicks / totals.impressions : null,
    cpc: totals.clicks > 0 ? totals.spend / totals.clicks : null,
    cpm: totals.impressions > 0 ? (totals.spend / totals.impressions) * 1000 : null,
    cpr: totals.results > 0 ? totals.spend / totals.results : null,
    frequency: totals.reach > 0 ? totals.impressions / totals.reach : null,
    roas: totals.spend > 0 && totals.value > 0 ? totals.value / totals.spend : null,
  };
}
