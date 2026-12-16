"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { PlatformScope } from "@/lib/ads/scope";

const ALLOWED = new Set(["www.facebook.com", "facebook.com", "accounts.google.com"]);

export function ConnectCards({
  metaReady,
  googleReady,
  metaConnected,
  googleConnected,
  metaName,
  googleName,
  metaReconnect,
  googleReconnect,
  scope = "all",
}: {
  metaReady: boolean;
  googleReady: boolean;
  metaConnected: boolean;
  googleConnected: boolean;
  metaName: string | null;
  googleName: string | null;
  metaReconnect: boolean;
  googleReconnect: boolean;
  scope?: PlatformScope;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [drop, setDrop] = useState<"meta" | "google" | null>(null);

  async function start(path: string, key: string) {
    setPending(key);
    setError(null);
    try {
      const response = await fetch(path, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{}",
      });
      const data = (await response.json()) as { url?: string; error?: string };
      if (!response.ok || !data.url) {
        setError(data.error ?? "Bağlantı başlatılamadı.");
        setPending(null);
        return;
      }
      const url = new URL(data.url);
      if (!ALLOWED.has(url.hostname)) {
        setError("Adres doğrulanamadı.");
        setPending(null);
        return;
      }
      window.location.href = url.toString();
    } catch {
      setError("Bağlantı başlatılamadı.");
      setPending(null);
    }
  }

  async function disconnect(platform: "meta" | "google") {
    setPending(platform);
    setError(null);
    const response = await fetch("/api/oauth/disconnect", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ platform, confirmed: true }),
    });
    if (!response.ok) {
      const data = (await response.json()) as { error?: string };
      setError(data.error ?? "Kaldırılamadı.");
      setPending(null);
      return;
    }
    setDrop(null);
    router.push("/hesaplar?durum=koptu");
    router.refresh();
  }

  return (
    <div className="rp-accounts">
      {scope === "google" ? null : (
      <article className="rp-card is-meta" style={{ padding: 16 }}>
        <div className="rp-row">
          <h2>Meta</h2>
          <span className={`rp-pill ${metaConnected ? "is-live" : "is-sample"}`}>
            {metaConnected ? metaName || "Bağlı" : "Bağlı değil"}
          </span>
        </div>
        <p>Facebook ve Instagram reklam hesapları.</p>
        {metaReconnect ? <p className="rp-error">Bağlantının süresi dolmuş. Yeniden bağla.</p> : null}
        {metaReady ? (
          <div className="rp-actions">
            <button type="button" className="rp-btn primary" disabled={pending === "meta"} onClick={() => start("/api/oauth/meta/start", "meta")}>
              {metaConnected ? "Yeniden bağla" : "Meta'yı bağla"}
            </button>
            {metaConnected ? (
              <button type="button" className="rp-btn ghost" onClick={() => setDrop("meta")}>Bağlantıyı kaldır</button>
            ) : null}
          </div>
        ) : (
          <p><a href="/kurulum">Önce kurulum gerekli.</a> O zamana kadar Meta hesapları örnek veri.</p>
        )}
      </article>
      )}
      {scope === "meta" ? null : (
      <article className="rp-card is-google" style={{ padding: 16 }}>
        <div className="rp-row">
          <h2>Google Ads</h2>
          <span className={`rp-pill ${googleConnected ? "is-live" : "is-sample"}`}>
            {googleConnected ? googleName || "Bağlı" : "Bağlı değil"}
          </span>
        </div>
        <p>Yönetici hesap üzerinden alt hesaplar. Örnek listedeki yönetici: Özgün Firmalar, 336-294-0425.</p>
        {googleReconnect ? <p className="rp-error">Bağlantının süresi dolmuş. Yeniden bağla.</p> : null}
        {googleReady ? (
          <div className="rp-actions">
            <button type="button" className="rp-btn primary" disabled={pending === "google"} onClick={() => start("/api/oauth/google/start", "google")}>
              {googleConnected ? "Yeniden bağla" : "Google'ı bağla"}
            </button>
            {googleConnected ? (
              <button type="button" className="rp-btn ghost" onClick={() => setDrop("google")}>Bağlantıyı kaldır</button>
            ) : null}
          </div>
        ) : (
          <p><a href="/kurulum">Önce kurulum gerekli.</a> O zamana kadar Google hesapları örnek veri.</p>
        )}
      </article>
      )}
      {error ? <p className="rp-error">{error}</p> : null}
      {drop ? (
        <article className="rp-card" style={{ padding: 16 }}>
          <h3>{drop === "meta" ? "Meta" : "Google"} bağlantısını kaldırayım mı?</h3>
          <p>Reklamlarda hiçbir şey değişmez. Panel bu tarafı yine örnek veriyle gösterir.</p>
          <div className="rp-actions">
            <button type="button" className="rp-btn ghost" onClick={() => setDrop(null)}>Vazgeç</button>
            <button type="button" className="rp-btn danger" disabled={pending === drop} onClick={() => disconnect(drop)}>
              Evet, kaldır
            </button>
          </div>
        </article>
      ) : null}
    </div>
  );
}

export function TrackButton({ accountId, tracked }: { accountId: string; tracked: boolean }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  return (
    <button
      type="button"
      className={`rp-btn ${tracked ? "" : "primary"}`}
      disabled={pending}
      onClick={async () => {
        setPending(true);
        await fetch("/api/tracking", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ accountId, tracked: !tracked }),
        });
        router.refresh();
        setPending(false);
      }}
    >
      {pending ? "Kaydediliyor…" : tracked ? "Takipte" : "Takip et"}
    </button>
  );
}
