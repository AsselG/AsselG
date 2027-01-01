import generated from './generated/config.json';
import { testHooksOn } from './test-hooks';

export interface SiteConfig {
  area: { default: string; default_radius_km: number; min_items_to_show_area: number };
  languages: string[];
  default_language: string;
  themes: string[];
  freshness: { warn_after_days: number; hide_after_days: number };
  plans: { delete_days_after_plan: number; max_rsvps_per_plan: number };
  parties?: { delete_days_after_party: number; max_new_per_day?: number; max_image_kb?: number; max_notes_per_child?: number };
  /** The daily deletion stops after this many seconds and goes on from there. */
  cleanup?: { seconds_per_run?: number };
  /** Who answers privacy questions, shown on /privacy (e.g. an email address made for it). Optional until the owner sets it. */
  privacy?: { contact?: string };
  feedback: { hide_after_reports: number };
  publishing: { auto_publish: boolean; auto_publish_min_confidence: number };
  ai: Record<string, string | number>;
  weather: { rainy_day_chip_min_rain_probability: number };
  profile: { max_friends: number };
  casals: { season: string; share_with_friends_default: boolean; registration_soon_days: number };
  catalogue: { include_demo_data: boolean };
  pipeline: {
    user_agent: string; request_delay_ms: number; timeout_ms: number; max_page_chars: number;
    extraction_effort: 'low' | 'medium' | 'high'; eur_per_usd: number;
    prices_usd_per_million_tokens: Record<string, { input: number; output: number }>;
    /** Optional (docs/proposals/22): a feed that loses at least this many events, and more than this share, at once is broken. */
    missing_guard_min?: number; missing_guard_share?: number;
    playground_near_km?: number; same_place_km?: number;
    /** Optional: how long an editor's decision is remembered after the event is over. */
    keep_decisions_days?: number;
    /** Days a new address of the feed may stay unread before its events go to the editor (default 1). */
    new_address_days?: number;
  };
}
export interface Area { name: string; centre: [number, number]; radius_km?: number; includes?: string[]; nearby?: string[] }

/** Built from config/*.yaml by scripts/build-config.mjs (runs before dev, build and tests). */
function merge(a: unknown, b: unknown): unknown {
  if (b === null || typeof b !== 'object' || Array.isArray(b) || a === null || typeof a !== 'object') return b;
  const out: Record<string, unknown> = { ...(a as Record<string, unknown>) };
  for (const [k, v] of Object.entries(b)) out[k] = merge(out[k], v);
  return out;
}

/** Behaviour values from config/site.yaml. Tests (and only tests) may override some with KIDDU_SITE_OVERRIDES. */
export function siteConfig(): SiteConfig {
  const base = generated.site as unknown as SiteConfig;
  const o = testHooksOn() ? process.env.KIDDU_SITE_OVERRIDES : undefined;
  return o ? (merge(base, JSON.parse(o)) as SiteConfig) : base;
}
export function areaConfig(id?: string): Area & { id: string } {
  const areas = generated.areas as unknown as Record<string, Area>;
  const key = id ?? siteConfig().area.default;
  return { id: key, ...areas[key] };
}
