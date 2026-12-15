import { suggestionWindow } from "../dates";
import { formatMoney, formatNumber, formatPercent } from "../format";
import { entityLabel, moneyFloor, platformLabel, resultLabel, statusLabel } from "./labels";
import { campaignDays, rates, sumDaily } from "./metrics";
import { roundBudget } from "./guards";
import type { Account, Ad, Campaign, EntityType, Status } from "./types";

export type Suggestion = {
  id: string;
  accountId: string;
  accountName: string;
  client: string;
  platform: Account["platform"];
  currency: string;
  sample: boolean;
  entityType: EntityType;
  entityId: string;
  entityName: string;
  entityLabel: string;
  context: string;
  rule: "untracked" | "zero_results" | "low_ctr" | "high_cpr" | "scale" | "volume_cpm" | "fatigue";
  tone: "bad" | "warn" | "good";
  title: string;
  why: string;
  effect: string;
  action: "pause" | "set_budget";
  beforeLabel: string;
  afterLabel: string;
  expectedStatus: Status;
  expectedBudget: number | null;
  nextStatus: Status | null;
  nextBudget: number | null;
};

const HIGH_CPR = 1.8;
const PAUSE_CPR = 2.5;
const SCALE_CPR = 0.7;
const SCALE_ROAS = 3.5;

function quote(name: string): string {
  return `«${name}»`;
}

function pauseSuggestion(
  account: Account,
  campaign: Campaign,
  entity: { type: EntityType; id: string; name: string; context: string },
  rule: Suggestion["rule"],
  tone: Suggestion["tone"],
  title: string,
  why: string,
  effect: string,
): Suggestion {
  return {
    id: `${rule}:${account.id}:${entity.id}`,
    accountId: account.id,
    accountName: account.name,
    client: account.client,
    platform: account.platform,
    currency: account.currency,
    sample: account.sample,
    entityType: entity.type,
    entityId: entity.id,
    entityName: entity.name,
    entityLabel: entityLabel(account.platform, entity.type),
    context: entity.context,
    rule,
    tone,
    title,
    why,
    effect,
    action: "pause",
    beforeLabel: statusLabel("ACTIVE"),
    afterLabel: statusLabel("PAUSED"),
    expectedStatus: "ACTIVE",
    expectedBudget: null,
    nextStatus: "PAUSED",
    nextBudget: null,
  };
}

function budgetSuggestion(
  account: Account,
  campaign: Campaign,
  rule: Suggestion["rule"],
  tone: Suggestion["tone"],
  title: string,
  why: string,
  effect: string,
  factor: number,
): Suggestion | null {
  if (campaign.dailyBudget == null || campaign.dailyBudget <= 0) return null;
  const next = Math.max(1, roundBudget(campaign.dailyBudget * factor));
  if (next === roundBudget(campaign.dailyBudget)) return null;
  const before = formatMoney(campaign.dailyBudget, account.currency);
  const after = formatMoney(next, account.currency);
  return {
    id: `${rule}:${account.id}:${campaign.id}:${roundBudget(campaign.dailyBudget)}`,
    accountId: account.id,
    accountName: account.name,
    client: account.client,
    platform: account.platform,
    currency: account.currency,
    sample: account.sample,
    entityType: "campaign",
    entityId: campaign.id,
    entityName: campaign.name,
    entityLabel: "Kampanya",
    context: account.name,
    rule,
    tone,
    title,
    why,
    effect,
    action: "set_budget",
    beforeLabel: before,
    afterLabel: after,
    expectedStatus: "ACTIVE",
    expectedBudget: campaign.dailyBudget,
    nextStatus: null,
    nextBudget: next,
  };
}

function ctrLimit(account: Account, campaign: Campaign): number | null {
  if (campaign.objective === "video") return null;
  if (campaign.objective === "awareness") return account.platform === "google" ? 0.0015 : null;
  if (account.platform === "google" && campaign.objective === "conversions") return 0.012;
  return 0.005;
}

export function buildSuggestions(accounts: Account[], today: string): Suggestion[] {
  const window = suggestionWindow(today);
  const suggestions: Suggestion[] = [];

  for (const account of accounts) {
    if (!account.tracked || !account.metricsLoaded) continue;
    const active = account.campaigns.filter((campaign) => campaign.status === "ACTIVE");
    const groups = new Map<string, { spend: number; results: number }>();
    for (const campaign of active) {
      const totals = sumDaily(campaignDays(campaign), window.from, window.to);
      if (totals.results <= 0) continue;
      const label = resultLabel(campaign.objective);
      const group = groups.get(label) ?? { spend: 0, results: 0 };
      group.spend += totals.spend;
      group.results += totals.results;
      groups.set(label, group);
    }

    for (const campaign of active) {
      const totals = sumDaily(campaignDays(campaign), window.from, window.to);
      const last7 = sumDaily(campaignDays(campaign), window.last7From, window.to);
      const prev7 = sumDaily(campaignDays(campaign), window.prev7From, window.prev7To);
      const rate = rates(totals);
      const label = resultLabel(campaign.objective);
      const spendText = formatMoney(totals.spend, account.currency);
      const blocked = new Set<string>();

      const untracked =
        !campaign.trackedResults &&
        (campaign.objective === "traffic" || campaign.objective === "conversions") &&
        totals.results === 0 &&
        totals.clicks >= 30 &&
        totals.spend >= moneyFloor(account.currency, 2500);

      if (untracked) {
        blocked.add("zero");
        blocked.add("ctr");
        suggestions.push(
          pauseSuggestion(
            account,
            campaign,
            { type: "campaign", id: campaign.id, name: campaign.name, context: account.name },
            "untracked",
            "bad",
            "Bu trafik ölçülmüyor",
            `Son 30 günde ${quote(campaign.name)} kampanyası ${spendText} harcadı ve ${formatNumber(totals.clicks)} tıklama aldı. Dönüşüm takibi yok, sonuç 0. Paranın ne getirdiğini göremiyorsun. Tıklama oranı ${formatPercent(rate.ctr)}.`,
            "Duraklatırsan ölçülmeyen tıklamalara para gitmez. Ölçümü kurunca yeniden açabilirsin.",
          ),
        );
      }

      if (
        !blocked.has("zero") &&
        campaign.objective !== "awareness" &&
        totals.results === 0 &&
        totals.spend >= moneyFloor(account.currency, 4000)
      ) {
        blocked.add("ctr");
        suggestions.push(
          pauseSuggestion(
            account,
            campaign,
            { type: "campaign", id: campaign.id, name: campaign.name, context: account.name },
            "zero_results",
            "bad",
            "Harcama var, sonuç yok",
            `Son 30 günde ${quote(campaign.name)} kampanyası ${spendText} harcadı, ${formatNumber(totals.clicks)} tıklama aldı ve 0 ${label} getirdi.`,
            "Duraklatırsan bu harcama durur. Kreatifi veya kelimeleri değiştirmeden açmak aynı sonucu tekrarlar.",
          ),
        );
      }

      const limit = ctrLimit(account, campaign);
      const impressionFloor = moneyFloor(account.currency, 80_000);
      if (!blocked.has("ctr") && limit != null && totals.impressions >= impressionFloor && rate.ctr != null && rate.ctr < limit) {
        suggestions.push(
          pauseSuggestion(
            account,
            campaign,
            { type: "campaign", id: campaign.id, name: campaign.name, context: account.name },
            "low_ctr",
            "warn",
            "Tıklama oranı çok düşük",
            `Son 30 günde ${quote(campaign.name)} kampanyasının tıklama oranı ${formatPercent(rate.ctr)}. ${formatNumber(totals.impressions)} gösterime karşılık ${formatNumber(totals.clicks)} tıklama var. Bu tür kampanyalarda ${formatPercent(limit)} altı zayıf sayılır.`,
            "Duraklatmak, ilgi görmeyen görsele veya kelimeye para gitmesini keser.",
          ),
        );
      }

      const group = groups.get(label);
      if (group && group.results > 0 && totals.results >= 15 && totals.spend >= moneyFloor(account.currency, 3000)) {
        const average = group.spend / group.results;
        const own = totals.spend / totals.results;
        const ratio = average > 0 ? own / average : 1;
        if (ratio >= HIGH_CPR) {
          const why = `Son 30 günde ${quote(campaign.name)} kampanyasında bir ${label} ${formatMoney(own, account.currency, 0)} tuttu. Aynı hesaptaki ${label} ortalaması ${formatMoney(average, account.currency, 0)}. Bu, ortalamanın ${formatNumber(ratio, 1)} katı. Harcama ${spendText}.`;
          if (ratio >= PAUSE_CPR || campaign.dailyBudget == null) {
            suggestions.push(
              pauseSuggestion(
                account,
                campaign,
                { type: "campaign", id: campaign.id, name: campaign.name, context: account.name },
                "high_cpr",
                "bad",
                "Sonuç maliyeti ortalamanın çok üstünde",
                why,
                "Duraklatırsan pahalı sonuçlara giden para kesilir. İyi çalışan kampanyaya kaydırabilirsin.",
              ),
            );
          } else {
            const item = budgetSuggestion(
              account,
              campaign,
              "high_cpr",
              "warn",
              "Sonuç maliyeti ortalamanın üstünde",
              why,
              `Günlük bütçe ${formatMoney(campaign.dailyBudget, account.currency)} iken ${formatMoney(roundBudget(campaign.dailyBudget * 0.8), account.currency)} olur. Verimsiz harcama azalır.`,
              0.8,
            );
            if (item) suggestions.push(item);
          }
        } else if (
          ratio <= SCALE_CPR &&
          campaign.dailyBudget != null &&
          totals.spend / 30 >= campaign.dailyBudget * 0.65
        ) {
          const item = budgetSuggestion(
            account,
            campaign,
            "scale",
            "good",
            "Bu kampanya iyi çalışıyor",
            `Son 30 günde ${quote(campaign.name)} kampanyası ${formatNumber(totals.results)} ${label} aldı. Bir ${label} ${formatMoney(own, account.currency, 0)}. Hesap ortalaması ${formatMoney(average, account.currency, 0)}. Günlük bütçe ${formatMoney(campaign.dailyBudget, account.currency)} ve neredeyse doluyor.`,
            `Bütçeyi ${formatMoney(campaign.dailyBudget, account.currency)} değerinden ${formatMoney(roundBudget(campaign.dailyBudget * 1.2), account.currency)} değerine çıkarmak, benzer maliyetle daha fazla ${label} getirebilir.`,
            1.2,
          );
          if (item) suggestions.push(item);
        }
      }

      const roas = rates(totals).roas;
      const alreadyScaled = suggestions.some((item) => item.rule === "scale" && item.entityId === campaign.id);
      const alreadyExpensive = suggestions.some((item) => item.rule === "high_cpr" && item.entityId === campaign.id);
      if (
        !alreadyScaled &&
        !alreadyExpensive &&
        roas != null &&
        roas >= SCALE_ROAS &&
        totals.results >= 20 &&
        campaign.dailyBudget != null &&
        totals.spend / 30 >= campaign.dailyBudget * 0.65
      ) {
        const item = budgetSuggestion(
          account,
          campaign,
          "scale",
          "good",
          "Getirisi yüksek, bütçe artabilir",
          `Son 30 günde ${quote(campaign.name)} kampanyasının ROAS değeri ${formatNumber(roas, 2)}x. Harcama ${spendText}, ölçülen değer ${formatMoney(totals.value, account.currency)}. Günlük bütçe ${formatMoney(campaign.dailyBudget, account.currency)} ve büyük ölçüde doluyor.`,
          `Bütçeyi ${formatMoney(campaign.dailyBudget, account.currency)} değerinden ${formatMoney(roundBudget(campaign.dailyBudget * 1.2), account.currency)} değerine çıkarmak benzer getiriyle daha fazla dönüşüm getirebilir.`,
          1.2,
        );
        if (item) suggestions.push(item);
      }

      const lastRate = rates(last7);
      const prevRate = rates(prev7);
      if (
        prev7.impressions >= 5000 &&
        last7.impressions < prev7.impressions * 0.75 &&
        lastRate.cpm != null &&
        prevRate.cpm != null &&
        lastRate.cpm > prevRate.cpm * 1.25
      ) {
        const drop = 1 - last7.impressions / prev7.impressions;
        const item = budgetSuggestion(
          account,
          campaign,
          "volume_cpm",
          "warn",
          "Gösterim düşüyor, maliyet yükseliyor",
          `Son 7 günde ${quote(campaign.name)} kampanyasının gösterimi önceki 7 güne göre ${formatPercent(drop)} azaldı (${formatNumber(prev7.impressions)} → ${formatNumber(last7.impressions)}). Bin gösterim maliyeti ${formatMoney(prevRate.cpm, account.currency, 0)} iken ${formatMoney(lastRate.cpm, account.currency, 0)} oldu.`,
          campaign.dailyBudget
            ? `Günlük bütçeyi ${formatMoney(campaign.dailyBudget, account.currency)} değerinden ${formatMoney(roundBudget(campaign.dailyBudget * 0.8), account.currency)} değerine indirmek, pahalılaşan gösterime daha az para ayırır.`
            : "Bütçeyi kısmak pahalılaşan gösterime daha az para ayırır.",
          0.8,
        );
        if (item) suggestions.push(item);
      }

      for (const adSet of campaign.adSets) {
        if (adSet.status !== "ACTIVE") continue;
        for (const ad of adSet.ads) {
          const fatigue = fatigueSuggestion(account, campaign, adSet.name, ad, window.from, window.to);
          if (fatigue) suggestions.push(fatigue);
        }
      }
    }
  }

  const order = { bad: 0, warn: 1, good: 2 };
  return suggestions.sort((a, b) => order[a.tone] - order[b.tone] || a.client.localeCompare(b.client, "tr"));
}

function fatigueSuggestion(
  account: Account,
  campaign: Campaign,
  adSetName: string,
  ad: Ad,
  from: string,
  to: string,
): Suggestion | null {
  if (account.platform !== "meta" || ad.status !== "ACTIVE") return null;
  const totals = sumDaily(ad.daily, from, to);
  const frequency = ad.periodFrequency ?? (totals.reach > 0 ? totals.impressions / totals.reach : null);
  if (frequency == null || frequency <= 3 || totals.impressions < 20_000) return null;
  return pauseSuggestion(
    account,
    campaign,
    {
      type: "ad",
      id: ad.id,
      name: ad.name,
      context: `${campaign.name} · ${adSetName}`,
    },
    "fatigue",
    "warn",
    "Bu reklam yorulmuş",
    `Son 30 günde ${quote(ad.name)} reklamı aynı kişiye ortalama ${formatNumber(frequency, 1)} kez gösterildi. Sıklık 3'ü geçince insanlar reklama alışır. Gösterim ${formatNumber(totals.impressions)}.`,
    "Bu reklamı duraklatınca aynı kişilere tekrar tekrar çıkmaz. Yeni bir görselle açmak genelde maliyeti düşürür.",
  );
}

export function suggestionMatches(suggestion: Suggestion, action: string): boolean {
  return suggestion.action === action;
}

export function platformNote(sample: boolean, platform: Account["platform"]): string {
  if (sample) return "Bu örnek veridir. Reklam platformuna gönderilmez, panelde simüle edilir.";
  return `Onaylarsan bu değişiklik ${platformLabel(platform)} hesabına gider.`;
}
