import { Banner } from "@/components/bits";
import { CopyButton } from "@/components/copy-button";
import { PlatformSwitch } from "@/components/platform-switch";
import { formatMoney, formatNumber } from "@/lib/format";
import { platformLabel } from "@/lib/ads/labels";
import { loadPage } from "@/lib/ads/page-data";
import { parseScope } from "@/lib/ads/scope";
import { weeklyPlatformWeeks } from "@/lib/ads/summary";
import type { Platform } from "@/lib/ads/types";

export default async function WeeklyPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const data = await loadPage(params);
  if (!data) return null;
  const scope = parseScope(typeof params.kaynak === "string" ? params.kaynak : undefined);
  const weekly = data.weekly.filter((item) => scope === "all" || item.platform === scope);
  const selected = typeof params.hesap === "string" ? params.hesap : weekly[0]?.accountId;
  const report = weekly.find((item) => item.accountId === selected) ?? weekly[0];
  const totals = weeklyPlatformWeeks(data.workspace.accounts, data.workspace.today, scope);
  const platforms: Platform[] = scope === "all" ? ["meta", "google"] : [scope];
  return (
    <>
      <h1>Haftalık özet</h1>
      <p className="rp-lead">
        Son 7 gün, önceki 7 günün yanında. Meta ve Google toplamları ayrı. Bunu daha sonra e-posta ile de gönderebiliriz. Şimdilik buradan okuyup kopyalayabilirsin.
      </p>
      <PlatformSwitch
        path="/haftalik"
        scope={scope}
        counts={{
          meta: data.weekly.filter((item) => item.platform === "meta").length,
          google: data.weekly.filter((item) => item.platform === "google").length,
        }}
      />
      <Banner notices={data.workspace.notices} />
      {weekly.length === 0 ? (
        <p className="rp-lead">{scope === "all" ? "Takip edilen hesap yok." : "Bu platformda takip edilen hesap yok."}</p>
      ) : (
        <>
          <div className="rp-totals">
            {totals.map((total) => (
              <article key={`${total.platform}-${total.currency}`} className={`rp-card rp-total is-${total.platform}`}>
                <span className={`rp-pill is-${total.platform}`}>{platformLabel(total.platform)}</span>
                <strong>{formatMoney(total.spend, total.currency)}</strong>
                <small>
                  {total.currency} · son 7 gün · {total.accounts} hesap · {formatNumber(total.clicks)} tıklama
                  {total.sample === true ? " · Örnek veri" : total.sample === false ? " · Canlı" : ""}
                </small>
              </article>
            ))}
          </div>
          {platforms.map((platform) => {
            const items = weekly.filter((item) => item.platform === platform);
            if (items.length === 0) return null;
            return (
              <section key={platform} className={`rp-block is-${platform}`}>
                <header className="rp-platform-head">
                  <h2>{platformLabel(platform)}</h2>
                  <p>{items.length} hesap</p>
                </header>
                <div className="rp-chips">
                  {items.map((item) => (
                    <a key={item.accountId} className={item.accountId === report?.accountId ? "is-on" : ""} href={weeklyHref(item.accountId, scope)}>
                      {item.title}
                    </a>
                  ))}
                </div>
              </section>
            );
          })}
          {report ? (
            <article className={`rp-card is-${report.platform}`} style={{ padding: 18, marginTop: 16 }}>
              <div className="rp-row">
                <h2>{report.title}</h2>
                <span className="rp-pills">
                  <span className={`rp-pill is-${report.platform}`}>{platformLabel(report.platform)}</span>
                  <span className={`rp-pill ${report.sample ? "is-sample" : "is-live"}`}>{report.sample ? "Örnek veri" : "Canlı"}</span>
                </span>
              </div>
              {report.paragraphs.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
              <table className="rp-table">
                <thead>
                  <tr>
                    <th>Ölçü</th>
                    <th>Son 7 gün</th>
                    <th>Önceki 7 gün</th>
                    <th>Fark</th>
                  </tr>
                </thead>
                <tbody>
                  {report.rows.map((row) => (
                    <tr key={row.label}>
                      <td>{row.label}</td>
                      <td>{row.current}</td>
                      <td>{row.previous}</td>
                      <td>{row.delta ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <CopyButton text={report.copyText} />
            </article>
          ) : null}
        </>
      )}
    </>
  );
}

function weeklyHref(accountId: string, scope: ReturnType<typeof parseScope>): string {
  const params = new URLSearchParams({ hesap: accountId });
  if (scope !== "all") params.set("kaynak", scope);
  return `/haftalik?${params.toString()}`;
}
