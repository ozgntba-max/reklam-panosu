import Link from "next/link";
import { notFound } from "next/navigation";
import { Banner, DateBar, Glossary, Kpis, SpendChart } from "@/components/bits";
import { SuggestionList } from "@/components/suggestions";
import { CampaignTree } from "@/components/tree";
import { loadPage } from "@/lib/ads/page-data";

export default async function AccountPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const data = await loadPage(await searchParams);
  if (!data) return null;
  const account = data.views.find((item) => item.id === id);
  if (!account) notFound();
  const suggestions = data.suggestions.filter((item) => item.accountId === account.id);
  return (
    <>
      <p><Link href={`/hesaplar?kaynak=${account.platform}`}>Hesaplara dön</Link></p>
      <p className={`rp-platform-tag is-${account.platform}`}>{account.platform === "meta" ? "Meta · Facebook ve Instagram" : "Google · Google Ads"}</p>
      <h1>{account.name}</h1>
      <p className="rp-lead">
        {account.client} · {account.platformLabel} · {account.currency}
        {account.sample ? " · Örnek veri" : " · Canlı"}
      </p>
      <DateBar path={`/hesap/${account.id}`} range={data.range} />
      <Banner notices={data.workspace.notices.filter((notice) => notice.tone !== "sample" || account.sample)} />
      {account.sample ? <p className="rp-banner is-sample"><strong>Örnek veri · </strong>Bu hesabın rakamları gerçek değil.</p> : null}
      <p className="rp-comment">{account.comment}</p>
      {account.tracked && account.metricsLoaded ? (
        <>
          <Kpis metrics={account.metrics} previous={account.previous} currency={account.currency} />
          <SpendChart series={account.series} currency={account.currency} platform={account.platform} />
          <div className="rp-section">
            <h2>Kampanyalar</h2>
          </div>
          <p className="rp-lead">Satırı açınca reklam seti ya da reklam grubu, onun altında reklamlar gelir. Duraklatma ve bütçe için önce onay penceresi açılır.</p>
          <CampaignTree account={account} />
        </>
      ) : (
        <p className="rp-lead">Bu hesap takipte değil. Hesaplar sayfasından takibi aç.</p>
      )}
      <div className="rp-section">
        <h2>Yorumlar</h2>
      </div>
      <SuggestionList items={suggestions} />
      <Glossary />
    </>
  );
}
