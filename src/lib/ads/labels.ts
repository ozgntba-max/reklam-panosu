import type { EntityType, Objective, Platform, Status } from "./types";

export function resultLabel(objective: Objective): string {
  switch (objective) {
    case "messages":
      return "mesaj";
    case "conversions":
      return "dönüşüm";
    case "video":
      return "video izlenme";
    case "traffic":
      return "sonuç";
    case "awareness":
      return "sonuç";
  }
}

export function objectiveLabel(objective: Objective): string {
  switch (objective) {
    case "messages":
      return "Mesajlaşma";
    case "awareness":
      return "Bilinirlik";
    case "traffic":
      return "Trafik";
    case "conversions":
      return "Dönüşüm";
    case "video":
      return "Video";
  }
}

export function platformLabel(platform: Platform): string {
  return platform === "meta" ? "Meta" : "Google";
}

export function entityLabel(platform: Platform, type: EntityType): string {
  if (type === "campaign") return "Kampanya";
  if (type === "ad") return "Reklam";
  return platform === "google" ? "Reklam grubu" : "Reklam seti";
}

export function statusLabel(status: Status): string {
  return status === "ACTIVE" ? "Yayında" : "Duraklatıldı";
}

export function moneyFloor(currency: string, tryAmount: number): number {
  if (currency === "EUR" || currency === "USD" || currency === "GBP") return tryAmount / 10;
  return tryAmount;
}
