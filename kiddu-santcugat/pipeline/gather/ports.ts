import type { GatheringStore } from '../../lib/contexts/gathering/ports';
import type { Place } from '../../lib/contexts/gathering/domain/venues';
import type { ExtractionT } from '../schema';
import type { SourcesFile } from './source-book';

/** Reads pages politely (pipeline/fetch.ts). */
export interface PageReader {
  isAllowed(url: string): Promise<boolean>;
  page(url: string): Promise<{ ok: true; html: string } | { ok: false; error: string }>;
}

/** Turns the text of a web page into facts with quotes (pipeline/extract.ts). Its word is never trusted: see pipeline/verify.ts. */
export interface ExtractInput { url: string; text: string; today: string; areaName: string; model: string; effort: 'low' | 'medium' | 'high' }
export type ExtractResult =
  | { ok: true; data: ExtractionT; usage: { input: number; output: number } }
  | { ok: false; error: string; usage: { input: number; output: number } };
export interface Extractor { extract(i: ExtractInput): Promise<ExtractResult> }

/** The checked-in copy of the map, for as long as the live service has not answered. */
export interface MapCopy { area: string; date: string; elements: unknown[] }

/** The owner's settings that decide what the run does (config/site.yaml). */
export interface GatherRules {
  autoPublish: boolean; minConfidence: number; hideAfterDays: number;
  ai: { budgetEur: number; model: string; fallbackModel: string; effort: ExtractInput['effort']; eurPerUsd: number; usdPerMillionTokens: Record<string, { input: number; output: number }> };
  maxPageChars: number;
  /** A feed that loses at least this many events, and more than this share, at once is broken. */
  missingGuardMin: number; missingGuardShare: number;
  /** How long an editor's decision is remembered after the event is over. */
  keepDecisionsDays: number;
  /** A new address of the feed may stay unread for so many days after the day it was first tried. */
  newAddressDays: number;
  playgroundNearKm?: number; samePlaceKm?: number;
}

/** Everything a run needs from outside. pipeline/run.ts connects the real ones. */
export interface GatherDeps {
  store: GatheringStore;
  reader: PageReader;
  extractor: Extractor;
  sources: SourcesFile;
  venues: Place[];
  mapCopy: MapCopy;
  rules: GatherRules;
  areaName: string;
  clock: () => string;
  runSuffix: () => string;
  log: (...a: unknown[]) => void;
}
