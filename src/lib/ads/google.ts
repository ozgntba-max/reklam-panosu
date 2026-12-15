import "server-only";
import type { Account, Ad, AdSet, Campaign, Daily, Objective, Status } from "./types";

const VERSION = "v26";
const HOST = `https://googleads.googleapis.com/${VERSION}`;

type GoogleRow = {
  campaign?: {
    id?: string;
    name?: string;
    status?: string;
    advertisingChannelType?: string;
    resourceName?: string;
  };
  campaignBudget?: {
    resourceName?: string;
    amountMicros?: string;
    explicitlyShared?: boolean;
  };
  adGroup?: { id?: string; name?: string; status?: string };
  adGroupAd?: { status?: string; ad?: { id?: string; name?: string } };
  segments?: { date?: string };
  metrics?: {
    costMicros?: string;
    impressions?: string;
    clicks?: string;
    conversions?: number;
    conversionsValue?: number;
  };
  customer?: { id?: string; descriptiveName?: string; currencyCode?: string; manager?: boolean };
  customerClient?: {
    clientCustomer?: string;
    descriptiveName?: string;
    currencyCode?: string;
    manager?: boolean;
    status?: string;
    level?: string;
  };
};

function googleFailure(status: number, body: string): Error {
  if (status === 401 || status === 403) {
    if (/DEVELOPER_TOKEN_NOT_APPROVED|developer token/i.test(body)) {
      return new Error("Google geliştirici jetonu henüz onaylı değil veya hatalı.");
    }
    return new Error("Google Ads bu isteği kabul etmedi. Jeton onayını ve bağlantıyı kontrol et.");
  }
  return new Error(`Google Ads yanıt vermedi (${status}).`);
}

function digits(value: string): string {
  return value.replace(/\D/g, "");
}

async function googleFetch(
  path: string,
  token: string,
  developerToken: string,
  loginCustomerId: string | null,
  init?: { method?: string; body?: unknown },
): Promise<unknown> {
  const headers: Record<string, string> = {
    authorization: `Bearer ${token}`,
    "developer-token": developerToken,
    "content-type": "application/json",
  };
  if (loginCustomerId) headers["login-customer-id"] = loginCustomerId;
  const response = await fetch(`${HOST}/${path.replace(/^\//, "")}`, {
    method: init?.method ?? "GET",
    headers,
    body: init?.body === undefined ? undefined : JSON.stringify(init.body),
    signal: AbortSignal.timeout(25_000),
  });
  const text = await response.text();
  if (!response.ok) throw googleFailure(response.status, text);
  if (!text) return {};
  return JSON.parse(text) as unknown;
}

async function search(
  customerId: string,
  token: string,
  developerToken: string,
  loginCustomerId: string | null,
  query: string,
): Promise<GoogleRow[]> {
  const rows: GoogleRow[] = [];
  let pageToken = "";
  for (let page = 0; page < 4; page += 1) {
    const payload = (await googleFetch(
      `customers/${customerId}/googleAds:search`,
      token,
      developerToken,
      loginCustomerId,
      { method: "POST", body: pageToken ? { query, pageToken } : { query } },
    )) as { results?: GoogleRow[]; nextPageToken?: string };
    rows.push(...(payload.results ?? []));
    if (!payload.nextPageToken) break;
    pageToken = payload.nextPageToken;
  }
  return rows;
}

function iso(value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error("Tarih geçersiz.");
  return value;
}

function mapStatus(value: string | undefined): Status | null {
  if (value === "ENABLED") return "ACTIVE";
  if (value === "PAUSED") return "PAUSED";
  return null;
}

function mapObjective(channel: string | undefined): Objective {
  if (channel === "DISPLAY") return "awareness";
  if (channel === "VIDEO") return "video";
  return "conversions";
}

function micros(value: string | undefined): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed / 1_000_000 : 0;
}

export function googleAuthUrl(redirectUri: string, state: string): string {
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", process.env.GOOGLE_OAUTH_CLIENT_ID?.trim() ?? "");
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "https://www.googleapis.com/auth/adwords");
  url.searchParams.set("access_type", "offline");
  url.searchParams.set("prompt", "consent");
  url.searchParams.set("state", state);
  return url.toString();
}

export async function exchangeGoogleCode(code: string, redirectUri: string): Promise<{
  accessToken: string;
  refreshToken: string | null;
  expiresAt: string | null;
}> {
  const body = new URLSearchParams();
  body.set("code", code);
  body.set("client_id", process.env.GOOGLE_OAUTH_CLIENT_ID?.trim() ?? "");
  body.set("client_secret", process.env.GOOGLE_OAUTH_CLIENT_SECRET?.trim() ?? "");
  body.set("redirect_uri", redirectUri);
  body.set("grant_type", "authorization_code");
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
    signal: AbortSignal.timeout(20_000),
  });
  const text = await response.text();
  if (!response.ok) throw new Error("Google oturumu tamamlanamadı. İstemci bilgilerini kontrol et.");
  const parsed = JSON.parse(text) as { access_token?: string; refresh_token?: string; expires_in?: number };
  if (!parsed.access_token) throw new Error("Google oturum kodu kabul edilmedi.");
  return {
    accessToken: parsed.access_token,
    refreshToken: parsed.refresh_token ?? null,
    expiresAt: typeof parsed.expires_in === "number" ? new Date(Date.now() + parsed.expires_in * 1000).toISOString() : null,
  };
}

export async function refreshGoogleAccessToken(refreshToken: string): Promise<{ accessToken: string; expiresAt: string | null }> {
  const body = new URLSearchParams();
  body.set("client_id", process.env.GOOGLE_OAUTH_CLIENT_ID?.trim() ?? "");
  body.set("client_secret", process.env.GOOGLE_OAUTH_CLIENT_SECRET?.trim() ?? "");
  body.set("refresh_token", refreshToken);
  body.set("grant_type", "refresh_token");
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
    signal: AbortSignal.timeout(20_000),
  });
  const text = await response.text();
  if (!response.ok) {
    if (response.status === 400) throw new Error("GOOGLE_RECONNECT");
    throw new Error("Google oturumu yenilenemedi.");
  }
  const parsed = JSON.parse(text) as { access_token?: string; expires_in?: number };
  if (!parsed.access_token) throw new Error("GOOGLE_RECONNECT");
  return {
    accessToken: parsed.access_token,
    expiresAt: typeof parsed.expires_in === "number" ? new Date(Date.now() + parsed.expires_in * 1000).toISOString() : null,
  };
}

type Listed = {
  id: string;
  externalId: string;
  name: string;
  currency: string;
  client: string;
  loginCustomerId: string | null;
};

export async function loadGoogleAccounts(input: {
  accessToken: string;
  developerToken: string;
  preferredManagerId: string;
  from: string;
  to: string;
  hydrateIds: Set<string>;
}): Promise<{ accounts: Account[]; warnings: string[] }> {
  const warnings: string[] = [];
  const listed = await listCustomers(input.accessToken, input.developerToken, input.preferredManagerId, warnings);
  const accounts: Account[] = [];
  for (const item of listed) {
    const account: Account = {
      id: item.id,
      platform: "google",
      name: item.name,
      client: item.client,
      currency: item.currency || "TRY",
      sample: false,
      tracked: true,
      metricsLoaded: false,
      loginCustomerId: item.loginCustomerId,
      externalId: item.externalId,
      campaigns: [],
    };
    if (input.hydrateIds.has(item.id)) {
      try {
        const hydrated = await hydrateCustomer(input, account);
        account.campaigns = hydrated.campaigns;
        account.metricsLoaded = true;
      } catch (error) {
        warnings.push(
          `${account.name} okunamadı. ${error instanceof Error ? error.message : "Google Ads yanıt vermedi."}`,
        );
      }
    }
    accounts.push(account);
  }
  return { accounts, warnings };
}

async function listCustomers(
  token: string,
  developerToken: string,
  preferred: string,
  warnings: string[],
): Promise<Listed[]> {
  const payload = (await googleFetch("customers:listAccessibleCustomers", token, developerToken, null)) as {
    resourceNames?: string[];
  };
  const ids = (payload.resourceNames ?? [])
    .map((name) => digits(name))
    .filter((id) => /^\d+$/.test(id))
    .slice(0, 15);
  if ((payload.resourceNames ?? []).length > 15) {
    warnings.push("Google'da çok yönetici veya hesap var. İlk 15 erişilen hesap tarandı.");
  }
  const directs: Listed[] = [];
  const managers: string[] = [];
  for (const id of ids) {
    try {
      const rows = await search(
        id,
        token,
        developerToken,
        id,
        "SELECT customer.id, customer.descriptive_name, customer.currency_code, customer.manager FROM customer",
      );
      const customer = rows[0]?.customer;
      if (!customer) continue;
      if (customer.manager) managers.push(id);
      else {
        directs.push({
          id: `google-${id}`,
          externalId: id,
          name: customer.descriptiveName || id,
          currency: customer.currencyCode || "TRY",
          client: "Google Ads",
          loginCustomerId: null,
        });
      }
    } catch (error) {
      warnings.push(error instanceof Error ? error.message : "Bir Google hesabı okunamadı.");
    }
  }
  const fromManagers: Listed[] = [];
  const ordered = [...managers].sort((a, b) => (a === preferred ? -1 : b === preferred ? 1 : 0));
  for (const managerId of ordered) {
    try {
      const rows = await search(
        managerId,
        token,
        developerToken,
        managerId,
        `SELECT customer_client.client_customer, customer_client.descriptive_name, customer_client.currency_code,
                customer_client.manager, customer_client.level, customer_client.status
         FROM customer_client
         WHERE customer_client.level <= 1 AND customer_client.status = 'ENABLED'`,
      );
      let managerName = "Yönetici hesap";
      const self = await search(
        managerId,
        token,
        developerToken,
        managerId,
        "SELECT customer.descriptive_name FROM customer",
      );
      if (self[0]?.customer?.descriptiveName) managerName = self[0].customer.descriptiveName;
      for (const row of rows) {
        const client = row.customerClient;
        if (!client || client.manager) continue;
        const externalId = digits(client.clientCustomer ?? "");
        if (!externalId || externalId === managerId) continue;
        fromManagers.push({
          id: `google-${externalId}`,
          externalId,
          name: client.descriptiveName || externalId,
          currency: client.currencyCode || "TRY",
          client: managerName,
          loginCustomerId: managerId,
        });
      }
    } catch (error) {
      warnings.push(error instanceof Error ? error.message : "Yönetici hesabın altı okunamadı.");
    }
  }
  const seen = new Set<string>();
  const merged: Listed[] = [];
  for (const item of [...fromManagers, ...directs]) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    merged.push(item);
  }
  if (merged.length > 40) {
    warnings.push("Çok sayıda Google hesabı var. İlk 40 hesap listelendi.");
    return merged.slice(0, 40);
  }
  return merged;
}

async function hydrateCustomer(
  input: { accessToken: string; developerToken: string; from: string; to: string },
  account: Account,
): Promise<{ campaigns: Campaign[] }> {
  const from = iso(input.from);
  const to = iso(input.to);
  const login = account.loginCustomerId;
  const structure = await search(
    account.externalId,
    input.accessToken,
    input.developerToken,
    login,
    `SELECT campaign.id, campaign.name, campaign.status, campaign.advertising_channel_type,
            campaign_budget.resource_name, campaign_budget.amount_micros, campaign_budget.explicitly_shared,
            ad_group.id, ad_group.name, ad_group.status, ad_group_ad.ad.id, ad_group_ad.ad.name, ad_group_ad.status
     FROM ad_group_ad
     WHERE campaign.status != 'REMOVED' AND ad_group.status != 'REMOVED' AND ad_group_ad.status != 'REMOVED'`,
  );
  const metrics = await search(
    account.externalId,
    input.accessToken,
    input.developerToken,
    login,
    `SELECT campaign.id, ad_group.id, ad_group_ad.ad.id, segments.date,
            metrics.cost_micros, metrics.impressions, metrics.clicks, metrics.conversions, metrics.conversions_value
     FROM ad_group_ad
     WHERE segments.date BETWEEN '${from}' AND '${to}'
       AND campaign.status != 'REMOVED'`,
  );
  let tracked = true;
  try {
    const actions = await search(
      account.externalId,
      input.accessToken,
      input.developerToken,
      login,
      "SELECT conversion_action.id FROM conversion_action WHERE conversion_action.status = 'ENABLED'",
    );
    tracked = actions.length > 0;
  } catch {
    tracked = true;
  }
  const daily = new Map<string, Daily[]>();
  for (const row of metrics) {
    const adId = row.adGroupAd?.ad?.id;
    const date = row.segments?.date;
    if (!adId || !date) continue;
    const list = daily.get(adId) ?? [];
    list.push({
      date,
      spend: micros(row.metrics?.costMicros),
      impressions: Number(row.metrics?.impressions ?? 0),
      reach: 0,
      clicks: Number(row.metrics?.clicks ?? 0),
      results: Number(row.metrics?.conversions ?? 0),
      value: Number(row.metrics?.conversionsValue ?? 0),
    });
    daily.set(adId, list);
  }
  const campaigns = new Map<string, Campaign>();
  for (const row of structure) {
    const campaignId = row.campaign?.id;
    const adGroupId = row.adGroup?.id;
    const adId = row.adGroupAd?.ad?.id;
    const campaignStatus = mapStatus(row.campaign?.status);
    const adGroupStatus = mapStatus(row.adGroup?.status);
    const adStatus = mapStatus(row.adGroupAd?.status);
    if (!campaignId || !adGroupId || !adId || !campaignStatus || !adGroupStatus || !adStatus) continue;
    let campaign = campaigns.get(campaignId);
    if (!campaign) {
      const objective = mapObjective(row.campaign?.advertisingChannelType);
      campaign = {
        id: `google-camp-${account.externalId}-${campaignId}`,
        name: row.campaign?.name || "Kampanya",
        objective,
        status: campaignStatus,
        dailyBudget: micros(row.campaignBudget?.amountMicros) || null,
        budgetShared: row.campaignBudget?.explicitlyShared === true,
        trackedResults: objective === "awareness" || objective === "video" ? true : tracked,
        remote: { campaignId, budgetResource: row.campaignBudget?.resourceName },
        adSets: [],
      };
      campaigns.set(campaignId, campaign);
    }
    let adSet = campaign.adSets.find((item) => item.remote?.adGroupId === adGroupId);
    if (!adSet) {
      adSet = {
        id: `google-group-${account.externalId}-${adGroupId}`,
        name: row.adGroup?.name || "Reklam grubu",
        status: adGroupStatus,
        dailyBudget: null,
        remote: { campaignId, adGroupId },
        ads: [],
      };
      campaign.adSets.push(adSet);
    }
    adSet.ads.push({
      id: `google-ad-${account.externalId}-${adGroupId}-${adId}`,
      name: row.adGroupAd?.ad?.name || "Reklam",
      status: adStatus,
      remote: { campaignId, adGroupId, adId },
      daily: (daily.get(adId) ?? []).sort((a, b) => a.date.localeCompare(b.date)),
    });
  }
  return { campaigns: [...campaigns.values()] };
}

export async function mutateGoogle(input: {
  accessToken: string;
  developerToken: string;
  customerId: string;
  loginCustomerId: string | null;
  kind: "campaign" | "ad_group" | "ad" | "budget";
  resourceName: string;
  status?: "ENABLED" | "PAUSED";
  amountMicros?: string;
}): Promise<void> {
  const update: Record<string, string> = { resourceName: input.resourceName };
  let mask = "";
  if (input.status) {
    update.status = input.status;
    mask = "status";
  }
  if (input.amountMicros) {
    update.amountMicros = input.amountMicros;
    mask = "amountMicros";
  }
  const path =
    input.kind === "campaign"
      ? `customers/${input.customerId}/campaigns:mutate`
      : input.kind === "ad_group"
        ? `customers/${input.customerId}/adGroups:mutate`
        : input.kind === "ad"
          ? `customers/${input.customerId}/adGroupAds:mutate`
          : `customers/${input.customerId}/campaignBudgets:mutate`;
  await googleFetch(path, input.accessToken, input.developerToken, input.loginCustomerId, {
    method: "POST",
    body: { operations: [{ update, updateMask: mask }] },
  });
}
