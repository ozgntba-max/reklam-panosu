import { Banner } from "@/components/bits";
import { ConnectCards, TrackButton } from "@/components/accounts-client";
import { formatMoney } from "@/lib/format";
import { googleReady, metaReady } from "@/lib/ads/secrets";
import { loadPage } from "@/lib/ads/page-data";

const STATUS: Record<string, string> = {
  "meta-ok": "Meta bağlandı. Hesapların aşağıda.",
  "google-ok": "Google Ads bağlandı. Hesapların aşağıda.",
  iptal: "Bağlantı iptal edildi.",
  hata: "Bağlantı tamamlanamadı. Kurulum adımlarını kontrol et.",
  state: "Bağlantı doğrulanamadı. Tekrar dene.",
  koptu: "Bağlantı kaldırıldı. Reklamlarda hiçbir şey değişmedi.",
};

export default async function AccountsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const data = await loadPage(params);
  if (!data) return null;
  const durum = typeof params.durum === "string" ? STATUS[params.durum] : undefined;
  const groups = new Map<string, typeof data.views>();
  for (const account of data.views) {
    const list = groups.get(account.client) ?? [];
    list.push(account);
    groups.set(account.client, list);
  }
  const secrets = data.workspace.secrets;
  return (
    <>
      <h1>Hesaplar</h1>
      <p className="rp-lead">
        Müşteriye göre gruplandı. Takip ettiğin hesaplar özette görünür. Takibi kapatmak reklamı durdurmaz.
      </p>
      {durum ? <p className="rp-banner">{durum}</p> : null}
      <Banner notices={data.workspace.notices} />
      <ConnectCards
        metaReady={metaReady(secrets)}
        googleReady={googleReady(secrets)}
        metaConnected={data.workspace.connections.meta.connected}
        googleConnected={data.workspace.connections.google.connected}
        metaName={data.workspace.connections.meta.name}
        googleName={data.workspace.connections.google.name}
        metaReconnect={data.workspace.connections.meta.needsReconnect}
        googleReconnect={data.workspace.connections.google.needsReconnect}
      />
      {[...groups.entries()].map(([client, accounts]) => (
        <section key={client}>
          <div className="rp-section">
            <h2>{client}</h2>
          </div>
          <div className="rp-stack">
            {accounts.map((account) => (
              <article key={account.id} className="rp-account">
                <div className="rp-row">
                  <div>
                    <strong>{account.name}</strong>
                    <div className="rp-pills">
                      <span className="rp-pill">{account.platformLabel}</span>
                      <span className="rp-pill">{account.currency}</span>
                      <span className={`rp-pill ${account.sample ? "is-sample" : "is-live"}`}>
                        {account.sample ? "Örnek veri" : "Canlı"}
                      </span>
                    </div>
                  </div>
                  <TrackButton accountId={account.id} tracked={account.tracked} />
                </div>
                <p>
                  {account.metricsLoaded
                    ? `Son seçilen aralıkta harcama ${formatMoney(account.metrics.spend, account.currency)}.`
                    : "Takip kapalıyken günlük sayılar yüklenmez."}
                </p>
                {account.tracked ? <a href={`/hesap/${account.id}`}>Hesabı aç</a> : null}
              </article>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}
