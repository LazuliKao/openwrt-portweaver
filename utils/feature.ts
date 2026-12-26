import type { VersionResponse } from "@/types/portweaver";

let globalVersionInfo: VersionResponse | null = null;

export function setVersionInfo(info: VersionResponse | null) {
  globalVersionInfo = info;
}

export function isFeatureEnabled(feature: keyof VersionResponse): boolean {
  if (!globalVersionInfo) return true;
  const val = globalVersionInfo[feature];
  return typeof val === "boolean" ? val : true;
}

/**
 * Checks an opt-in feature flag that defaults to disabled when missing
 * (for example, compile-time embedded dashboards on older backends).
 */
export function isOptionalFeatureEnabled(
  feature: keyof VersionResponse,
): boolean {
  if (!globalVersionInfo) return false;
  return globalVersionInfo[feature] === true;
}
