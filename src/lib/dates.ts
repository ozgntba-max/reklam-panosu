export type RangeKey = "7" | "30" | "custom";

export type ResolvedRange = {
  key: RangeKey;
  from: string;
  to: string;
  compareFrom: string;
  compareTo: string;
  compare: boolean;
  label: string;
  warning: string | null;
  days: number;
};

const ISO = /^\d{4}-\d{2}-\d{2}$/;

export function istanbulToday(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Istanbul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function addDays(iso: string, delta: number): string {
  const [year, month, day] = iso.split("-").map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day));
  utc.setUTCDate(utc.getUTCDate() + delta);
  return utc.toISOString().slice(0, 10);
}

export function daysInclusive(from: string, to: string): number {
  const start = Date.parse(`${from}T00:00:00Z`);
  const end = Date.parse(`${to}T00:00:00Z`);
  return Math.round((end - start) / 86_400_000) + 1;
}

function isIso(value: string | undefined): value is string {
  return typeof value === "string" && ISO.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
}

export function resolveRange(
  params: { range?: string; from?: string; to?: string; compare?: string },
  today: string,
): ResolvedRange {
  const yesterday = addDays(today, -1);
  const compare = params.compare !== "0";
  const preset = (days: number, key: "7" | "30", label: string): ResolvedRange => {
    const to = yesterday;
    const from = addDays(to, -(days - 1));
    return finish(key, from, to, compare, label, null);
  };

  if (params.range === "custom") {
    if (!isIso(params.from) || !isIso(params.to)) {
      return { ...preset(30, "30", "Son 30 gün"), warning: "Tarih aralığı okunamadı. Son 30 gün gösteriliyor." };
    }
    let from = params.from;
    let to = params.to;
    if (from > to) [from, to] = [to, from];
    if (to > yesterday) to = yesterday;
    if (from > to) {
      return { ...preset(30, "30", "Son 30 gün"), warning: "Gelecek bir aralık seçilemez. Son 30 gün gösteriliyor." };
    }
    const span = daysInclusive(from, to);
    if (span > 90) {
      from = addDays(to, -89);
      return finish("custom", from, to, compare, "Özel aralık", "En fazla 90 gün seçebilirsin. Aralık buna göre kısaldı.");
    }
    return finish("custom", from, to, compare, "Özel aralık", null);
  }

  if (params.range === "7") return preset(7, "7", "Son 7 gün");
  return preset(30, "30", "Son 30 gün");
}

function finish(
  key: RangeKey,
  from: string,
  to: string,
  compare: boolean,
  label: string,
  warning: string | null,
): ResolvedRange {
  const days = daysInclusive(from, to);
  const compareTo = addDays(from, -1);
  const compareFrom = addDays(compareTo, -(days - 1));
  return { key, from, to, compareFrom, compareTo, compare, label, warning, days };
}

export function suggestionWindow(today: string): { from: string; to: string; last7From: string; prev7From: string; prev7To: string } {
  const to = addDays(today, -1);
  return {
    from: addDays(to, -29),
    to,
    last7From: addDays(to, -6),
    prev7From: addDays(to, -13),
    prev7To: addDays(to, -7),
  };
}

export function rangeParams(current: ResolvedRange): Record<string, string> {
  const params: Record<string, string> = { range: current.key };
  if (current.key === "custom") {
    params.from = current.from;
    params.to = current.to;
  }
  if (!current.compare) params.compare = "0";
  return params;
}

export function withRange(
  path: string,
  current: ResolvedRange,
  patch: { range?: RangeKey; compare?: boolean; from?: string; to?: string } = {},
  keep?: Record<string, string | undefined>,
): string {
  const params = new URLSearchParams();
  const key = patch.range ?? current.key;
  params.set("range", key);
  if (key === "custom") {
    params.set("from", patch.from ?? current.from);
    params.set("to", patch.to ?? current.to);
  }
  if (!(patch.compare ?? current.compare)) params.set("compare", "0");
  for (const [name, value] of Object.entries(keep ?? {})) {
    if (value) params.set(name, value);
  }
  const query = params.toString();
  return query ? `${path}?${query}` : path;
}

export function earliestNeeded(today: string, range: ResolvedRange): string {
  const suggestionFrom = suggestionWindow(today).from;
  const candidates = [range.from, range.compare ? range.compareFrom : range.from, suggestionFrom];
  return candidates.reduce((min, value) => (value < min ? value : min));
}
