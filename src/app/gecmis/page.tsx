import { PlatformSwitch } from "@/components/platform-switch";
import { formatWhen } from "@/lib/format";
import { listLog } from "@/lib/ads/store";
import { parseScope } from "@/lib/ads/scope";
import { currentViewer } from "@/lib/viewer";

const RESULT: Record<string, string> = {
  applied: "Uygulandı",
  rejected: "Reddedildi",
  failed: "Uygulanamadı",
};

function platformName(platform: string): string {
  if (platform === "meta") return "Meta";
  if (platform === "google") return "Google";
  return platform;
}

export default async function HistoryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const viewer = await currentViewer();
  if (!viewer) return null;
  const scope = parseScope(typeof params.kaynak === "string" ? params.kaynak : undefined);
  const rows = await listLog(viewer);
  const metaCount = rows.filter((row) => row.platform === "meta").length;
  const googleCount = rows.filter((row) => row.platform === "google").length;
  const visible = rows.filter((row) => scope === "all" || row.platform === scope);
  const sections = scope === "all" ? (["meta", "google"] as const) : ([scope] as const);
  return (
    <>
      <h1>Geçmiş</h1>
      <p className="rp-lead">Kim, neyi, ne zaman değiştirdi. Meta ve Google ayrı listelenir. Önceki ve sonraki değer yan yana. Örnek veri canlı hesaba gitmez.</p>
      <PlatformSwitch path="/gecmis" scope={scope} counts={{ meta: metaCount, google: googleCount }} />
      {rows.length === 0 ? (
        <p className="rp-lead">Henüz bir işlem yok. Bir öneriyi onaylar ya da bir kampanyayı duraklatırsan burada görünür.</p>
      ) : (
        sections.map((platform) => {
          const items = visible.filter((row) => row.platform === platform);
          return (
            <section key={platform} className={`rp-block is-${platform}`}>
              <header className="rp-platform-head">
                <h2>{platformName(platform)}</h2>
                <p>{items.length === 0 ? "Bu platformda henüz işlem yok." : `${items.length} işlem`}</p>
              </header>
              {items.length === 0 ? null : (
                <div className="rp-history">
                  {items.map((row) => (
                    <article key={row.id} className={`rp-card is-${platform}`}>
                      <div className="rp-row">
                        <strong>{row.action}</strong>
                        <span className="rp-pills">
                          <span className={`rp-pill is-${platform}`}>{platformName(row.platform)}</span>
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
                        {row.viewer_name} · {formatWhen(row.created_at)}
                      </p>
                    </article>
                  ))}
                </div>
              )}
            </section>
          );
        })
      )}
    </>
  );
}
