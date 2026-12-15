"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { ChangePreview } from "@/lib/ads/view";

export function ConfirmDialog({ preview, onClose }: { preview: ChangePreview; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    const node = dialog.current;
    if (!node || node.open) return;
    node.showModal();
  }, []);

  function close() {
    dialog.current?.close();
  }

  async function apply() {
    setPending(true);
    setError(null);
    try {
      const response = await fetch("/api/actions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...preview.payload, confirmed: true }),
      });
      const data = (await response.json()) as { error?: string; message?: string };
      if (!response.ok) {
        setError(data.error ?? "Uygulanamadı.");
        setPending(false);
        return;
      }
      close();
      router.refresh();
    } catch {
      setError("Bağlantı koptu. Tekrar dene.");
      setPending(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      className="rp-dialog"
      onClose={onClose}
      aria-labelledby="onay-baslik"
    >
      <div className="rp-dialog-body">
        <h3 id="onay-baslik">Bunu uygulayayım mı?</h3>
        <p>Aşağıdaki değişiklik, onaylarsan yapılır. Vazgeç dersen hiçbir şey değişmez.</p>
        <dl className="rp-lines">
          <div><dt>Hesap</dt><dd>{preview.accountName}</dd></div>
          <div><dt>Platform</dt><dd>{preview.platformLabel}</dd></div>
          <div><dt>{preview.entityLabel}</dt><dd>{preview.entityName}</dd></div>
          {preview.extra ? <div><dt>Yer</dt><dd>{preview.extra}</dd></div> : null}
          <div><dt>İşlem</dt><dd>{preview.actionLabel}</dd></div>
          <div><dt>Önce</dt><dd>{preview.beforeLabel}</dd></div>
          <div><dt>Sonra</dt><dd>{preview.afterLabel}</dd></div>
        </dl>
        <p className="rp-note">{preview.note}</p>
        {error ? <p className="rp-error">{error}</p> : null}
        <div className="rp-dialog-actions">
          <button type="button" className="rp-btn ghost" onClick={close} disabled={pending}>Vazgeç</button>
          <button type="button" className="rp-btn primary" onClick={apply} disabled={pending}>
            {pending ? "Uygulanıyor…" : "Evet, uygula"}
          </button>
        </div>
      </div>
    </dialog>
  );
}
