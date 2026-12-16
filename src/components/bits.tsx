import Link from "next/link";
import { withRange, type ResolvedRange } from "@/lib/dates";
import { deltaLabel, formatDay, formatMoney, formatNumber, formatPercent, formatRoas, formatUnitMoney } from "@/lib/format";
import type { PlatformScope } from "@/lib/ads/scope";
import type { Platform } from "@/lib/ads/types";
import type { AccountView, MetricView, SeriesPoint } from "@/lib/ads/view";
import type { Notice } from "@/lib/ads/workspace";

export function Banner({ notices }: { notices: Notice[] }) {
  if (notices.length === 0) return null;
  return (
    <div>
      {notices.map((notice) => (
        <p key={notice.text} className={`rp-banner ${notice.tone === "bad" ? "is-bad" : notice.tone === "sample" ? "is-sample" : ""}`}>
          {notice.tone === "sample" ? <strong>Örnek veri · </strong> : null}
          {notice.text}
        </p>
      ))}
    </div>
  );
}

export function DateBar({ path, range, kaynak }: { path: string; range: ResolvedRange; kaynak?: PlatformScope }) {
  const keep = kaynak && kaynak !== "all" ? { kaynak } : undefined;
  return (
    <div className="rp-dates">
      <div className="rp-chips" role="navigation" aria-label="Tarih aralığı">
        <a className={range.key === "7" ? "is-on" : ""} href={withRange(path, range, { range: "7" }, keep)}>Son 7 gün</a>
        <a className={range.key === "30" ? "is-on" : ""} href={withRange(path, range, { range: "30" }, keep)}>Son 30 gün</a>
        <a className={range.compare ? "is-on" : ""} href={withRange(path, range, { compare: !range.compare }, keep)}>
          {range.compare ? "Karşılaştırma açık" : "Önceki dönemle karşılaştır"}
        </a>
      </div>
      <form key={`${range.from}-${range.to}-${range.compare}-${kaynak ?? "all"}`} className="rp-custom" action={path}>
        <input type="hidden" name="range" value="custom" />
        {keep ? <input type="hidden" name="kaynak" value={keep.kaynak} /> : null}
        {range.compare ? null : <input type="hidden" name="compare" value="0" />}
        <label>
          Başlangıç
          <input type="date" name="from" defaultValue={range.from} required />
        </label>
        <label>
          Bitiş
          <input type="date" name="to" defaultValue={range.to} required />
        </label>
        <button type="submit">Göster</button>
      </form>
      {range.warning ? <p className="rp-warnline">{range.warning}</p> : null}
    </div>
  );
}

function Delta({
  current,
  previous,
  tone,
}: {
  current: number;
  previous: number | null;
  tone: "up" | "down" | "neutral";
}) {
  if (previous == null) return null;
  const label = deltaLabel(current, previous);
  if (!label) return null;
  const rising = label.startsWith("+") || label === "yeni";
  const mood = tone === "neutral" ? "" : tone === "up" ? (rising ? "is-good" : "is-bad") : rising ? "is-bad" : "is-good";
  return <em className={mood}>{label}</em>;
}

function Results({ metrics }: { metrics: MetricView }) {
  if (metrics.resultBreakdown.length === 0) return <strong className="rp-num">—</strong>;
  if (metrics.resultBreakdown.length === 1) {
    const row = metrics.resultBreakdown[0];
    return (
      <>
        <strong className="rp-num">{formatNumber(row.results)}</strong>
        <small>{row.label}</small>
      </>
    );
  }
  return (
    <ul className="rp-mix">
      {metrics.resultBreakdown.map((row) => (
        <li key={row.label}>
          <b>{formatNumber(row.results)}</b> {row.label}
        </li>
      ))}
    </ul>
  );
}

export function Kpis({
  metrics,
  previous,
  currency,
}: {
  metrics: MetricView;
  previous: MetricView | null;
  currency: string;
}) {
  const cards: {
    label: string;
    value: string;
    extra?: string;
    current: number;
    prev: number | null;
    tone: "up" | "down" | "neutral";
    hide?: boolean;
    results?: boolean;
  }[] = [
    { label: "Harcama", value: formatMoney(metrics.spend, currency), current: metrics.spend, prev: previous?.spend ?? null, tone: "neutral" },
    { label: "Sonuç", value: "", current: metrics.resultBreakdown[0]?.results ?? 0, prev: previous?.resultBreakdown.length === 1 ? previous.resultBreakdown[0].results : null, tone: "up", results: true },
    { label: "Sonuç maliyeti", value: metrics.cpr == null ? "—" : formatUnitMoney(metrics.cpr, currency), extra: metrics.cpr == null && metrics.resultBreakdown.length > 1 ? "türler farklı" : undefined, current: metrics.cpr ?? 0, prev: previous?.cpr ?? null, tone: "down" },
    { label: "Tıklama", value: formatNumber(metrics.clicks), current: metrics.clicks, prev: previous?.clicks ?? null, tone: "up" },
    { label: "CTR", value: formatPercent(metrics.ctr), extra: "tıklama oranı", current: metrics.ctr ?? 0, prev: previous?.ctr ?? null, tone: "up" },
    { label: "CPC", value: metrics.cpc == null ? "—" : formatMoney(metrics.cpc, currency, 2), extra: "tıklama maliyeti", current: metrics.cpc ?? 0, prev: previous?.cpc ?? null, tone: "down" },
    { label: "CPM", value: metrics.cpm == null ? "—" : formatUnitMoney(metrics.cpm, currency), extra: "bin gösterim", current: metrics.cpm ?? 0, prev: previous?.cpm ?? null, tone: "down" },
    { label: "Gösterim", value: formatNumber(metrics.impressions), current: metrics.impressions, prev: previous?.impressions ?? null, tone: "up" },
    { label: "Erişim", value: metrics.reach == null ? "—" : formatNumber(metrics.reach), extra: "yalnızca Meta", current: metrics.reach ?? 0, prev: previous?.reach ?? null, tone: "up", hide: metrics.reach == null },
    { label: "Sıklık", value: metrics.frequency == null ? "—" : formatNumber(metrics.frequency, 1), extra: "yalnızca Meta", current: metrics.frequency ?? 0, prev: previous?.frequency ?? null, tone: "down", hide: metrics.frequency == null },
    { label: "ROAS", value: formatRoas(metrics.roas), extra: "değer / harcama", current: metrics.roas ?? 0, prev: previous?.roas ?? null, tone: "up" },
  ];
  return (
    <div className="rp-kpis">
      {cards.filter((card) => !card.hide).map((card) => (
        <article key={card.label} className="rp-kpi">
          <span>{card.label}</span>
          {card.results ? <Results metrics={metrics} /> : <strong className="rp-num">{card.value}</strong>}
          {card.extra ? <small>{card.extra}</small> : null}{" "}
          <Delta current={card.current} previous={card.results && metrics.resultBreakdown.length !== 1 ? null : card.prev} tone={card.tone} />
        </article>
      ))}
    </div>
  );
}

export function SpendChart({ series, currency, platform }: { series: SeriesPoint[]; currency: string; platform?: Platform }) {
  if (series.length < 2) return <p className="rp-lead">Bu aralıkta grafik için yeterli gün yok.</p>;
  const width = 640;
  const height = 180;
  const pad = 14;
  const max = Math.max(...series.map((point) => point.spend), 1);
  const coords = series.map((point, index) => {
    const x = pad + (index * (width - pad * 2)) / (series.length - 1);
    const y = height - pad - (point.spend / max) * (height - pad * 2);
    return { x, y };
  });
  const line = coords.map((point, index) => `${index === 0 ? "M" : "L"}${point.x.toFixed(1)} ${point.y.toFixed(1)}`).join(" ");
  const area = `${line} L${coords[coords.length - 1].x.toFixed(1)} ${height - pad} L${coords[0].x.toFixed(1)} ${height - pad} Z`;
  return (
    <figure className={`rp-chart rp-card${platform ? ` is-${platform}` : ""}`}>
      <figcaption>
        Günlük harcama · {formatDay(series[0].date)} – {formatDay(series[series.length - 1].date)} · en yüksek {formatMoney(max, currency)}
      </figcaption>
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Günlük harcama grafiği">
        <path d={area} className="rp-area" />
        <path d={line} className="rp-line" />
      </svg>
    </figure>
  );
}

export function AccountCards({ accounts, range, path, kaynak }: { accounts: AccountView[]; range: ResolvedRange; path: string; kaynak?: PlatformScope }) {
  if (accounts.length === 0) {
    return <p className="rp-lead">Takip edilen hesap yok. Hesaplar sayfasından bir hesap seç.</p>;
  }
  return (
    <div className="rp-accounts">
      {accounts.map((account) => (
        <Link key={account.id} className={`rp-account is-${account.platform}`} href={withRange(`/hesap/${account.id}`, range, {}, kaynak && kaynak !== "all" ? { kaynak } : undefined)}>
          <div className="rp-row">
            <strong>{account.name}</strong>
            <span className="rp-pills">
              <span className={`rp-pill is-${account.platform}`}>{account.platformLabel}</span>
              <span className={`rp-pill ${account.sample ? "is-sample" : "is-live"}`}>{account.sample ? "Örnek veri" : "Canlı"}</span>
            </span>
          </div>
          <span>{account.client}</span>
          <div className="rp-row">
            <b>{formatMoney(account.metrics.spend, account.currency)}</b>
            <span>
              {account.metrics.resultBreakdown.length === 0
                ? "Sonuç yok"
                : account.metrics.resultBreakdown.map((row) => `${formatNumber(row.results)} ${row.label}`).join(" · ")}
            </span>
          </div>
        </Link>
      ))}
    </div>
  );
}

export function Glossary() {
  return (
    <p className="rp-glossary">
      CTR tıklama oranı. CPC bir tıklamanın maliyeti. CPM bin gösterimin maliyeti. ROAS, reklamın getirdiği değerin harcamaya bölümü.
      Sıklık, bir kişinin reklamı ortalama kaç kez gördüğü. Erişim yalnızca Meta’da var. Meta ile Google, ve farklı para birimleri, ayrı toplanır.
    </p>
  );
}
