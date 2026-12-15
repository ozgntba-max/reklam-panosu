import "server-only";
import { headers } from "next/headers";
import { getIdentity, requireIdentity } from "../../cursor/identity.js";

export type Viewer = {
  sub: string;
  name: string;
  email: string;
  kind: "person" | "key";
  stage: "production" | "preview";
  simulated: boolean;
};

type Raw = {
  verified?: boolean;
  sub?: string;
  name?: string;
  email?: string;
  kind?: string;
  stage?: string;
  simulated?: boolean;
};

function asViewer(raw: Raw): Viewer | null {
  if (!raw.verified || typeof raw.sub !== "string" || raw.sub === "") return null;
  if (raw.kind !== "person" && raw.kind !== "key") return null;
  const name = typeof raw.name === "string" && raw.name.trim() !== "" ? raw.name.trim() : "Kullanıcı";
  return {
    sub: raw.sub,
    name: name.slice(0, 120),
    email: typeof raw.email === "string" ? raw.email : "",
    kind: raw.kind,
    stage: raw.stage === "preview" ? "preview" : "production",
    simulated: raw.simulated === true,
  };
}

export async function currentViewer(): Promise<Viewer | null> {
  const identity = (await getIdentity(await headers())) as Raw;
  return asViewer(identity);
}

export async function viewerFromRequest(request: Request): Promise<Viewer | Response> {
  const identity = (await requireIdentity(request)) as Raw | Response;
  if (identity instanceof Response) return identity;
  const viewer = asViewer(identity);
  if (!viewer) {
    return Response.json(
      { error: "Oturum doğrulanamadı." },
      { status: 401, headers: { "cache-control": "private, no-store" } },
    );
  }
  return viewer;
}
