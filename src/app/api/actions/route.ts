import { performAction } from "@/lib/ads/actions";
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
  if (!isRecord(body.value)) return json({ error: "İstek okunamadı." }, 400);
  try {
    const result = await performAction(viewer, body.value);
    if (!result.ok) return json({ error: result.error }, result.status);
    return json({ ok: true, message: result.message });
  } catch {
    return json({ error: "Değişiklik uygulanamadı." }, 500);
  }
}
