import { exchangeGoogleCode } from "@/lib/ads/google";
import { consumeOauthState, saveConnection } from "@/lib/ads/store";
import { bustLiveCache } from "@/lib/ads/workspace";
import { viewerFromRequest } from "@/lib/viewer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function go(path: string) {
  return new Response(null, { status: 302, headers: { location: path, "cache-control": "private, no-store" } });
}

export async function GET(request: Request) {
  const viewer = await viewerFromRequest(request);
  if (viewer instanceof Response) return go("/hesaplar?durum=hata");
  const url = new URL(request.url);
  if (url.searchParams.get("error")) return go("/hesaplar?durum=iptal");
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!code || !state || code.length > 2000 || state.length > 200) return go("/hesaplar?durum=hata");
  const redirectUri = await consumeOauthState(viewer, state, "google");
  if (!redirectUri) return go("/hesaplar?durum=state");
  try {
    const token = await exchangeGoogleCode(code, redirectUri);
    await saveConnection(viewer, {
      platform: "google",
      accessToken: token.accessToken,
      refreshToken: token.refreshToken,
      expiresAt: token.expiresAt,
      externalUserId: null,
      externalUserName: "Google Ads",
      loginCustomerId: null,
    });
    bustLiveCache(viewer);
    return go("/hesaplar?durum=google-ok");
  } catch {
    return go("/hesaplar?durum=hata");
  }
}
