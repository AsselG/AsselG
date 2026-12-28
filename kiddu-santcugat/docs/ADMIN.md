# Kiddu admin: AI gathering of events and activities (pilot: Sant Cugat del Vallès)

## How it works
```
config/sources.yaml ──► pipeline (npm run pipeline) ──► store (Netlify Blobs) ──► admin console (/en/admin) ──► public site
   which pages            fetch politely, clean,          drafts, published        review, edit, publish,      families see only
                          AI extracts, WE verify          items, runs, cache       reject, unpublish           published items
```
1. **Fetch:** only enabled sources; identifies as KidduBot; obeys robots.txt; pauses between requests; skips blocklisted domains.
2. **Change detection:** a page whose text did not change since the last run is not sent to the AI (no cost). Its published items are marked "checked today".
3. **Extraction:** Claude Haiku 5.5 (config `ai.extraction_model`) returns a strict JSON structure. If the output is broken, the page is retried once with Claude Sonnet 5.5 (`ai.escalation_model`), then given up.
4. **Our own checks (the AI is never trusted on its word):** every fact must come with a short quote that we find on the page; past events are dropped; impossible ages and prices are dropped; the venue must match a known place (data/places.json) to get map coordinates. The result is a confidence score and a list of issues.
5. **Dedupe:** the same title + start + place from two websites becomes one draft with two sources. Rejected drafts are remembered and never queued again.
6. **After publishing**, an event is recognised by the town hall's own number. Three rules (Assel, 28 Dec 2026):
   1. *Nobody decided on it:* it follows the town hall by itself (title, day, time, place, price). When its text announces a change ("Avís", "es trasllada", "nou horari"...) it leaves the site and waits in the queue.
   2. *An editor decided on it* (published, corrected, saved): **any** change in the town hall's entry, a typo too, takes it off the site and asks the editor again. The review page shows the town hall's version next to the draft; choose which one is right. So look at the queue often.
   3. *Decisions are remembered* for months after the event is over (`pipeline.keep_decisions_days`, 180), because a postponed event often gets its new date late. What an editor refused or took off never comes back by itself.

   And:
   - *Cancelled or postponed in the title:* off the site at once, however many there are. Only the page that said so can take it back. If a page drops it while another lists it as usual, the editor is asked.
   - *Gone from the feed:* taken off, and back if it is listed again. If most of a feed disappears at once that is a fault: nothing is taken off and the source shows an error.
   - *Both are under "Taken off by the source"* in the queue. If the organiser tells you it does take place, tick the box and publish. It stays until the source says something new.
   - *Its source was switched off:* its events go to the queue once, because nobody would notice a cancellation. What the editor then publishes stays.
   - *A review page left open:* if the event changed meanwhile, nothing is saved. A button pressed while the job runs wins over the job.
   - *A second entry says "cancelled"* while the first (same title, day, time and place) is still listed: the first goes off and the editor is asked, once (Assel, 28 Dec 2026).
   - *The words in `config/sources.yaml`* (`titles_with`, `titles_without`) decide which **new** events come in. An event Kiddu already knows is always read. If its new title no longer passes and no other feed lists it, the editor is asked. To drop one that is already in, reject it.
   - *Only the text changed:* the new part is highlighted under "Source text", and what disappeared is listed below it.
   - *Several warnings* are all listed, also ones answered before the event came back to the queue. One never hides another.
   - *Two feeds that name another day, time or place* for an event nobody decided on: it goes to the editor until they agree.
   - *A feed that is no longer read* (switched off, deleted, another address) is not shown as "the source now". When no other feed lists the event, the page says so.
   - *Two entries with the same title, time and place* are two events. If the editor refused the first, the second is refused too.
   On the review page:
   - *Name, address, town and point are one place.* Whoever changes only a part of it is asked to tick that they belong together. Or choose a known place, or change them all.
   - *What cannot be used is refused*, not dropped: ages 0 to 99, price 0 to 500, a point outside Catalonia, a link without https://, an empty title.
   - *Choose or type, not both:* if you pick "The source now" and also type something else in the same field, or pick a place in the list and also type one, nothing is saved and the page says why.
   - *An event* needs a starting day and cannot end before it starts.
7. **Publishing:** with `publishing.auto_publish: false` (pilot default) everything waits in the review queue. With it on, only drafts with confidence ≥ `auto_publish_min_confidence`, no issues and a known place publish themselves (marked "auto"). What an editor changed is never overwritten, and what an editor took off never comes back by itself.
8. **Cost guard:** when this month's AI spend reaches `ai.monthly_budget_eur`, the pipeline stops calling the AI and only does freshness checks; the dashboard shows an alert.

## Every morning, by itself
`netlify/functions/gather.mjs` runs daily at 04:23 UTC and calls `/api/gather`, which reads the official feeds (every day) and OpenStreetMap (once a week). No AI, no cost. `type: web` sources are left for a run by hand and show "needs AI". The dashboard has a button to read the sources at once, for example after a change in config.

## Three kinds of sources
- **Official structured feeds (`type: rss`)**, e.g. the town hall's children's agenda feed: date, time, venue and map coordinates are used as given. **No AI, no cost, no key needed.** Age and price are read from the description with fixed patterns; themes are guessed from keywords (check them in the review queue). The town hall's own description text is not copied: families see the facts and a link to the official page.
- `titles_with` / `titles_without` on a feed: only events whose title has a word starting with one of these, or with none of these. For feeds that are not only for families.
- **OpenStreetMap (`type: overpass`)**: playgrounds in named parks and squares, libraries, museums, indoor play. A playground takes the name of the park around it; without a name it is left out. Opening hours only when they are simple to read; otherwise "not specified". ODbL: every place links to its map page and shows the credit. The public service refuses some servers, so until it has answered once the job uses the checked-in copy `data/osm-extract.json`, shown with the copy's own date. Refresh it with `scripts/osm_extract.py` every month or two: after 30 days families see "may be out of date", after 90 the places are hidden (config `freshness`).
- **Web pages (`type: web`)**: the AI extracts events and our checks verify every fact against the page. Needs `ANTHROPIC_API_KEY`.

First real run (2026-11-15): the town hall's "Infantils" feed gave 22 upcoming events, 20 with coordinates, at €0.

## The Anthropic API key
- You only need it for `type: web` sources. The town hall feed does not need it.
- Create it in the Anthropic Console in a separate workspace (e.g. "kiddu") with a monthly spend limit, so a leaked key cannot cost more than that.
- Keep it only where the pipeline runs: in your terminal (`export ANTHROPIC_API_KEY=...`) or as a GitHub Actions secret. Never in chat, never in a committed file, never in Netlify (the website does not use it).
- If it leaks: delete it in the Console and create a new one.

## Admin console
`https://<site>/en/admin/login` with `KIDDU_ADMIN_KEY` (Netlify > Site configuration > Environment variables).
The key must be generated, never chosen: 32 or more random characters (`openssl rand -base64 32`). It opens every host page, notes included.
- **Dashboard:** queue size, AI spend vs budget, last run, every source's status (OK, unchanged, blocked by robots.txt, error...).
- **Review queue:** lowest confidence first. Each draft shows the fields next to the source text, with the AI's quotes highlighted. Publish, save, or reject with a reason.
- **Published:** what families see from the pipeline, with "auto" or "editor"; unpublish puts it back in the queue.
- **Runs:** counts and cost of every run.

## Running the pipeline
Only `type: web` sources need this (the feeds and the map run by themselves). Run it from a computer or GitHub Actions; it writes to the same store.
```bash
cd kiddu-santcugat && npm ci
export ANTHROPIC_API_KEY=...            # console.anthropic.com
export KIDDU_BLOBS_SITE_ID=cb8a0a64-2c6c-4df5-8378-971c2ded0fb2   # the Netlify site
export KIDDU_BLOBS_TOKEN=...            # Netlify personal access token
npm run pipeline -- --area sant-cugat                 # all enabled sources
npm run pipeline -- --area sant-cugat --source ajuntament-agenda   # one source
```
Without the two KIDDU_BLOBS_* variables it writes to a local `.data/` folder (good for trying it out with `npm run dev`).
Nightly: see `docs/github-workflow-pipeline.yml`.

## Before the first real run (pilot checklist)
- [ ] Set real URLs in config/sources.yaml and enable 2–3 official sources (town hall agenda, library agenda).
- [ ] For each: robots.txt allows it, terms of use do not forbid it; note it in `note`.
- [ ] Add the venues of those sources to data/places.json (name, aliases, address, coordinates from OpenStreetMap).
- [ ] Set `catalogue.include_demo_data: false` so families see only real items.
- [ ] Run once by hand, review everything, then consider nightly runs.
- [ ] Build the golden set (tests/golden/README.md) before changing prompt or model.

## Cost (estimate)
Per changed page about 6k input + 1.5k output tokens on Haiku 5.5 ($0.10 / $0.50 per million): about $0.0014. Thirty changed pages a night is about €1 a month. Unchanged pages cost nothing. The budget cap in config is the safety net.
