import "server-only";
import { sql } from "../db";
import type { Viewer } from "../viewer";
import type { EntityType, Status } from "./types";

export type ConnectionRow = {
  platform: "meta" | "google";
  access_token: string;
  refresh_token: string | null;
  expires_at: string | null;
  external_user_id: string | null;
  external_user_name: string | null;
  login_customer_id: string | null;
  status: string;
  updated_at: string;
};

export type ConnectionPublic = {
  platform: "meta" | "google";
  connected: boolean;
  name: string | null;
  needsReconnect: boolean;
};

type OverrideRow = {
  account_id: string;
  entity_type: string;
  entity_id: string;
  status: string | null;
  daily_budget: string | number | null;
};

function key(viewer: Viewer): [string, string] {
  return [viewer.sub, viewer.stage];
}

export async function listConnections(viewer: Viewer): Promise<ConnectionRow[]> {
  const [sub, stage] = key(viewer);
  return sql<ConnectionRow>(
    `select platform, access_token, refresh_token, expires_at::text as expires_at,
            external_user_id, external_user_name, login_customer_id, status, updated_at::text as updated_at
     from platform_connections
     where viewer_sub = $1 and stage = $2`,
    [sub, stage],
  );
}

export function publicConnection(row: ConnectionRow | undefined, platform: "meta" | "google"): ConnectionPublic {
  if (!row) return { platform, connected: false, name: null, needsReconnect: false };
  return {
    platform,
    connected: true,
    name: row.external_user_name,
    needsReconnect: row.status === "needs_reconnect",
  };
}

export async function saveConnection(
  viewer: Viewer,
  input: {
    platform: "meta" | "google";
    accessToken: string;
    refreshToken: string | null;
    expiresAt: string | null;
    externalUserId: string | null;
    externalUserName: string | null;
    loginCustomerId: string | null;
  },
): Promise<void> {
  const [sub, stage] = key(viewer);
  await sql(
    `insert into platform_connections (
       viewer_sub, stage, platform, access_token, refresh_token, expires_at,
       external_user_id, external_user_name, login_customer_id, status, updated_at
     ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,'active', now())
     on conflict (viewer_sub, stage, platform) do update set
       access_token = excluded.access_token,
       refresh_token = coalesce(excluded.refresh_token, platform_connections.refresh_token),
       expires_at = excluded.expires_at,
       external_user_id = excluded.external_user_id,
       external_user_name = excluded.external_user_name,
       login_customer_id = excluded.login_customer_id,
       status = 'active',
       updated_at = now()`,
    [
      sub,
      stage,
      input.platform,
      input.accessToken,
      input.refreshToken,
      input.expiresAt,
      input.externalUserId,
      input.externalUserName,
      input.loginCustomerId,
    ],
  );
}

export async function markReconnect(viewer: Viewer, platform: "meta" | "google"): Promise<void> {
  const [sub, stage] = key(viewer);
  await sql(
    `update platform_connections set status = 'needs_reconnect', updated_at = now()
     where viewer_sub = $1 and stage = $2 and platform = $3`,
    [sub, stage, platform],
  );
}

export async function updateAccessToken(
  viewer: Viewer,
  platform: "meta" | "google",
  accessToken: string,
  expiresAt: string | null,
): Promise<void> {
  const [sub, stage] = key(viewer);
  await sql(
    `update platform_connections
     set access_token = $4, expires_at = $5, status = 'active', updated_at = now()
     where viewer_sub = $1 and stage = $2 and platform = $3`,
    [sub, stage, platform, accessToken, expiresAt],
  );
}

export async function deleteConnection(viewer: Viewer, platform: "meta" | "google"): Promise<void> {
  const [sub, stage] = key(viewer);
  await sql(`delete from platform_connections where viewer_sub = $1 and stage = $2 and platform = $3`, [
    sub,
    stage,
    platform,
  ]);
}

export async function trackingMap(viewer: Viewer): Promise<Map<string, boolean>> {
  const [sub, stage] = key(viewer);
  const rows = await sql<{ account_id: string; tracked: boolean }>(
    `select account_id, tracked from tracked_accounts where viewer_sub = $1 and stage = $2`,
    [sub, stage],
  );
  return new Map(rows.map((row) => [row.account_id, row.tracked]));
}

export async function setTracking(viewer: Viewer, accountId: string, tracked: boolean): Promise<void> {
  const [sub, stage] = key(viewer);
  await sql(
    `insert into tracked_accounts (viewer_sub, stage, account_id, tracked, updated_at)
     values ($1,$2,$3,$4, now())
     on conflict (viewer_sub, stage, account_id) do update set tracked = excluded.tracked, updated_at = now()`,
    [sub, stage, accountId, tracked],
  );
}

export async function overrideMap(viewer: Viewer): Promise<OverrideRow[]> {
  const [sub, stage] = key(viewer);
  return sql<OverrideRow>(
    `select account_id, entity_type, entity_id, status, daily_budget
     from entity_overrides where viewer_sub = $1 and stage = $2`,
    [sub, stage],
  );
}

export async function saveOverride(
  viewer: Viewer,
  input: { accountId: string; entityType: EntityType; entityId: string; status: Status | null; dailyBudget: number | null },
): Promise<void> {
  const [sub, stage] = key(viewer);
  await sql(
    `insert into entity_overrides (viewer_sub, stage, account_id, entity_type, entity_id, status, daily_budget, updated_at)
     values ($1,$2,$3,$4,$5,$6,$7, now())
     on conflict (viewer_sub, stage, account_id, entity_type, entity_id) do update set
       status = coalesce(excluded.status, entity_overrides.status),
       daily_budget = coalesce(excluded.daily_budget, entity_overrides.daily_budget),
       updated_at = now()`,
    [sub, stage, input.accountId, input.entityType, input.entityId, input.status, input.dailyBudget],
  );
}

export async function insertLog(
  viewer: Viewer,
  input: {
    platform: string;
    accountId: string;
    accountName: string;
    entityType: string;
    entityId: string;
    entityName: string;
    action: string;
    before: string;
    after: string;
    mode: string;
    suggestionId: string | null;
    result: string;
  },
): Promise<void> {
  const [sub, stage] = key(viewer);
  await sql(
    `insert into action_log (
       id, viewer_sub, stage, viewer_name, platform, account_id, account_name,
       entity_type, entity_id, entity_name, action, before_value, after_value, mode, suggestion_id, result
     ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
    [
      crypto.randomUUID(),
      sub,
      stage,
      viewer.name,
      input.platform,
      input.accountId,
      input.accountName.slice(0, 200),
      input.entityType,
      input.entityId,
      input.entityName.slice(0, 200),
      input.action,
      input.before.slice(0, 200),
      input.after.slice(0, 200),
      input.mode,
      input.suggestionId,
      input.result,
    ],
  );
}

export type LogRow = {
  id: string;
  viewer_name: string;
  created_at: string;
  platform: string;
  account_name: string;
  entity_type: string;
  entity_name: string;
  action: string;
  before_value: string;
  after_value: string;
  mode: string;
  result: string;
};

export async function listLog(viewer: Viewer): Promise<LogRow[]> {
  const [sub, stage] = key(viewer);
  return sql<LogRow>(
    `select id, viewer_name, created_at::text as created_at, platform, account_name, entity_type,
            entity_name, action, before_value, after_value, mode, result
     from action_log
     where viewer_sub = $1 and stage = $2
     order by created_at desc
     limit 200`,
    [sub, stage],
  );
}

export async function rejectedCount(viewer: Viewer): Promise<number> {
  const [sub, stage] = key(viewer);
  const rows = await sql<{ count: string }>(
    `select count(*)::text as count from suggestion_decisions
     where viewer_sub = $1 and stage = $2 and decision = 'rejected'`,
    [sub, stage],
  );
  return Number(rows[0]?.count ?? 0);
}

export async function decisionIds(viewer: Viewer): Promise<Set<string>> {
  const [sub, stage] = key(viewer);
  const rows = await sql<{ suggestion_id: string }>(
    `select suggestion_id from suggestion_decisions where viewer_sub = $1 and stage = $2`,
    [sub, stage],
  );
  return new Set(rows.map((row) => row.suggestion_id));
}

export async function saveDecision(viewer: Viewer, suggestionId: string, decision: "applied" | "rejected"): Promise<void> {
  const [sub, stage] = key(viewer);
  await sql(
    `insert into suggestion_decisions (viewer_sub, stage, suggestion_id, decision, decided_at)
     values ($1,$2,$3,$4, now())
     on conflict (viewer_sub, stage, suggestion_id) do update set decision = excluded.decision, decided_at = now()`,
    [sub, stage, suggestionId, decision],
  );
}

export async function clearRejected(viewer: Viewer): Promise<void> {
  const [sub, stage] = key(viewer);
  await sql(
    `delete from suggestion_decisions where viewer_sub = $1 and stage = $2 and decision = 'rejected'`,
    [sub, stage],
  );
}

export async function createOauthState(
  viewer: Viewer,
  platform: "meta" | "google",
  redirectUri: string,
): Promise<string> {
  const [sub, stage] = key(viewer);
  const state = crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
  await sql(`delete from oauth_states where created_at < now() - interval '1 day'`);
  await sql(
    `insert into oauth_states (state, viewer_sub, stage, platform, redirect_uri) values ($1,$2,$3,$4,$5)`,
    [state, sub, stage, platform, redirectUri],
  );
  return state;
}

export async function consumeOauthState(
  viewer: Viewer,
  state: string,
  platform: "meta" | "google",
): Promise<string | null> {
  const [sub, stage] = key(viewer);
  const rows = await sql<{ redirect_uri: string }>(
    `delete from oauth_states
     where state = $1 and viewer_sub = $2 and stage = $3 and platform = $4
       and created_at > now() - interval '20 minutes'
     returning redirect_uri`,
    [state, sub, stage, platform],
  );
  return rows[0]?.redirect_uri ?? null;
}
