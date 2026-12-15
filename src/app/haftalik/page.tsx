import { Banner } from "@/components/bits";
import { CopyButton } from "@/components/copy-button";
import { loadPage } from "@/lib/ads/page-data";

export default async function WeeklyPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const data = await loadPage(params);
  if (!data) return null;
  const selected = typeof params.hesap === "string" ? params.hesap : data.weekly[0]?.accountId;
  const report = data.weekly.find((item) => item.accountId === selected) ?? data.weekly[0];
  return (
    <>
      <h1>Haftalık özet</h1>
      <p className="rp-lead">
        Her hesap için son 7 gün, önceki 7 günün yanında. Bunu daha sonra e-posta ile de gönderebiliriz. Şimdilik buradan okuyup kopyalayabilirsin.
      </p>
      <Banner notices={data.workspace.notices} />
      {data.weekly.length === 0 ? (
        <p className="rp-lead">Takip edilen hesap yok.</p>
      ) : (
        <>
          <div className="rp-chips">
            {data.weekly.map((item) => (
              <a key={item.accountId} className={item.accountId === report?.accountId ? "is-on" : ""} href={`/haftalik?hesap=${item.accountId}`}>
                {item.title}
              </a>
            ))}
          </div>
          {report ? (
            <article className="rp-card" style={{ padding: 18, marginTop: 16 }}>
              <div className="rp-row">
                <h2>{report.title}</h2>
                <span className={`rp-pill ${report.sample ? "is-sample" : "is-live"}`}>{report.sample ? "Örnek veri" : "Canlı"}</span>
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
