import type { PlatformScope } from "@/lib/ads/scope";

const OPTIONS: { id: PlatformScope; label: string; hint: string }[] = [
  { id: "all", label: "Tümü", hint: "Meta ve Google ayrı ayrı" },
  { id: "meta", label: "Meta", hint: "Facebook ve Instagram" },
  { id: "google", label: "Google", hint: "Google Ads" },
];

export function PlatformSwitch({
  path,
  scope,
  query,
  counts,
}: {
  path: string;
  scope: PlatformScope;
  query?: Record<string, string | undefined>;
  counts?: { meta: number; google: number };
}) {
  return (
    <nav className="rp-platforms" aria-label="Platform">
      {OPTIONS.map((option) => {
        const params = new URLSearchParams();
        for (const [key, value] of Object.entries(query ?? {})) {
          if (value) params.set(key, value);
        }
        if (option.id !== "all") params.set("kaynak", option.id);
        const href = params.size > 0 ? `${path}?${params.toString()}` : path;
        const count = counts ? (option.id === "all" ? counts.meta + counts.google : counts[option.id]) : null;
        return (
          <a
            key={option.id}
            href={href}
            className={`is-${option.id}${scope === option.id ? " is-on" : ""}`}
            aria-current={scope === option.id ? "page" : undefined}
          >
            <strong>{option.label}</strong>
            <small>{option.hint}{count == null ? "" : ` · ${count}`}</small>
          </a>
        );
      })}
    </nav>
  );
}
