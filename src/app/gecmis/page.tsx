import { formatWhen } from "@/lib/format";
import { currentViewer } from "@/lib/viewer";
import { listLog } from "@/lib/ads/store";

const RESULT: Record<string, string> = {
  applied: "Uygulandı",
  rejected: "Reddedildi",
  failed: "Uygulanamadı",
};

export default async function HistoryPage() {
  const viewer = await currentViewer();
  if (!viewer) return null;
  const rows = await listLog(viewer);
  return (
    <>
      <h1>Geçmiş</h1>
      <p className="rp-lead">Kim, neyi, ne zaman değiştirdi. Önceki ve sonraki değer yan yana. Örnek veri canlı hesaba gitmez.</p>
      {rows.length === 0 ? (
        <p className="rp-lead">Henüz bir işlem yok. Bir öneriyi onaylar ya da bir kampanyayı duraklatırsan burada görünür.</p>
      ) : (
        <div className="rp-history">
          {rows.map((row) => (
            <article key={row.id} className="rp-card">
              <div className="rp-row">
                <strong>{row.action}</strong>
                <span className="rp-pills">
                  <span className={`rp-pill ${row.result === "failed" ? "is-bad" : row.result === "applied" ? "is-good" : ""}`}>
                    {RESULT[row.result] ?? row.result}
                  </span>
                  <span className={`rp-pill ${row.mode === "Örnek" ? "is-sample" : "is-live"}`}>{row.mode}</span>
                </span>
              </div>
              <p>
                {row.account_name} · {row.entity_type} · {row.entity_name}
              </p>
              <p>
                {row.before_value} → {row.after_value}
              </p>
              <p className="rp-lead">
                {row.viewer_name} · {formatWhen(row.created_at)} · {row.platform === "meta" ? "Meta" : row.platform === "google" ? "Google" : row.platform}
              </p>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
