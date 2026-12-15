import { setTracking } from "@/lib/ads/store";
import { bustLiveCache, loadForToday } from "@/lib/ads/workspace";
import { csrfBlock, isRecord, json, readJson } from "@/lib/http";
import { viewerFromRequest } from "@/lib/viewer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const blocked = csrfBlock(request);
  if (blocked) return blocked;
  const viewer = await viewerFromRequest(request);
  if (viewer instanceof Response) return viewer;
  const body = await readJson(request);
  if (!body.ok) return body.response;
  if (!isRecord(body.value) || typeof body.value.accountId !== "string" || typeof body.value.tracked !== "boolean") {
    return json({ error: "Hesap seçilemedi." }, 400);
  }
  const accountId = body.value.accountId;
  const tracked = body.value.tracked;
  if (!/^[\w.-]{1,120}$/.test(accountId)) return json({ error: "Hesap bulunamadı." }, 400);
  const workspace = await loadForToday(viewer);
  if (!workspace.accounts.some((account) => account.id === accountId)) {
    return json({ error: "Hesap bulunamadı." }, 404);
  }
  await setTracking(viewer, accountId, tracked);
  bustLiveCache(viewer);
  return json({ ok: true });
}
