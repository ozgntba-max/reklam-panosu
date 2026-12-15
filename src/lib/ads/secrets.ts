import "server-only";

export type SecretChecklist = {
  metaAppId: boolean;
  metaAppSecret: boolean;
  googleDeveloperToken: boolean;
  googleClientId: boolean;
  googleClientSecret: boolean;
};

function filled(name: string): boolean {
  return (process.env[name]?.trim() ?? "") !== "";
}

export function secretChecklist(): SecretChecklist {
  return {
    metaAppId: filled("META_APP_ID"),
    metaAppSecret: filled("META_APP_SECRET"),
    googleDeveloperToken: filled("GOOGLE_ADS_DEVELOPER_TOKEN"),
    googleClientId: filled("GOOGLE_OAUTH_CLIENT_ID"),
    googleClientSecret: filled("GOOGLE_OAUTH_CLIENT_SECRET"),
  };
}

export function metaReady(list = secretChecklist()): boolean {
  return list.metaAppId && list.metaAppSecret;
}

export function googleReady(list = secretChecklist()): boolean {
  return list.googleDeveloperToken && list.googleClientId && list.googleClientSecret;
}

export function preferredManagerId(): string {
  const raw = (process.env.GOOGLE_ADS_LOGIN_CUSTOMER_ID ?? "3362940425").replace(/\D/g, "");
  return /^\d{6,12}$/.test(raw) ? raw : "3362940425";
}

export const MCC_LABEL = "Özgün Firmalar";
export const MCC_DISPLAY = "336-294-0425";
