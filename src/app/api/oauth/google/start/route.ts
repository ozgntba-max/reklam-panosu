import { googleAuthUrl } from "@/lib/ads/google";
import { googleReady } from "@/lib/ads/secrets";
import { createOauthState } from "@/lib/ads/store";
import { csrfBlock, json, safeOrigin } from "@/lib/http";
import { viewerFromRequest } from "@/lib/viewer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const blocked = csrfBlock(request);
  if (blocked) return blocked;
  const viewer = await viewerFromRequest(request);
  if (viewer instanceof Response) return viewer;
  if (!googleReady()) return json({ error: "Google bilgileri henüz yok. Kurulum sayfasına bak." }, 400);
  const origin = safeOrigin(request.headers.get("origin"));
  if (!origin) return json({ error: "Adres doğrulanamadı." }, 400);
  const redirectUri = `${origin}/api/oauth/google/callback`;
  const state = await createOauthState(viewer, "google", redirectUri);
  return json({ url: googleAuthUrl(redirectUri, state) });
}
