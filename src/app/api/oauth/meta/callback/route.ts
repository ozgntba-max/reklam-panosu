import { exchangeMetaCode, MetaConnectError } from "@/lib/ads/meta";
import type { MetaConnectReason } from "@/lib/ads/meta-oauth";
import { saveConnection, consumeOauthState } from "@/lib/ads/store";
import { bustLiveCache } from "@/lib/ads/workspace";
import { viewerFromRequest } from "@/lib/viewer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function go(path: string) {
  return new Response(null, { status: 302, headers: { location: path, "cache-control": "private, no-store" } });
}

function fail(reason: MetaConnectReason) {
  return go(`/hesaplar?durum=hata&neden=${reason}`);
}

export async function GET(request: Request) {
  const viewer = await viewerFromRequest(request);
  if (viewer instanceof Response) return fail("oturum");
  const url = new URL(request.url);
  if (url.searchParams.get("error")) return go("/hesaplar?durum=iptal");
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!state || state.length > 200) return fail("oturum");
  if (!code || code.length > 8000) return fail(code ? "kod" : "yok");
  const redirectUri = await consumeOauthState(viewer, state, "meta");
  if (!redirectUri) return go("/hesaplar?durum=state");
  try {
    const token = await exchangeMetaCode(code, redirectUri);
    await saveConnection(viewer, {
      platform: "meta",
      accessToken: token.accessToken,
      refreshToken: null,
      expiresAt: token.expiresAt,
      externalUserId: token.userId,
      externalUserName: token.userName,
      loginCustomerId: null,
    });
    bustLiveCache(viewer);
    return go("/hesaplar?durum=meta-ok");
  } catch (error) {
    return fail(error instanceof MetaConnectError ? error.reason : "genel");
  }
}
