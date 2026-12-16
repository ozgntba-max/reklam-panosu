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
  url.searchParams.set("config_id", META_LOGIN_CONFIG_ID);
  return url.toString();
}
