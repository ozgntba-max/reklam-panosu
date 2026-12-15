import Link from "next/link";
import { AccountCards, Banner, DateBar, Glossary, Kpis, SpendChart } from "@/components/bits";
import { loadPage } from "@/lib/ads/page-data";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const data = await loadPage(await searchParams);
  if (!data) return null;
  return (
    <>
      <h1>Özet</h1>
      <p className="rp-lead">
        Seçtiğin aralıktaki harcama ve sonuçlar. Para birimleri ayrı durur. Değişiklik ancak sen onay penceresinde evet dersen yapılır.
      </p>
      <DateBar path="/" range={data.range} />
      <Banner notices={data.workspace.notices} />
      {data.suggestions.length > 0 ? (
        <p className="rp-banner">
          <Link href="/oneriler">{data.suggestions.length} yorum onayını bekliyor.</Link>
        </p>
      ) : null}
      {data.groups.length === 0 ? (
        <p className="rp-lead">Takip edilen hesap yok. Hesaplar sayfasından en az bir hesap seç.</p>
      ) : (
        data.groups.map((group) => (
          <section key={group.currency}>
            <div className="rp-section">
              <div>
                <h2>{group.currency === "TRY" ? "Tüm TRY hesaplar" : `${group.currency} hesaplar`}</h2>
                <p>{group.accounts.length} hesap · {data.range.label}</p>
              </div>
              <Link href="/haftalik">Haftalık özete git</Link>
            </div>
            <Kpis metrics={group.metrics} previous={group.previous} currency={group.currency} />
            <SpendChart series={group.series} currency={group.currency} />
            <AccountCards accounts={group.accounts} range={data.range} path="/" />
          </section>
        ))
      )}
      <Glossary />
    </>
  );
}
