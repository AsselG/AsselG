/**
 * Connects the gathering run (pipeline/gather) to the real world: config files, the store, the network, the AI and the clock.
 * scripts/morning-read.sh imports this file by its path from the version that is live, so the path and the names are a contract.
 */
import fs from 'node:fs';
import { randomBytes } from 'node:crypto';
import YAML from 'yaml';
import extract from '../data/osm-extract.json';
import { areaConfig, siteConfig, type SiteConfig } from '../lib/config';
import { gatheringStore, type RunReport } from '../lib/gathering';
import generated from '../lib/generated/config.json';
import { loadPlaces } from '../lib/places';
import { testHooksOn } from '../lib/test-hooks';
import { toNaive } from '../lib/time';
import { makeExtractor } from './extract';
import { PoliteFetcher } from './fetch';
import { gather, type GatherCommand } from './gather/gather';
import type { Extractor, GatherRules } from './gather/ports';
import type { SourcesFile } from './gather/source-book';

export type { SourceDef } from './gather/source-book';

/** config/sources.yaml, as built into the site (the hosted job cannot read files). Tests bring their own. */
export function loadSources(): SourcesFile {
  const p = process.env.KIDDU_SOURCES_PATH;
  return p ? YAML.parse(fs.readFileSync(p, 'utf8')) : (generated.sources as unknown as SourcesFile);
}

export const now = () => (testHooksOn() && process.env.KIDDU_NOW) || toNaive(new Date());
const log = (...a: unknown[]) => console.error('[pipeline]', ...a);

/** config/site.yaml in the run's own words. */
const rulesFrom = ({ ai, freshness, pipeline: p, publishing }: SiteConfig): GatherRules => ({
  autoPublish: publishing.auto_publish, minConfidence: publishing.auto_publish_min_confidence, hideAfterDays: freshness.hide_after_days,
  ai: {
    budgetEur: Number(ai.monthly_budget_eur), model: String(ai.extraction_model), fallbackModel: String(ai.escalation_model),
    effort: p.extraction_effort, eurPerUsd: p.eur_per_usd, usdPerMillionTokens: p.prices_usd_per_million_tokens,
  },
  maxPageChars: p.max_page_chars,
  missingGuardMin: p.missing_guard_min ?? 5, missingGuardShare: p.missing_guard_share ?? 0.5,
  keepDecisionsDays: p.keep_decisions_days ?? 180, newAddressDays: p.new_address_days ?? 1,
  playgroundNearKm: p.playground_near_km, samePlaceKm: p.same_place_km,
});

export interface RunOptions extends GatherCommand { extractor?: Extractor }

export function runPipeline({ extractor, ...cmd }: RunOptions): Promise<RunReport> {
  const site = siteConfig(), pc = site.pipeline;
  return gather(cmd, {
    store: gatheringStore,
    reader: new PoliteFetcher({ userAgent: pc.user_agent, delayMs: pc.request_delay_ms, timeoutMs: pc.timeout_ms }),
    extractor: extractor ?? makeExtractor(),
    sources: loadSources(), venues: loadPlaces(), mapCopy: extract, rules: rulesFrom(site), areaName: areaConfig(cmd.area).name,
    clock: now, runSuffix: () => randomBytes(3).toString('hex'), log,
  });
}
