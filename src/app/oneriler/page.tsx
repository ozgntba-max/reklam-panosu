import { Banner } from "@/components/bits";
import { RestoreButton, SuggestionList } from "@/components/suggestions";
import { loadPage } from "@/lib/ads/page-data";

export default async function SuggestionsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const data = await loadPage(await searchParams);
  if (!data) return null;
  return (
    <>
      <h1>Yorumlar ve öneriler</h1>
      <p className="rp-lead">
        Son 30 tam güne ve son 7 günün eğilimine bakılır. Her kart ne olduğunu, nedenini ve beklenen etkiyi söyler.
        «Onayla ve uygula» bir pencere açar. O pencerede «Evet, uygula» demeden reklam değişmez. «Reddet» yalnızca öneriyi gizler.
      </p>
      <Banner notices={data.workspace.notices} />
      {data.hiddenCount > 0 ? (
        <p>
          {data.hiddenCount} öneri gizlendi. <RestoreButton />
        </p>
      ) : null}
      <SuggestionList items={data.suggestions} />
    </>
  );
}
