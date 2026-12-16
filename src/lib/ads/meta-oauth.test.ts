import assert from "node:assert/strict";
import test from "node:test";
import { META_LOGIN_CONFIG_ID, classifyMetaOauthFailure, metaDialogUrl } from "./meta-oauth";

test("meta girişi config_id kullanır ve scope göndermez", () => {
  const redirectUri = "https://reklam-panosu.apps.grok.bot/api/oauth/meta/callback";
  const url = new URL(
    metaDialogUrl({
      version: "v27.0",
      appId: "app-id",
      redirectUri,
      state: "state-1",
    }),
  );
  assert.equal(url.origin + url.pathname, "https://www.facebook.com/v27.0/dialog/oauth");
  assert.equal(url.searchParams.get("client_id"), "app-id");
  assert.equal(url.searchParams.get("redirect_uri"), redirectUri);
  assert.equal(url.searchParams.get("state"), "state-1");
  assert.equal(url.searchParams.get("response_type"), "code");
  assert.equal(url.searchParams.get("override_default_response_type"), "true");
  assert.equal(url.searchParams.get("config_id"), META_LOGIN_CONFIG_ID);
  assert.equal(url.searchParams.get("config_id"), "998632836338135");
  assert.equal(url.searchParams.get("scope"), null);
});

test("meta hata nedeni sır veya jeton içermez", () => {
  assert.equal(
    classifyMetaOauthFailure('{"error":{"message":"Error validating client secret.","code":1}}'),
    "secret",
  );
  assert.equal(
    classifyMetaOauthFailure('{"error":{"message":"Error validating verification code. redirect_uri mismatch","code":100}}'),
    "kod",
  );
  assert.equal(classifyMetaOauthFailure("not-json"), "genel");
  const reason = classifyMetaOauthFailure('{"error":{"message":"Error validating client secret.","code":1}}');
  assert.equal(reason.includes("secret."), false);
});
