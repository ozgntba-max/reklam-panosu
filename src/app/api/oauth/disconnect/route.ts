import { deleteConnection } from "@/lib/ads/store";
import { bustLiveCache } from "@/lib/ads/workspace";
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
  if (!isRecord(body.value) || body.value.confirmed !== true) {
    return json({ error: "Onay penceresinden geçmeden bağlantı kaldırılmaz." }, 400);
  }
  if (body.value.platform !== "meta" && body.value.platform !== "google") {
    return json({ error: "Platform seçilemedi." }, 400);
  }
  await deleteConnection(viewer, body.value.platform);
  bustLiveCache(viewer);
  return json({ ok: true });
}
