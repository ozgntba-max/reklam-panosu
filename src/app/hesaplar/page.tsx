import { Banner } from "@/components/bits";
import { ConnectCards, TrackButton } from "@/components/accounts-client";
import { PlatformSwitch } from "@/components/platform-switch";
import { formatMoney } from "@/lib/format";
import { googleReady, metaReady } from "@/lib/ads/secrets";
import { loadPage } from "@/lib/ads/page-data";
import { parseScope } from "@/lib/ads/scope";
import type { AccountView } from "@/lib/ads/view";
import type { Platform } from "@/lib/ads/types";

const STATUS: Record<string, string> = {
  "meta-ok": "Meta bağlandı. Hesapların aşağıda.",
  "google-ok": "Google Ads bağlandı. Hesapların aşağıda.",
  iptal: "Bağlantı iptal edildi.",
  hata: "Bağlantı tamamlanamadı. Kurulum adımlarını kontrol et.",
  state: "Bağlantı doğrulanamadı. Tekrar dene.",
  koptu: "Bağlantı kaldırıldı. Reklamlarda hiçbir şey değişmedi.",
};

const META_REASON: Record<string, string> = {
  secret: "Meta, uygulama anahtarını kabul etmedi. Kurulum sayfasındaki gizli anahtarı yeniden kaydet.",
  kod: "Meta oturum kodunu kabul etmedi. Meta’yı bağla düğmesine bir kez daha bas.",
  yok: "Meta oturum kodu gelmedi. Meta’yı bağla düğmesine bir kez daha bas.",
  izin: "Meta bu Facebook hesabına reklam izni vermedi. Uygulamanın yöneticisi olan hesapla tekrar dene.",
  oturum: "Oturumun doğrulanamadı. Sayfayı yenileyip Meta’yı yeniden bağla.",
  genel: "Bağlantı tamamlanamadı. Meta’yı bağla düğmesine bir kez daha bas.",
};

function byClient(accounts: AccountView[]): [string, AccountView[]][] {
  const groups = new Map<string, AccountView[]>();
  for (const account of accounts) {
    const list = groups.get(account.client) ?? [];
    list.push(account);
    groups.set(account.client, list);
  }
  return [...groups.entries()];
}

export default async function AccountsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const data = await loadPage(params);
  if (!data) return null;
  const neden = typeof params.neden === "string" ? META_REASON[params.neden] : undefined;
  const durum = params.durum === "hata" && neden ? neden : typeof params.durum === "string" ? STATUS[params.durum] : undefined;
  const scope = parseScope(typeof params.kaynak === "string" ? params.kaynak : undefined);
  const visible = data.views.filter((account) => scope === "all" || account.platform === scope);
  const platforms: Platform[] = scope === "all" ? ["meta", "google"] : [scope];
  const secrets = data.workspace.secrets;
  return (
    <>
      <h1>Hesaplar</h1>
      <p className="rp-lead">
        Meta ve Google ayrı listelenir. Takip ettiğin hesaplar özette, kendi platformunun toplamında görünür. Takibi kapatmak reklamı durdurmaz.
      </p>
      <PlatformSwitch
        path="/hesaplar"
        scope={scope}
        query={durumQuery(params.durum)}
        counts={{
          meta: data.views.filter((account) => account.platform === "meta").length,
          google: data.views.filter((account) => account.platform === "google").length,
        }}
      />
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
        scope={scope}
      />
      {platforms.map((platform) => {
        const accounts = visible.filter((account) => account.platform === platform);
        return (
          <section key={platform} className={`rp-block is-${platform}`}>
            <header className="rp-platform-head">
              <h2>{platform === "meta" ? "Meta" : "Google"}</h2>
              <p>{platform === "meta" ? "Facebook ve Instagram hesapları" : "Google Ads hesapları"} · {accounts.length} hesap</p>
            </header>
            {accounts.length === 0 ? (
              <p className="rp-lead">Bu platformda hesap yok.</p>
            ) : (
              byClient(accounts).map(([client, rows]) => (
                <div key={client}>
                  <div className="rp-section">
                    <h3>{client}</h3>
                  </div>
                  <div className="rp-stack">
                    {rows.map((account) => (
                      <article key={account.id} className={`rp-account is-${account.platform}`}>
                        <div className="rp-row">
                          <div>
                            <strong>{account.name}</strong>
                            <div className="rp-pills">
                              <span className={`rp-pill is-${account.platform}`}>{account.platformLabel}</span>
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
                </div>
              ))
            )}
          </section>
        );
      })}
    </>
  );
}

function durumQuery(value: string | string[] | undefined): Record<string, string | undefined> {
  return typeof value === "string" && value !== "" ? { durum: value } : {};
}
