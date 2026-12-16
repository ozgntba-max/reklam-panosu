"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { suggestionPreview } from "@/lib/ads/present";
import type { SuggestionView } from "@/lib/ads/view";
import { ConfirmDialog } from "./confirm-dialog";

const FILTERS = [
  { id: "all", label: "Tümü" },
  { id: "bad", label: "Sorunlar" },
  { id: "good", label: "İyi gidenler" },
] as const;

export function SuggestionList({ items, empty = "Bu aralıkta bekleyen öneri yok. Hesaplar sakin görünüyor." }: { items: SuggestionView[]; empty?: string }) {
  const router = useRouter();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["id"]>("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const visible = useMemo(
    () => items.filter((item) => (filter === "all" ? true : filter === "good" ? item.tone === "good" : item.tone !== "good")),
    [items, filter],
  );
  const groups = new Map<string, SuggestionView[]>();
  for (const item of visible) {
    const list = groups.get(item.client) ?? [];
    list.push(item);
    groups.set(item.client, list);
  }
  const open = items.find((item) => item.id === openId) ?? null;

  async function reject(id: string) {
    setBusy(id);
    setError(null);
    try {
      const response = await fetch("/api/suggestions/reject", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ suggestionId: id }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(data.error ?? "Reddedilemedi.");
        setBusy(null);
        return;
      }
      router.refresh();
    } catch {
      setError("Bağlantı koptu. Tekrar dene.");
      setBusy(null);
    }
  }

  if (items.length === 0) {
    return <p className="rp-lead">{empty}</p>;
  }

  return (
    <div>
      <div className="rp-filters">
        {FILTERS.map((item) => (
          <button key={item.id} type="button" className={`rp-btn ${filter === item.id ? "primary" : ""}`} onClick={() => setFilter(item.id)}>
            {item.label}
          </button>
        ))}
      </div>
      {error ? <p className="rp-error">{error}</p> : null}
      {[...groups.entries()].map(([client, rows]) => (
        <section key={client}>
          <div className="rp-section">
            <h2>{client}</h2>
          </div>
          <div className="rp-stack">
            {rows.map((item) => (
              <article key={item.id} className={`rp-suggest is-${item.tone}`}>
                <div className="rp-pills">
                  <span className={`rp-pill ${item.sample ? "is-sample" : "is-live"}`}>{item.sample ? "Örnek veri" : "Canlı"}</span>
                  <span className={`rp-pill is-${item.platform}`}>{item.platformLabel}</span>
                  <span className="rp-pill">{item.accountName}</span>
                </div>
                <h3>{item.title}</h3>
                <p>{item.why}</p>
                <p><strong>Ne değişir: </strong>{item.effect}</p>
                <p className="rp-lead">
                  {item.entityLabel}: {item.entityName}
                  {item.context && item.context !== item.accountName ? ` · ${item.context}` : ""}
                  {" · "}
                  {item.beforeLabel} → {item.afterLabel}
                </p>
                <div className="rp-actions">
                  <button type="button" className="rp-btn primary" onClick={() => setOpenId(item.id)}>
                    Onayla ve uygula
                  </button>
                  <button type="button" className="rp-btn ghost" disabled={busy === item.id} onClick={() => reject(item.id)}>
                    {busy === item.id ? "Kaydediliyor…" : "Reddet"}
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>
      ))}
      {open ? <ConfirmDialog preview={suggestionPreview(open)} onClose={() => setOpenId(null)} /> : null}
    </div>
  );
}

export function RestoreButton() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  return (
    <button
      type="button"
      className="rp-btn ghost"
      disabled={pending}
      onClick={async () => {
        setPending(true);
        await fetch("/api/suggestions/restore", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: "{}",
        });
        router.refresh();
        setPending(false);
      }}
    >
      Gizlenen önerileri geri getir
    </button>
  );
}
