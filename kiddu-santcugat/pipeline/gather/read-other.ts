import { osmPlaces } from '../osm';
import { verify } from '../verify';
import type { ExtractResult } from './ports';
import type { Reading, Run, Visit } from './visit';

/** Places from OpenStreetMap. `asOf`: the day of the copy, when the live service did not answer. */
export function readMap(run: Run, visit: Visit, text: string, asOf: string | null): Reading {
  const { rules, areaName } = run.deps;
  let found;
  try {
    found = osmPlaces(JSON.parse(text).elements, { now: asOf ?? run.report.startedAt, town: areaName, nearKm: rules.playgroundNearKm, sameKm: rules.samePlaceKm });
  } catch { found = null; }
  if (!found?.length) { visit.result.status = 'error'; visit.result.error = 'no places in the answer'; return null; }
  return { candidates: found.map((x) => ({ ...x, excerpt: `${x.v.item.title.ca}\n${x.v.item.sourceUrl}` })), model: 'openstreetmap' };
}

/** A web page, read by the AI: one try with the cheap model, one with the better one, never above the month's budget. */
export async function readWebPage(run: Run, visit: Visit, text: string): Promise<Reading> {
  const { deps, report } = run, { source, result } = visit, { ai } = deps.rules;
  const input = { url: source.url, text, today: report.startedAt.slice(0, 10), areaName: deps.areaName, effort: ai.effort };
  let model = ai.model;
  let res = await deps.extractor.extract({ ...input, model });
  charge(run, model, res);
  if (!res.ok) {
    deps.log(`${source.id}: ${res.error} with ${model}; retrying once with ${ai.fallbackModel}`);
    report.totals.escalated += 1;
    if (run.spent >= ai.budgetEur) { report.budgetReached = true; result.status = 'skipped-budget'; return null; }
    model = ai.fallbackModel;
    res = await deps.extractor.extract({ ...input, model });
    charge(run, model, res);
  }
  if (!res.ok) { result.status = 'invalid-output'; result.error = res.error; report.totals.invalid += 1; return null; }
  const excerpt = text.slice(0, 6000);
  const ctx = { now: report.startedAt, url: source.url, places: deps.venues, defaultTown: deps.areaName, sourceUrl: source.url };
  return { candidates: res.data.items.map((x) => ({ v: verify(x, text, ctx), excerpt })), model };
}

function charge(run: Run, model: string, { usage }: ExtractResult) {
  const { report, deps } = run, { usdPerMillionTokens, eurPerUsd } = deps.rules.ai;
  report.aiCalls[model] = (report.aiCalls[model] ?? 0) + 1;
  report.aiCalls.total += 1;
  report.tokens.input += usage.input; report.tokens.output += usage.output;
  const price = usdPerMillionTokens[model] ?? { input: 0, output: 0 };
  const eur = ((usage.input * price.input + usage.output * price.output) / 1_000_000) * eurPerUsd;
  report.costEur += eur; run.spent += eur;
}
