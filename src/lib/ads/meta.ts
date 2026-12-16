import "server-only";
import { classifyMetaOauthFailure, metaDialogUrl, type MetaConnectReason } from "./meta-oauth";
import type { Account, Ad, AdSet, Campaign, Daily, Objective, Status } from "./types";

const VERSION = "v27.0";
const HOST = `https://graph.facebook.com/${VERSION}`;

type Action = { action_type?: string; value?: string };

type GraphError = { error?: { code?: number; message?: string } };

function metaFailure(status: number, body: string): Error {
  let code = status;
  try {
    const parsed = JSON.parse(body) as GraphError;
    if (typeof parsed.error?.code === "number") code = parsed.error.code;
  } catch {
    code = status;
  }
  if (code === 190) return new Error("Meta oturumu geçersiz. Hesaplar sayfasından yeniden bağla.");
  if (code === 10 || code === 200 || code === 294) {
    return new Error("Meta bu hesap için izin vermiyor. Uygulama incelemesi gerekebilir.");
  }
  return new Error(`Meta veriyi getirmedi (${code}).`);
}

async function graphGet(token: string, path: string, params: Record<string, string>): Promise<Record<string, unknown>> {
  const url = new URL(`${HOST}/${path.replace(/^\//, "")}`);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  url.searchParams.set("access_token", token);
  const response = await fetch(url, { signal: AbortSignal.timeout(25_000) });
  const text = await response.text();
  if (!response.ok) throw metaFailure(response.status, text);
  return JSON.parse(text) as Record<string, unknown>;
}

async function graphPaged(token: string, path: string, params: Record<string, string>, cap = 6): Promise<Record<string, unknown>[]> {
  const rows: Record<string, unknown>[] = [];
  let payload = await graphGet(token, path, params);
  for (let page = 0; page < cap; page += 1) {
    const data = Array.isArray(payload.data) ? payload.data : [];
    for (const row of data) {
      if (row && typeof row === "object") rows.push(row as Record<string, unknown>);
    }
    const paging = payload.paging as { next?: string } | undefined;
    if (!paging?.next) break;
    const response = await fetch(paging.next, { signal: AbortSignal.timeout(25_000) });
    const text = await response.text();
    if (!response.ok) throw metaFailure(response.status, text);
    payload = JSON.parse(text) as Record<string, unknown>;
  }
  return rows;
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function num(value: unknown): number {
  const parsed = typeof value === "number" ? value : Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function minorUnits(currency: string): number {
  if (currency === "JPY" || currency === "KRW" || currency === "VND") return 1;
  return 100;
}

function mapStatus(value: unknown): Status | null {
  if (value === "ACTIVE") return "ACTIVE";
  if (value === "PAUSED") return "PAUSED";
  return null;
}

function mapObjective(value: string): Objective {
  const raw = value.toUpperCase();
  if (raw.includes("TRAFFIC") || raw === "LINK_CLICKS") return "traffic";
  if (raw.includes("VIDEO")) return "video";
  if (raw.includes("AWARENESS") || raw === "REACH" || raw === "BRAND_AWARENESS") return "awareness";
  if (raw.includes("MESSAGE")) return "messages";
  if (raw.includes("ENGAGEMENT")) return "messages";
  return "conversions";
}

function pickResults(actions: Action[], objective: Objective): { results: number; value: number; pixel: boolean } {
  const prefer =
    objective === "messages"
      ? [
          "onsite_conversion.messaging_conversation_started_7d",
          "onsite_conversion.total_messaging_connection",
          "onsite_conversion.messaging_first_reply",
        ]
      : objective === "video"
        ? ["video_view", "video_view_15s"]
        : [
            "purchase",
            "omni_purchase",
            "offsite_conversion.fb_pixel_purchase",
            "lead",
            "offsite_conversion.fb_pixel_lead",
            "complete_registration",
            "onsite_conversion.lead_grouped",
          ];
  let results = 0;
  for (const type of prefer) {
    const found = actions.find((action) => action.action_type === type);
    if (found) {
      results = num(found.value);
      break;
    }
  }
  const pixel = actions.some((action) => /pixel|offsite_conversion|purchase|lead/i.test(action.action_type ?? ""));
  return { results, value: 0, pixel };
}

function pickValue(values: Action[]): number {
  const prefer = ["purchase", "omni_purchase", "offsite_conversion.fb_pixel_purchase"];
  for (const type of prefer) {
    const found = values.find((action) => action.action_type === type);
    if (found) return num(found.value);
  }
  return 0;
}

type Insight = {
  campaign_id?: string;
  adset_id?: string;
  ad_id?: string;
  date_start?: string;
  spend?: string;
  impressions?: string;
  reach?: string;
  clicks?: string;
  frequency?: string;
  actions?: Action[];
  action_values?: Action[];
};

export class MetaConnectError extends Error {
  readonly reason: MetaConnectReason;
  constructor(reason: MetaConnectReason) {
    super("meta-connect");
    this.name = "MetaConnectError";
    this.reason = reason;
  }
}

type TokenPayload = { access_token?: string; expires_in?: number };

function expiresAtFrom(seconds: number | undefined): string | null {
  if (typeof seconds !== "number" || !Number.isFinite(seconds) || seconds <= 0) return null;
  return new Date(Date.now() + seconds * 1000).toISOString();
}

async function readOauthToken(response: Response): Promise<TokenPayload> {
  const body = await response.text();
  if (!response.ok) throw new MetaConnectError(classifyMetaOauthFailure(body));
  try {
    return JSON.parse(body) as TokenPayload;
  } catch {
    throw new MetaConnectError("genel");
  }
}

export async function exchangeMetaCode(code: string, redirectUri: string): Promise<{
  accessToken: string;
  expiresAt: string | null;
  userId: string | null;
  userName: string | null;
}> {
  const appId = process.env.META_APP_ID?.trim() ?? "";
  const secret = process.env.META_APP_SECRET?.trim() ?? "";
  const shortUrl = new URL(`${HOST}/oauth/access_token`);
  shortUrl.searchParams.set("client_id", appId);
  shortUrl.searchParams.set("client_secret", secret);
  shortUrl.searchParams.set("redirect_uri", redirectUri);
  shortUrl.searchParams.set("code", code);
  const shortResponse = await fetch(shortUrl, { signal: AbortSignal.timeout(20_000) });
  const short = await readOauthToken(shortResponse);
  if (!short.access_token) throw new MetaConnectError("kod");

  // Facebook Login for Business often returns a token that Meta will not extend.
  // A failed extension must not discard the token the code exchange already gave us.
  let accessToken = short.access_token;
  let expiresIn = short.expires_in;
  const longUrl = new URL(`${HOST}/oauth/access_token`);
  longUrl.searchParams.set("grant_type", "fb_exchange_token");
  longUrl.searchParams.set("client_id", appId);
  longUrl.searchParams.set("client_secret", secret);
  longUrl.searchParams.set("fb_exchange_token", short.access_token);
  try {
    const longResponse = await fetch(longUrl, { signal: AbortSignal.timeout(20_000) });
    const long = await readOauthToken(longResponse);
    if (long.access_token) {
      accessToken = long.access_token;
      if (typeof long.expires_in === "number") expiresIn = long.expires_in;
    }
  } catch {
    // The code exchange already produced a usable token.
  }

  let userId: string | null = null;
  let userName: string | null = null;
  try {
    const me = await graphGet(accessToken, "me", { fields: "id,name" });
    userId = text(me.id) || null;
    userName = text(me.name) || null;
  } catch {
    try {
      const me = await graphGet(accessToken, "me", { fields: "id" });
      userId = text(me.id) || null;
    } catch {
      userId = null;
    }
  }
  return {
    accessToken,
    expiresAt: expiresAtFrom(expiresIn),
    userId,
    userName,
  };
}

export function metaAuthUrl(redirectUri: string, state: string): string {
  return metaDialogUrl({
    version: VERSION,
    appId: process.env.META_APP_ID?.trim() ?? "",
    redirectUri,
    state,
  });
}

export async function loadMetaAccounts(input: {
  accessToken: string;
  from: string;
  to: string;
  frequencyFrom: string;
  frequencyTo: string;
  hydrateIds: Set<string>;
}): Promise<{ accounts: Account[]; warnings: string[] }> {
  const warnings: string[] = [];
  const listed = await graphPaged(
    input.accessToken,
    "me/adaccounts",
    { fields: "id,name,currency,account_status,business{id,name}", limit: "50" },
    4,
  );
  const accounts: Account[] = [];
  for (const row of listed.slice(0, 40)) {
    const externalId = text(row.id);
    if (!externalId) continue;
    const id = `meta-${externalId}`;
    const business = row.business as { name?: string } | undefined;
    const currency = text(row.currency) || "TRY";
    const account: Account = {
      id,
      platform: "meta",
      name: text(row.name) || externalId,
      client: text(business?.name) || "Kişisel hesaplar",
      currency,
      sample: false,
      tracked: true,
      metricsLoaded: false,
      loginCustomerId: null,
      externalId,
      campaigns: [],
    };
    if (input.hydrateIds.has(id)) {
      try {
        account.campaigns = await hydrateAccount(input, account);
        account.metricsLoaded = true;
      } catch (error) {
        warnings.push(
          `${account.name} okunamadı. ${error instanceof Error ? error.message : "Meta yanıt vermedi."}`,
        );
      }
    }
    accounts.push(account);
  }
  if (listed.length > 40) warnings.push("Meta'da çok hesap var. İlk 40 hesap listelendi.");
  return { accounts, warnings };
}

async function hydrateAccount(
  input: { accessToken: string; from: string; to: string; frequencyFrom: string; frequencyTo: string },
  account: Account,
): Promise<Campaign[]> {
  const offset = minorUnits(account.currency);
  const structure = await graphPaged(
    input.accessToken,
    `${account.externalId}/campaigns`,
    {
      fields:
        "id,name,status,objective,daily_budget,adsets.limit(30){id,name,status,daily_budget,ads.limit(30){id,name,status}}",
      limit: "40",
    },
    3,
  );
  const insights = (await graphPaged(
    input.accessToken,
    `${account.externalId}/insights`,
    {
      level: "ad",
      time_increment: "1",
      time_range: JSON.stringify({ since: input.from, until: input.to }),
      fields: "campaign_id,adset_id,ad_id,spend,impressions,reach,clicks,actions,action_values",
      limit: "400",
    },
    8,
  )) as Insight[];
  const frequencyRows = (await graphPaged(
    input.accessToken,
    `${account.externalId}/insights`,
    {
      level: "ad",
      time_range: JSON.stringify({ since: input.frequencyFrom, until: input.frequencyTo }),
      fields: "ad_id,frequency",
      limit: "400",
    },
    4,
  )) as Insight[];
  const frequency = new Map<string, number>();
  for (const row of frequencyRows) {
    if (row.ad_id) frequency.set(row.ad_id, num(row.frequency));
  }
  const dailyByAd = new Map<string, Daily[]>();
  const pixelByCampaign = new Map<string, boolean>();
  for (const row of insights) {
    if (!row.ad_id || !row.date_start) continue;
    const campaign = findCampaign(structure, row.campaign_id);
    const objective = mapObjective(text(campaign?.objective));
    const picked = pickResults(row.actions ?? [], objective);
    const day: Daily = {
      date: row.date_start,
      spend: num(row.spend),
      impressions: num(row.impressions),
      reach: num(row.reach),
      clicks: num(row.clicks),
      results: picked.results,
      value: pickValue(row.action_values ?? []),
    };
    const list = dailyByAd.get(row.ad_id) ?? [];
    list.push(day);
    dailyByAd.set(row.ad_id, list);
    if (picked.pixel && row.campaign_id) pixelByCampaign.set(row.campaign_id, true);
  }

  const campaigns: Campaign[] = [];
  for (const row of structure) {
    const status = mapStatus(row.status);
    if (!status) continue;
    const objective = mapObjective(text(row.objective));
    const campaignId = text(row.id);
    const adSetsRaw = ((row.adsets as { data?: Record<string, unknown>[] } | undefined)?.data ?? []) as Record<
      string,
      unknown
    >[];
    const adSets: AdSet[] = [];
    for (const setRow of adSetsRaw) {
      const setStatus = mapStatus(setRow.status);
      if (!setStatus) continue;
      const adsRaw = ((setRow.ads as { data?: Record<string, unknown>[] } | undefined)?.data ?? []) as Record<
        string,
        unknown
      >[];
      const ads: Ad[] = [];
      for (const adRow of adsRaw) {
        const adStatus = mapStatus(adRow.status);
        if (!adStatus) continue;
        const adId = text(adRow.id);
        ads.push({
          id: `meta-ad-${adId}`,
          name: text(adRow.name) || "Reklam",
          status: adStatus,
          periodFrequency: frequency.get(adId) ?? null,
          remote: { campaignId, adGroupId: text(setRow.id), adId },
          daily: (dailyByAd.get(adId) ?? []).sort((a, b) => a.date.localeCompare(b.date)),
        });
      }
      const setBudget = num(setRow.daily_budget);
      adSets.push({
        id: `meta-set-${text(setRow.id)}`,
        name: text(setRow.name) || "Reklam seti",
        status: setStatus,
        dailyBudget: setBudget > 0 ? setBudget / offset : null,
        remote: { campaignId, adGroupId: text(setRow.id) },
        ads,
      });
    }
    const budget = num(row.daily_budget);
    campaigns.push({
      id: `meta-camp-${campaignId}`,
      name: text(row.name) || "Kampanya",
      objective,
      status,
      dailyBudget: budget > 0 ? budget / offset : null,
      budgetShared: false,
      trackedResults: objective !== "traffic" || pixelByCampaign.get(campaignId) === true,
      remote: { campaignId },
      adSets,
    });
  }
  return campaigns;
}

function findCampaign(rows: Record<string, unknown>[], id: string | undefined): Record<string, unknown> | undefined {
  if (!id) return undefined;
  return rows.find((row) => text(row.id) === id);
}

export async function mutateMeta(input: {
  accessToken: string;
  remoteId: string;
  status?: Status;
  dailyBudgetMinor?: number;
}): Promise<void> {
  const body = new URLSearchParams();
  body.set("access_token", input.accessToken);
  if (input.status) body.set("status", input.status);
  if (input.dailyBudgetMinor != null) body.set("daily_budget", String(Math.round(input.dailyBudgetMinor)));
  const response = await fetch(`${HOST}/${input.remoteId}`, {
    method: "POST",
    body,
    signal: AbortSignal.timeout(25_000),
  });
  const textBody = await response.text();
  if (!response.ok) throw metaFailure(response.status, textBody);
}

export function metaMinorUnits(currency: string): number {
  return minorUnits(currency);
}
