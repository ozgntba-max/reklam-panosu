import type { Platform } from "./types";

export type PlatformScope = "all" | Platform;

export function parseScope(value: string | undefined): PlatformScope {
  if (value === "meta" || value === "google") return value;
  return "all";
}

export function inScope(platform: Platform, scope: PlatformScope): boolean {
  return scope === "all" || platform === scope;
}
