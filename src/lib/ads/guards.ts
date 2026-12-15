export function confirmationError(confirmed: unknown): string | null {
  if (confirmed !== true) return "Onay penceresinden geçmeden değişiklik yapılmaz.";
  return null;
}

export function budgetError(value: unknown): string | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return "Bütçe bir sayı olmalı.";
  const rounded = Math.round(value * 100) / 100;
  if (rounded <= 0) return "Bütçe sıfırdan büyük olmalı.";
  if (rounded > 1_000_000) return "Bütçe 1.000.000 üstünde. Bu kadar büyük bir değişikliği panelden yapma.";
  return null;
}

export function roundBudget(value: number): number {
  return Math.round(value);
}
