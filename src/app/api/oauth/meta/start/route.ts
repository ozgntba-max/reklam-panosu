import { metaAuthUrl } from "@/lib/ads/meta";
import { metaReady } from "@/lib/ads/secrets";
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
  if (!metaReady()) return json({ error: "Meta uygulama bilgileri henüz yok. Kurulum sayfasına bak." }, 400);
  const origin = safeOrigin(request.headers.get("origin"));
  if (!origin) return json({ error: "Adres doğrulanamadı." }, 400);
  const redirectUri = `${origin}/api/oauth/meta/callback`;
  const state = await createOauthState(viewer, "meta", redirectUri);
  return json({ url: metaAuthUrl(redirectUri, state) });
}
