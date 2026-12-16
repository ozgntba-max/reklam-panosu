import Link from "next/link";
import { AccountCards, Banner, DateBar, Glossary, Kpis, SpendChart } from "@/components/bits";
import { PlatformSwitch } from "@/components/platform-switch";
import { rangeParams } from "@/lib/dates";
import { loadPage } from "@/lib/ads/page-data";
import { groupByPlatform } from "@/lib/ads/present";
import { parseScope } from "@/lib/ads/scope";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const data = await loadPage(params);
  if (!data) return null;
  const scope = parseScope(typeof params.kaynak === "string" ? params.kaynak : undefined);
  const blocks = groupByPlatform(data.views, data.range, scope).filter((block) => block.groups.length > 0);
  const suggestions = data.suggestions.filter((item) => scope === "all" || item.platform === scope);
  const tracked = data.views.filter((account) => account.tracked && account.metricsLoaded);
  const suggestionHref = scope === "all" ? "/oneriler" : `/oneriler?kaynak=${scope}`;
  const weeklyHref = scope === "all" ? "/haftalik" : `/haftalik?kaynak=${scope}`;
  return (
    <>
      <h1>Özet</h1>
      <p className="rp-lead">
        Seçtiğin aralıktaki harcama ve sonuçlar. Meta ile Google ayrı toplanır, para birimleri de ayrı durur. Değişiklik ancak sen onay penceresinde evet dersen yapılır.
      </p>
      <PlatformSwitch
        path="/"
        scope={scope}
        query={rangeParams(data.range)}
        counts={{
          meta: tracked.filter((account) => account.platform === "meta").length,
          google: tracked.filter((account) => account.platform === "google").length,
        }}
      />
      <DateBar path="/" range={data.range} kaynak={scope} />
      <Banner notices={data.workspace.notices} />
      {suggestions.length > 0 ? (
        <p className="rp-banner">
          <Link href={suggestionHref}>{suggestions.length} yorum onayını bekliyor.</Link>
        </p>
      ) : null}
      {blocks.length === 0 ? (
        <p className="rp-lead">
          {scope === "all"
            ? "Takip edilen hesap yok. Hesaplar sayfasından en az bir hesap seç."
            : "Bu platformda takip edilen hesap yok."}
        </p>
      ) : (
        blocks.map((block) => (
          <section key={block.platform} className={`rp-block is-${block.platform}`}>
            <header className="rp-platform-head">
              <h2>{block.platformLabel}</h2>
              <p>{block.platform === "meta" ? "Facebook ve Instagram" : "Google Ads"}</p>
            </header>
            {block.groups.map((group) => (
              <div key={group.currency}>
                <div className="rp-section">
                  <div>
                    <h3>{block.platformLabel} · {group.currency} toplamı</h3>
                    <p>{group.accounts.length} hesap · {data.range.label}</p>
                  </div>
                  <Link href={weeklyHref}>Haftalık özete git</Link>
                </div>
                <Kpis metrics={group.metrics} previous={group.previous} currency={group.currency} />
                <SpendChart series={group.series} currency={group.currency} platform={block.platform} />
                <AccountCards accounts={group.accounts} range={data.range} path="/" kaynak={scope} />
              </div>
            ))}
          </section>
        ))
      )}
      <Glossary />
    </>
  );
}
