import "server-only";
import { formatMoney } from "../format";
import type { Viewer } from "../viewer";
import { mutateGoogle } from "./google";
import { budgetError, confirmationError, roundBudget } from "./guards";
import { entityLabel, statusLabel } from "./labels";
import { metaMinorUnits, mutateMeta } from "./meta";
import { buildSuggestions } from "./rules";
import { googleReady } from "./secrets";
import { insertLog, listConnections, saveDecision, saveOverride } from "./store";
import type { EntityType, Status } from "./types";
import { bustLiveCache, findEntity, loadForToday, type FoundEntity } from "./workspace";

export type ActionOutcome = { ok: true; message: string } | { ok: false; status: number; error: string };

type ActionName = "pause" | "resume" | "set_budget";

function fail(status: number, error: string): ActionOutcome {
  return { ok: false, status, error };
}

function isEntityType(value: unknown): value is EntityType {
  return value === "campaign" || value === "adset" || value === "ad";
}

function isAction(value: unknown): value is ActionName {
  return value === "pause" || value === "resume" || value === "set_budget";
}

function money(value: number, currency: string): string {
  return formatMoney(value, currency, Number.isInteger(value) ? 0 : 2);
}

export async function performAction(viewer: Viewer, body: Record<string, unknown>): Promise<ActionOutcome> {
  const blocked = confirmationError(body.confirmed);
  if (blocked) return fail(400, blocked);
  if (!isEntityType(body.entityType) || typeof body.entityId !== "string" || typeof body.accountId !== "string") {
    return fail(400, "Eksik bilgi var.");
  }
  if (!isAction(body.action)) return fail(400, "Bu işlem desteklenmiyor.");
  if (body.accountId.length > 120 || body.entityId.length > 160) return fail(400, "Kayıt bulunamadı.");

  const workspace = await loadForToday(viewer);
  const found = findEntity(workspace.accounts, body.accountId, body.entityType, body.entityId);
  if (!found) return fail(404, "Bu kayıt bulunamadı. Sayfayı yenile.");
  if (!found.account.metricsLoaded) return fail(400, "Bu hesabın verisi yüklü değil.");

  let action = body.action;
  let nextStatus: Status | null = action === "pause" ? "PAUSED" : action === "resume" ? "ACTIVE" : null;
  let nextBudget: number | null = null;
  const suggestionId = typeof body.suggestionId === "string" ? body.suggestionId : null;

  if (suggestionId) {
    const suggestion = buildSuggestions(workspace.accounts, workspace.today).find((item) => item.id === suggestionId);
    if (!suggestion || suggestion.accountId !== found.account.id || suggestion.entityId !== found.id) {
      return fail(409, "Bu öneri artık geçerli değil. Sayfayı yenile.");
    }
    if (suggestion.action !== action) return fail(400, "Öneri ile işlem uyuşmuyor.");
    if (suggestion.expectedStatus !== found.status) return fail(409, "Kayıt değişmiş. Sayfayı yenileyip tekrar dene.");
    if (suggestion.expectedBudget != null && found.dailyBudget != null && Math.abs(suggestion.expectedBudget - found.dailyBudget) > 0.5) {
      return fail(409, "Bütçe değişmiş. Sayfayı yenileyip tekrar dene.");
    }
    nextStatus = suggestion.nextStatus;
    nextBudget = suggestion.nextBudget;
    action = suggestion.action;
  } else if (action === "set_budget") {
    const problem = budgetError(body.dailyBudget);
    if (problem) return fail(400, problem);
    nextBudget = roundBudget(body.dailyBudget as number);
    if (found.dailyBudget == null) return fail(400, "Bu kaydın günlük bütçesi yok.");
    if (body.expectedStatus !== found.status) return fail(409, "Kayıt değişmiş. Sayfayı yenileyip tekrar dene.");
    if (typeof body.expectedBudget === "number" && Math.abs(body.expectedBudget - found.dailyBudget) > 0.5) {
      return fail(409, "Bütçe değişmiş. Sayfayı yenileyip tekrar dene.");
    }
  } else {
    if (body.expectedStatus !== found.status) return fail(409, "Kayıt değişmiş. Sayfayı yenileyip tekrar dene.");
    if (nextStatus === found.status) {
      return fail(400, found.status === "PAUSED" ? "Zaten duraklatılmış." : "Zaten yayında.");
    }
  }

  if (action === "set_budget" && (nextBudget == null || nextBudget <= 0)) return fail(400, "Yeni bütçe okunamadı.");
  if (action !== "set_budget" && nextStatus == null) return fail(400, "Yeni durum okunamadı.");

  const before = action === "set_budget" && found.dailyBudget != null
    ? money(found.dailyBudget, found.account.currency)
    : statusLabel(found.status);
  const after = action === "set_budget" && nextBudget != null
    ? money(nextBudget, found.account.currency)
    : statusLabel(nextStatus ?? found.status);
  const actionLabel = action === "pause" ? "Duraklat" : action === "resume" ? "Yeniden başlat" : "Günlük bütçe";

  try {
    if (found.account.sample) {
      await saveOverride(viewer, {
        accountId: found.account.id,
        entityType: found.entityType,
        entityId: found.id,
        status: action === "set_budget" ? null : nextStatus,
        dailyBudget: action === "set_budget" ? nextBudget : null,
      });
    } else if (found.account.platform === "meta") {
      await applyMeta(viewer, found, nextStatus, nextBudget);
    } else {
      await applyGoogle(viewer, found, nextStatus, nextBudget);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Değişiklik uygulanamadı.";
    await insertLog(viewer, {
      platform: found.account.platform,
      accountId: found.account.id,
      accountName: found.account.name,
      entityType: entityLabel(found.account.platform, found.entityType),
      entityId: found.id,
      entityName: found.name,
      action: actionLabel,
      before,
      after,
      mode: found.account.sample ? "Örnek" : "Canlı",
      suggestionId,
      result: "failed",
    }).catch(() => undefined);
    return fail(502, message);
  }

  await insertLog(viewer, {
    platform: found.account.platform,
    accountId: found.account.id,
    accountName: found.account.name,
    entityType: entityLabel(found.account.platform, found.entityType),
    entityId: found.id,
    entityName: found.name,
    action: actionLabel,
    before,
    after,
    mode: found.account.sample ? "Örnek" : "Canlı",
    suggestionId,
    result: "applied",
  });
  if (suggestionId) await saveDecision(viewer, suggestionId, "applied");
  bustLiveCache(viewer);
  return {
    ok: true,
    message: found.account.sample ? "Örnek veride uygulandı. Canlı hesaba gitmedi." : "Değişiklik uygulandı.",
  };
}

async function applyMeta(
  viewer: Viewer,
  entity: FoundEntity,
  nextStatus: Status | null,
  nextBudget: number | null,
): Promise<void> {
  const rows = await listConnections(viewer);
  const connection = rows.find((row) => row.platform === "meta" && row.status === "active");
  if (!connection) throw new Error("Meta bağlantısı yok.");
  const remoteId =
    entity.entityType === "campaign"
      ? entity.campaign.remote?.campaignId
      : entity.entityType === "adset"
        ? entity.adSet?.remote?.adGroupId
        : entity.ad?.remote?.adId;
  if (!remoteId) throw new Error("Meta kaydının kimliği eksik.");
  await mutateMeta({
    accessToken: connection.access_token,
    remoteId,
    status: nextStatus ?? undefined,
    dailyBudgetMinor:
      nextBudget != null ? Math.round(nextBudget * metaMinorUnits(entity.account.currency)) : undefined,
  });
}

async function applyGoogle(
  viewer: Viewer,
  found: FoundEntity,
  nextStatus: Status | null,
  nextBudget: number | null,
): Promise<void> {
  if (!googleReady()) throw new Error("Google geliştirici jetonu eksik.");
  const rows = await listConnections(viewer);
  const connection = rows.find((row) => row.platform === "google" && row.status === "active");
  if (!connection) throw new Error("Google bağlantısı yok.");
  const customerId = found.account.externalId;
  const status = nextStatus === "ACTIVE" ? "ENABLED" : nextStatus === "PAUSED" ? "PAUSED" : undefined;
  const developerToken = process.env.GOOGLE_ADS_DEVELOPER_TOKEN?.trim() ?? "";
  if (nextBudget != null) {
    const resource = found.campaign.remote?.budgetResource;
    if (!resource) throw new Error("Bu kampanyanın bütçe kaydı okunamadı.");
    await mutateGoogle({
      accessToken: connection.access_token,
      developerToken,
      customerId,
      loginCustomerId: found.account.loginCustomerId,
      kind: "budget",
      resourceName: resource,
      amountMicros: String(Math.round(nextBudget * 1_000_000)),
    });
    return;
  }
  if (found.entityType === "campaign") {
    const campaignId = found.campaign.remote?.campaignId;
    if (!campaignId) throw new Error("Kampanya kimliği eksik.");
    await mutateGoogle({
      accessToken: connection.access_token,
      developerToken,
      customerId,
      loginCustomerId: found.account.loginCustomerId,
      kind: "campaign",
      resourceName: `customers/${customerId}/campaigns/${campaignId}`,
      status,
    });
    return;
  }
  if (found.entityType === "adset") {
    const adGroupId = found.adSet?.remote?.adGroupId;
    if (!adGroupId) throw new Error("Reklam grubu kimliği eksik.");
    await mutateGoogle({
      accessToken: connection.access_token,
      developerToken,
      customerId,
      loginCustomerId: found.account.loginCustomerId,
      kind: "ad_group",
      resourceName: `customers/${customerId}/adGroups/${adGroupId}`,
      status,
    });
    return;
  }
  const adGroupId = found.ad?.remote?.adGroupId;
  const adId = found.ad?.remote?.adId;
  if (!adGroupId || !adId) throw new Error("Reklam kimliği eksik.");
  await mutateGoogle({
    accessToken: connection.access_token,
    developerToken,
    customerId,
    loginCustomerId: found.account.loginCustomerId,
    kind: "ad",
    resourceName: `customers/${customerId}/adGroupAds/${adGroupId}~${adId}`,
    status,
  });
}

export async function rejectSuggestion(viewer: Viewer, suggestionId: string): Promise<ActionOutcome> {
  if (suggestionId.length < 3 || suggestionId.length > 240) return fail(400, "Öneri bulunamadı.");
  const workspace = await loadForToday(viewer);
  const suggestion = buildSuggestions(workspace.accounts, workspace.today).find((item) => item.id === suggestionId);
  if (!suggestion) return fail(404, "Bu öneri artık listede yok.");
  await saveDecision(viewer, suggestionId, "rejected");
  await insertLog(viewer, {
    platform: suggestion.platform,
    accountId: suggestion.accountId,
    accountName: suggestion.accountName,
    entityType: suggestion.entityLabel,
    entityId: suggestion.entityId,
    entityName: suggestion.entityName,
    action: "Öneri reddedildi",
    before: "Öneri açıktı",
    after: "Reddedildi, reklam aynı kaldı",
    mode: suggestion.sample ? "Örnek" : "Canlı",
    suggestionId,
    result: "rejected",
  });
  return { ok: true, message: "Öneri reddedildi. Reklamlarda hiçbir şey değişmedi." };
}
