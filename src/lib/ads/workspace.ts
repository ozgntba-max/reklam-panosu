import "server-only";
import { cache } from "react";
import { addDays, istanbulToday, suggestionWindow } from "../dates";
import type { Viewer } from "../viewer";
import { loadGoogleAccounts, refreshGoogleAccessToken } from "./google";
import { loadMetaAccounts } from "./meta";
import { buildSampleAccounts } from "./sample";
import { googleReady, metaReady, preferredManagerId, secretChecklist, type SecretChecklist } from "./secrets";
import {
  listConnections,
  markReconnect,
  overrideMap,
  publicConnection,
  trackingMap,
  updateAccessToken,
  type ConnectionPublic,
  type ConnectionRow,
} from "./store";
import type { Account, Ad, AdSet, Campaign, EntityType, Status } from "./types";

export type Notice = { tone: "sample" | "warn" | "bad"; text: string };

export type Workspace = {
  accounts: Account[];
  connections: { meta: ConnectionPublic; google: ConnectionPublic };
  notices: Notice[];
  sampleMeta: boolean;
  sampleGoogle: boolean;
  secrets: SecretChecklist;
  today: string;
};

type LiveCache = Map<string, { at: number; accounts: Account[]; warnings: string[] }>;
const globalCache = globalThis as unknown as { adLive?: LiveCache };

function liveCache(): LiveCache {
  globalCache.adLive ??= new Map();
  return globalCache.adLive;
}

export function bustLiveCache(viewer: Viewer): void {
  const prefix = `${viewer.stage}:${viewer.sub}:`;
  for (const key of liveCache().keys()) {
    if (key.startsWith(prefix)) liveCache().delete(key);
  }
}

function trackingKey(tracking: Map<string, boolean>): string {
  return [...tracking.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([id, on]) => `${id}=${on ? 1 : 0}`)
    .join(",");
}

function applyTracking(accounts: Account[], tracking: Map<string, boolean>) {
  for (const account of accounts) {
    account.tracked = tracking.has(account.id) ? tracking.get(account.id) === true : true;
  }
}

function applyOverrides(
  accounts: Account[],
  rows: { account_id: string; entity_type: string; entity_id: string; status: string | null; daily_budget: string | number | null }[],
) {
  const map = new Map(rows.map((row) => [`${row.account_id}:${row.entity_type}:${row.entity_id}`, row]));
  const touch = (accountId: string, type: EntityType, entity: { id: string; status: Status; dailyBudget?: number | null }) => {
    const row = map.get(`${accountId}:${type}:${entity.id}`);
    if (!row) return;
    if (row.status === "ACTIVE" || row.status === "PAUSED") entity.status = row.status;
    if (row.daily_budget != null && "dailyBudget" in entity) {
      const value = Number(row.daily_budget);
      if (Number.isFinite(value)) entity.dailyBudget = value;
    }
  };
  for (const account of accounts) {
    if (!account.sample) continue;
    for (const campaign of account.campaigns) {
      touch(account.id, "campaign", campaign);
      for (const adSet of campaign.adSets) {
        touch(account.id, "adset", adSet);
        for (const ad of adSet.ads) touch(account.id, "ad", ad);
      }
    }
  }
}

async function freshGoogleToken(viewer: Viewer, row: ConnectionRow): Promise<{ token: string } | { error: string }> {
  if (row.status === "needs_reconnect") {
    return { error: "Google bağlantısının süresi dolmuş. Hesaplar sayfasından yeniden bağla." };
  }
  const expires = row.expires_at ? Date.parse(row.expires_at) : 0;
  if (row.refresh_token && expires && expires < Date.now() + 60_000) {
    try {
      const fresh = await refreshGoogleAccessToken(row.refresh_token);
      await updateAccessToken(viewer, "google", fresh.accessToken, fresh.expiresAt);
      return { token: fresh.accessToken };
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      if (message === "GOOGLE_RECONNECT") {
        await markReconnect(viewer, "google");
        return { error: "Google bağlantısının süresi dolmuş. Hesaplar sayfasından yeniden bağla." };
      }
      return { error: "Google oturumu yenilenemedi. Biraz sonra tekrar dene." };
    }
  }
  return { token: row.access_token };
}

async function cachedLive(
  key: string,
  load: () => Promise<{ accounts: Account[]; warnings: string[] }>,
): Promise<{ accounts: Account[]; warnings: string[] }> {
  const hit = liveCache().get(key);
  if (hit && Date.now() - hit.at < 180_000) {
    return { accounts: structuredClone(hit.accounts), warnings: hit.warnings };
  }
  const fresh = await load();
  liveCache().set(key, { at: Date.now(), accounts: fresh.accounts, warnings: fresh.warnings });
  return { accounts: structuredClone(fresh.accounts), warnings: fresh.warnings };
}

async function loadUncached(viewer: Viewer, from: string, to: string): Promise<Workspace> {
  const today = istanbulToday();
  const secrets = secretChecklist();
  const rows = await listConnections(viewer);
  const metaRow = rows.find((row) => row.platform === "meta");
  const googleRow = rows.find((row) => row.platform === "google");
  const tracking = await trackingMap(viewer);
  const overrides = await overrideMap(viewer);
  const notices: Notice[] = [];
  const sample = structuredClone(buildSampleAccounts(today));
  applyTracking(sample, tracking);
  const accounts: Account[] = [];
  let sampleMeta = true;
  let sampleGoogle = true;

  if (!metaRow) {
    accounts.push(...sample.filter((account) => account.platform === "meta"));
  } else if (!metaReady(secrets)) {
    sampleMeta = false;
    notices.push({ tone: "bad", text: "Meta bağlı görünüyor ama uygulama bilgileri eksik. Kurulum sayfasına bak." });
  } else if (metaRow.status === "needs_reconnect" || (metaRow.expires_at && Date.parse(metaRow.expires_at) < Date.now())) {
    sampleMeta = false;
    if (metaRow.status !== "needs_reconnect") await markReconnect(viewer, "meta");
    notices.push({ tone: "bad", text: "Meta bağlantısının süresi dolmuş. Hesaplar sayfasından yeniden bağla." });
  } else {
    sampleMeta = false;
    try {
      const full = await cachedLive(
        `${viewer.stage}:${viewer.sub}:meta:${metaRow.updated_at}:${from}:${to}:${trackingKey(tracking)}`,
        async () => {
          const listed = await loadMetaAccounts({
            accessToken: metaRow.access_token,
            from,
            to,
            frequencyFrom: suggestionWindow(today).from,
            frequencyTo: suggestionWindow(today).to,
            hydrateIds: new Set(),
          });
          applyTracking(listed.accounts, tracking);
          const ids = listed.accounts.filter((account) => account.tracked).slice(0, 20).map((account) => account.id);
          const warnings = [...listed.warnings];
          if (listed.accounts.filter((account) => account.tracked).length > 20) {
            warnings.push("Çok fazla Meta hesabı takipte. Veri ilk 20 hesap için yüklendi.");
          }
          if (ids.length === 0) return { accounts: listed.accounts, warnings };
          const hydrated = await loadMetaAccounts({
            accessToken: metaRow.access_token,
            from,
            to,
            frequencyFrom: suggestionWindow(today).from,
            frequencyTo: suggestionWindow(today).to,
            hydrateIds: new Set(ids),
          });
          return { accounts: hydrated.accounts, warnings: [...warnings, ...hydrated.warnings] };
        },
      );
      applyTracking(full.accounts, tracking);
      accounts.push(...full.accounts);
      for (const warning of full.warnings) notices.push({ tone: "warn", text: warning });
    } catch (error) {
      notices.push({
        tone: "bad",
        text: error instanceof Error ? error.message : "Meta hesapları alınamadı.",
      });
    }
  }

  if (!googleRow) {
    accounts.push(...sample.filter((account) => account.platform === "google"));
  } else if (!googleReady(secrets)) {
    sampleGoogle = false;
    notices.push({ tone: "bad", text: "Google bağlı görünüyor ama geliştirici jetonu veya istemci bilgisi eksik." });
  } else {
    const token = await freshGoogleToken(viewer, googleRow);
    if ("error" in token) {
      sampleGoogle = false;
      notices.push({ tone: "bad", text: token.error });
    } else {
      sampleGoogle = false;
      try {
        const developerToken = process.env.GOOGLE_ADS_DEVELOPER_TOKEN?.trim() ?? "";
        const full = await cachedLive(
          `${viewer.stage}:${viewer.sub}:google:${googleRow.updated_at}:${from}:${to}:${trackingKey(tracking)}`,
          async () => {
            const listed = await loadGoogleAccounts({
              accessToken: token.token,
              developerToken,
              preferredManagerId: preferredManagerId(),
              from,
              to,
              hydrateIds: new Set(),
            });
            applyTracking(listed.accounts, tracking);
            const ids = listed.accounts.filter((account) => account.tracked).slice(0, 20).map((account) => account.id);
            const warnings = [...listed.warnings];
            if (listed.accounts.filter((account) => account.tracked).length > 20) {
              warnings.push("Çok fazla Google hesabı takipte. Veri ilk 20 hesap için yüklendi.");
            }
            if (ids.length === 0) return { accounts: listed.accounts, warnings };
            const hydrated = await loadGoogleAccounts({
              accessToken: token.token,
              developerToken,
              preferredManagerId: preferredManagerId(),
              from,
              to,
              hydrateIds: new Set(ids),
            });
            return { accounts: hydrated.accounts, warnings: [...warnings, ...hydrated.warnings] };
          },
        );
        applyTracking(full.accounts, tracking);
        accounts.push(...full.accounts);
        for (const warning of full.warnings) notices.push({ tone: "warn", text: warning });
      } catch (error) {
        notices.push({
          tone: "bad",
          text: error instanceof Error ? error.message : "Google hesapları alınamadı.",
        });
      }
    }
  }

  applyOverrides(accounts, overrides);
  if (sampleMeta && sampleGoogle) {
    notices.unshift({
      tone: "sample",
      text: "Örnek veri. Bunlar senin gerçek hesapların değil. Bağlantı kurulunca yerini canlı veri alır.",
    });
  } else if (sampleMeta) {
    notices.unshift({ tone: "sample", text: "Google tarafı canlı. Meta hâlâ örnek veri." });
  } else if (sampleGoogle) {
    notices.unshift({ tone: "sample", text: "Meta tarafı canlı. Google hâlâ örnek veri." });
  }

  return {
    accounts,
    connections: {
      meta: publicConnection(metaRow, "meta"),
      google: publicConnection(googleRow, "google"),
    },
    notices,
    sampleMeta,
    sampleGoogle,
    secrets,
    today,
  };
}

const loadCached = cache((sub: string, stage: Viewer["stage"], name: string, from: string, to: string) => {
  const viewer: Viewer = { sub, stage, name, email: "", kind: "person", simulated: false };
  return loadUncached(viewer, from, to);
});

export function loadFor(viewer: Viewer, from: string, to: string): Promise<Workspace> {
  return loadCached(viewer.sub, viewer.stage, viewer.name, from, to);
}

export function loadForToday(viewer: Viewer): Promise<Workspace> {
  const today = istanbulToday();
  const yesterday = addDays(today, -1);
  const from = suggestionWindow(today).from;
  return loadFor(viewer, from, yesterday);
}

export type FoundEntity = {
  account: Account;
  campaign: Campaign;
  adSet: AdSet | null;
  ad: Ad | null;
  entityType: EntityType;
  id: string;
  name: string;
  status: Status;
  dailyBudget: number | null;
};

export function findEntity(accounts: Account[], accountId: string, entityType: EntityType, entityId: string): FoundEntity | null {
  const account = accounts.find((item) => item.id === accountId);
  if (!account) return null;
  for (const campaign of account.campaigns) {
    if (entityType === "campaign" && campaign.id === entityId) {
      return {
        account,
        campaign,
        adSet: null,
        ad: null,
        entityType,
        id: campaign.id,
        name: campaign.name,
        status: campaign.status,
        dailyBudget: campaign.dailyBudget,
      };
    }
    for (const adSet of campaign.adSets) {
      if (entityType === "adset" && adSet.id === entityId) {
        return {
          account,
          campaign,
          adSet,
          ad: null,
          entityType,
          id: adSet.id,
          name: adSet.name,
          status: adSet.status,
          dailyBudget: adSet.dailyBudget,
        };
      }
      for (const ad of adSet.ads) {
        if (entityType === "ad" && ad.id === entityId) {
          return {
            account,
            campaign,
            adSet,
            ad,
            entityType,
            id: ad.id,
            name: ad.name,
            status: ad.status,
            dailyBudget: null,
          };
        }
      }
    }
  }
  return null;
}
