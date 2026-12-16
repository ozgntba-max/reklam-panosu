import { Banner } from "@/components/bits";
import { PlatformSwitch } from "@/components/platform-switch";
import { RestoreButton, SuggestionList } from "@/components/suggestions";
import { loadPage } from "@/lib/ads/page-data";
import { parseScope } from "@/lib/ads/scope";
import type { Platform } from "@/lib/ads/types";
import type { SuggestionView } from "@/lib/ads/view";

export default async function SuggestionsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const data = await loadPage(params);
  if (!data) return null;
  const scope = parseScope(typeof params.kaynak === "string" ? params.kaynak : undefined);
  const visible = data.suggestions.filter((item) => scope === "all" || item.platform === scope);
  const platforms: Platform[] = scope === "all" ? ["meta", "google"] : [scope];
  return (
    <>
      <h1>Yorumlar ve öneriler</h1>
      <p className="rp-lead">
        Son 30 tam güne ve son 7 günün eğilimine bakılır. Meta ve Google ayrı durur. Her kart ne olduğunu, nedenini ve beklenen etkiyi söyler.
        «Onayla ve uygula» bir pencere açar. O pencerede «Evet, uygula» demeden reklam değişmez. «Reddet» yalnızca öneriyi gizler.
      </p>
      <PlatformSwitch
        path="/oneriler"
        scope={scope}
        counts={{
          meta: data.suggestions.filter((item) => item.platform === "meta").length,
          google: data.suggestions.filter((item) => item.platform === "google").length,
        }}
      />
      <Banner notices={data.workspace.notices} />
      {data.hiddenCount > 0 ? (
        <p>
          {data.hiddenCount} öneri gizlendi. <RestoreButton />
        </p>
      ) : null}
      {platforms.map((platform) => (
        <PlatformSuggestions key={platform} platform={platform} items={visible.filter((item) => item.platform === platform)} />
      ))}
    </>
  );
}

function PlatformSuggestions({ platform, items }: { platform: Platform; items: SuggestionView[] }) {
  return (
    <section className={`rp-block is-${platform}`}>
      <header className="rp-platform-head">
        <h2>{platform === "meta" ? "Meta" : "Google"}</h2>
        <p>{items.length === 0 ? "Bekleyen öneri yok." : `${items.length} öneri onayını bekliyor.`}</p>
      </header>
      <SuggestionList items={items} empty="Bu platformda bekleyen öneri yok." />
    </section>
  );
}
