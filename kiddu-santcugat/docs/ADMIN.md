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
   - *Cancelled or postponed in the title:* off the site at once, however many there are. Only the page that said so can take it back.
   - *Gone from the feed:* taken off, and back if it is listed again. If most of a feed disappears at once that is a fault: nothing is taken off and the source shows an error. If a web page still lists it, it goes off too and the editor is asked.
   - *Web pages wait for you.* In a town with a feed, an event that was read from a web page never publishes itself, and a web page changes nothing in an event the feed knows: it may be behind.
   - *Both are under "Taken off by the source"* in the queue. If the organiser tells you it does take place, tick the box and publish. It stays until the source says something new.
   - *Its source was switched off:* its events go to the queue once, because nobody would notice a cancellation. What the editor then publishes stays. When the source is switched on again, what an editor had published waits with a note; the rest comes back by itself.
   - *A review page left open:* if the event changed meanwhile, nothing is saved. A button pressed while the job runs wins over the job.
   - *A second entry says "cancelled"* while the first is still listed: when the day is the same and one title contains the other, the first goes off and the editor is asked, once (Assel, 28 Dec 2026). An entry Kiddu already knew as its own event, at another time or place, only cancels itself.
   - *The filter in `config/sources.yaml`* (`types_with`, `titles_with`, `titles_without`) decides which **new** events come in. An event Kiddu already knows is always read. If it no longer passes, for example because the town hall took it out of the category for children, it goes off and the editor is asked, also when they had published it. To drop one that is already in, reject it.
   - *Only the text changed:* the new part is highlighted under "Source text", and what disappeared is listed below it.
   - *Several warnings* are all listed, also ones answered before the event came back to the queue. One never hides another.
   - *One feed per town* (Assel, 28 Dec 2026). Two feeds can contradict each other, so only the first `type: rss` source that is switched on is read; a second one shows an error on the dashboard. To change the feed, replace its address: it is still the same source, so decisions stay and only what is different from what the editor saw is asked. What the new address does not list goes off and waits in the queue.
   - *A feed that is no longer read* (switched off, deleted, another address) is not shown as "the source now". The page says so until the event is read again.
   - *Two entries with the same title, time and place* are two events. If the editor refused the first, the second is refused too.
   On the review page:
   - *Name, address, town and point are one place.* Whoever changes only a part of it, or adds a point by hand, is asked to tick that they belong together. Or choose a known place (it brings its address and town), or change them all.
   - *What cannot be used is refused*, not dropped: ages 0 to 99, price 0 to 500, a point outside Catalonia, a link without http:// or https://, an empty title, a text that is too long. A long text from the source that nobody touches stays whole.
   - *A new first day beside the old last day*, or the other way round, needs a tick that the other day is still right.
   - *Choose or type, not both:* if you pick "The source now" and also type something else in the same field, or pick a place in the list and also type one, nothing is saved and the page says why.
   - *An event* needs a starting day and cannot end before it starts.
7. **Publishing:** with `publishing.auto_publish: false` (pilot default) everything waits in the review queue. With it on, only drafts with confidence ≥ `auto_publish_min_confidence`, no issues and a known place publish themselves (marked "auto"). What an editor changed is never overwritten, and what an editor took off never comes back by itself.
8. **Cost guard:** when this month's AI spend reaches `ai.monthly_budget_eur`, the pipeline stops calling the AI and only does freshness checks; the dashboard shows an alert.

## Every morning, by itself
`netlify/functions/gather.mjs` runs daily at 04:23 UTC and calls `/api/gather`, which reads the official feeds (every day) and OpenStreetMap (once a week). No AI, no cost. `type: web` sources are left for a run by hand and show "needs AI". The dashboard has a button to read the sources at once, for example after a change in config.

**The feed is read from somewhere else for now.** The town hall's server refuses Netlify's servers (29 Dec 2026), so the site's own run at 04:23 UTC shows
"fetch failed". The scheduled task "Kiddu morning reading" (Claude, every day at 06:52 in Sant Cugat) runs `scripts/morning-read.sh --live`, which does the same work
from the Claude cloud environment with the version that is live. So: look at the newest run on the dashboard; "Read the sources now" fails too.
After every deploy, put the commit that is live in `docs/LIVE_COMMIT` and push it, or the reading uses the old version and the old settings.

**When you change the address of the feed:** look at the morning reading of the next day. "OK: the feed was read" means that the new address works. If it says FAILED, the events stay on the map for
one more day, and nobody would notice a cancellation meanwhile: repair the address the same day. When a full day passes without a reading, every event that is still to come goes off the map and waits in
the queue with "its source is no longer read". What you had published by hand then has to be published by hand again. (`pipeline.new_address_days` in `config/site.yaml`, 1 when it is not there. The live version
be35fce never asks: until the next deploy, do not change the address.)

## Three kinds of sources
- **Official structured feeds (`type: rss`)**, e.g. the town hall's children's agenda feed: date, time, venue and map coordinates are used as given. **No AI, no cost, no key needed.** Age and price are read from the description with fixed patterns; themes are guessed from keywords (check them in the review queue). The town hall's own description text is not copied: families see the facts and a link to the official page.
- For a feed that is not only for families: `types_with` lets in every event of these categories; `titles_with` / `titles_without` let in other events whose title has a word starting with one of these, and none of those.
- **OpenStreetMap (`type: overpass`)**: playgrounds in named parks and squares, libraries, museums, indoor play. A playground takes the name of the park around it; without a name it is left out. Opening hours only when they are simple to read; otherwise "not specified". ODbL: every place links to its map page and shows the credit. The public service refuses some servers, so until it has answered once the job uses the checked-in copy `data/osm-extract.json`, shown with the copy's own date. After 30 days families see "may be out of date", after 90 the places are hidden (config `freshness`).
  **How they stay fresh (since 31 Dec 2026):** `scripts/morning-read.sh` also runs `scripts/read-places.mts`. Every 6 days it brings the copy up to date with OpenStreetMap's own daily change files (its open data on Amazon) and reads it into the store, so the site has a fresh answer and does not ask the service that refuses it. It follows the known places: removed ones, and one that was only drawn again (it stays the same place, no new approval). A new drawing counts only while it is on the map, and only on the same spot: a library that moved goes off, and its new address comes with a new copy of the map. **New names, opening hours and addresses on the map do not change a place that an editor has published** (only its "checked" date): correct those by hand in the dashboard until the website's code does it (planned after 15 January 2027). The updated copy is kept in the store under `osmcopy:sant-cugat`.
  A place that is gone from the map goes off the site, and the script names every place that goes off, whatever the reason (`removedFromMap`; an unnamed playground by its park). It is watched for `pipeline.keep_decisions_days` more: when somebody restores it or draws it again, it waits in the queue (`backOnMap`).
  New playgrounds come in with a new copy: `scripts/osm_extract.py <release>` every few months (read from a monthly release), then a deploy. The next refresh starts from it and adds the days since (about 6 seconds a day; when 5 minutes are not enough, or a file cannot be read, it goes on there the next morning). What the new copy does not have goes off and is watched. They wait in the queue like everything new.
  **Somebody moved the outline of a place** (daily files do not show that, only a new copy does): more than about 100 metres from where the site shows it, it goes off and is named "(moved on the map: check its position)". At the next refresh it waits in the queue. Its review page shows both positions, and you choose: "The source now" is the new one, with a link to the map. Every place you published with the form keeps the old position until you choose. (The live version be35fce does not show this yet: until the next deploy, no new copy of the map.)
  If it fails, the script says `PLACES: NOT refreshed`, nothing is taken off, and it tries again the next morning; from the 7th day the dashboard shows an error for this source.
  By hand: `KIDDU_STORE_DIR=/some/folder scripts/morning-read.sh` tries it out; only `scripts/morning-read.sh --live` writes to the live store, where the families' data is too.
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
