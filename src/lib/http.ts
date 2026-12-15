import "server-only";

export function json(data: unknown, status = 200): Response {
  return Response.json(data, {
    status,
    headers: { "cache-control": "private, no-store" },
  });
}

/** State-changing routes only accept the app's own pages. */
export function csrfBlock(request: Request): Response | null {
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return null;
  const site = request.headers.get("sec-fetch-site");
  if (site === "same-origin" || site === "none") return null;
  if (site) return json({ error: "Bu işlem yalnızca panelin içinden yapılabilir." }, 403);
  const origin = request.headers.get("origin");
  if (!origin || origin === "null") {
    return json({ error: "Bu işlem yalnızca panelin içinden yapılabilir." }, 403);
  }
  return null;
}

export async function readJson(
  request: Request,
): Promise<{ ok: true; value: unknown } | { ok: false; response: Response }> {
  let text = "";
  try {
    text = await request.text();
  } catch {
    return { ok: false, response: json({ error: "İstek okunamadı." }, 400) };
  }
  if (text.length > 20_000) return { ok: false, response: json({ error: "İstek çok büyük." }, 413) };
  try {
    return { ok: true, value: JSON.parse(text) as unknown };
  } catch {
    return { ok: false, response: json({ error: "İstek okunamadı." }, 400) };
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function safeOrigin(value: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (url.username || url.password) return null;
    return url.origin;
  } catch {
    return null;
  }
}
