/** Facebook Login for Business configuration. Permissions live there, so the dialog must not also send scope. */
export const META_LOGIN_CONFIG_ID = "998632836338135";

export function metaDialogUrl(input: {
  version: string;
  appId: string;
  redirectUri: string;
  state: string;
}): string {
  const url = new URL(`https://www.facebook.com/${input.version}/dialog/oauth`);
  url.searchParams.set("client_id", input.appId);
  url.searchParams.set("redirect_uri", input.redirectUri);
  url.searchParams.set("state", input.state);
  url.searchParams.set("response_type", "code");
  // Without this, a Business configuration keeps its default response type and the code never arrives.
  url.searchParams.set("override_default_response_type", "true");
  url.searchParams.set("config_id", META_LOGIN_CONFIG_ID);
  return url.toString();
}

export type MetaConnectReason = "secret" | "kod" | "izin" | "yok" | "oturum" | "genel";

/** Maps a Meta OAuth error body to a short reason. The raw body is not returned. */
export function classifyMetaOauthFailure(body: string): MetaConnectReason {
  let code: number | undefined;
  let message = "";
  try {
    const parsed = JSON.parse(body) as { error?: { code?: number; message?: string } };
    if (typeof parsed.error?.code === "number") code = parsed.error.code;
    if (typeof parsed.error?.message === "string") message = parsed.error.message.toLowerCase();
  } catch {
    return "genel";
  }
  if (message.includes("client secret") || message.includes("app secret") || message.includes("invalid application")) {
    return "secret";
  }
  if (
    message.includes("verification code") ||
    message.includes("authorization code") ||
    message.includes("redirect_uri") ||
    message.includes("code has been used") ||
    message.includes("code was already")
  ) {
    return "kod";
  }
  if (code === 10 || code === 200 || code === 294) return "izin";
  if (code === 100 || code === 190) return "kod";
  return "genel";
}
