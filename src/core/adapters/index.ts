import { MAHADBT_ADAPTER, isOfficialMahaDBTOrigin, type SiteAdapter, type SiteFieldHint } from './mahadbt';

export type { SiteAdapter, SiteFieldHint };

/**
 * Selects a read-only site adapter strictly by exact verified origin hostname.
 * Returns null (generic fallback) for all other sites.
 */
export function resolveSiteAdapter(origin: string): SiteAdapter | null {
  if (isOfficialMahaDBTOrigin(origin)) {
    return MAHADBT_ADAPTER;
  }
  return null;
}

export function matchAdapterHint(
  adapter: SiteAdapter | null,
  label: string,
  section: string
): SiteFieldHint | null {
  if (!adapter) return null;
  const hay = `${label} ${section}`;
  return adapter.hints.find((hint) => hint.matchPatterns.some((re) => re.test(hay))) ?? null;
}
