export function formatNumber(amount: number, digits = 0): string {
  if (!Number.isFinite(amount)) return "—";
  return new Intl.NumberFormat("tr-TR", {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  }).format(amount);
}

/** Unit prices under 10 keep two decimals so a small cost does not round to zero. */
export function formatUnitMoney(amount: number, currency: string): string {
  const abs = Math.abs(amount);
  return formatMoney(amount, currency, abs > 0 && abs < 10 ? 2 : 0);
}

export function formatMoney(amount: number, currency: string, digits = 0): string {
  if (!Number.isFinite(amount)) return "—";
  try {
    return new Intl.NumberFormat("tr-TR", {
      style: "currency",
      currency,
      maximumFractionDigits: digits,
      minimumFractionDigits: digits,
    }).format(amount);
  } catch {
    return `${formatNumber(amount, digits)} ${currency}`;
  }
}

export function formatPercent(ratio: number | null): string {
  if (ratio == null || !Number.isFinite(ratio)) return "—";
  return new Intl.NumberFormat("tr-TR", {
    style: "percent",
    maximumFractionDigits: 2,
    minimumFractionDigits: 2,
  }).format(ratio);
}

export function formatRoas(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return `${formatNumber(value, 2)}x`;
}

export function formatWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("tr-TR", {
    timeZone: "Europe/Istanbul",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export function formatDay(iso: string): string {
  const [year, month, day] = iso.split("-").map(Number);
  if (!year || !month || !day) return iso;
  const date = new Date(Date.UTC(year, month - 1, day));
  return new Intl.DateTimeFormat("tr-TR", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
  }).format(date);
}

export function deltaLabel(current: number, previous: number | null): string | null {
  if (previous == null || !Number.isFinite(previous) || !Number.isFinite(current)) return null;
  if (previous === 0) return current === 0 ? null : "yeni";
  const ratio = (current - previous) / Math.abs(previous);
  const sign = ratio > 0 ? "+" : "";
  return sign + formatPercent(ratio);
}
