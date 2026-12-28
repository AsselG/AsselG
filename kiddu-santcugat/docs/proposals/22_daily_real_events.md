# Proposal 22: real events and places, every morning

`features/` and `config/` are yours, so this is text to paste. The code is built and tested; **until you change the config, the daily job
only fills the review queue and families keep seeing the examples.**

## config/site.yaml (two values)
```yaml
publishing:
  auto_publish: true            # official facts with a time, a place and no open questions go live by themselves
catalogue:
  include_demo_data: false      # families see only real events and places
```

Optional, with the values used today (they count without these lines too):
```yaml
pipeline:
  missing_guard_min: 5          # a feed that loses at least this many events...
  missing_guard_share: 0.5      # ...and more than this share at once is broken: nothing is taken off
  playground_near_km: 0.06      # a playground without a name takes the name of a park this close
  same_place_km: 0.3            # the same name this close is the same place
  keep_decisions_days: 180      # how long an editor's decision is remembered after the event is over
```

Two fixed numbers in the code are not in config; say so if you want them there: the map splits a numbered pin from zoom 16 (street level),
and the plan form offers at most 60 days of a long event.

## config/sources.yaml (two replacements)
Replace `ajuntament-infantils-rss` with the first block: **one feed, not two.** The whole agenda holds every event of the children's page with the same facts
(checked 28 Dec 2026: 40 of 40), in the category "Infantils". Two feeds can contradict each other, so the job reads only one per town; a second one
that is switched on shows an error on the dashboard. What an editor decided before stays decided: the events keep the town hall's own numbers.
Replace `osm-playgrounds` with the second block.
```yaml
    - id: ajuntament-agenda-rss
      name: Ajuntament de Sant Cugat - whole agenda, events for families (RSS)
      type: rss
      url: https://www.santcugat.cat/download/agenda.rss
      enabled: true
      types_with: [Infantils]      # everything of this category
      titles_with: [famili, infant, infantil, nens, canalla, titelles, contes, reis, patge, patgessa, fanalets, trenet, cinema de nadal, una hora de magia]   # and from the others, these words
      titles_without: [va x tu, va per tu, joves, adults, sorteig, conferencia, xerrada]
      note: Official feed, checked 2026-12-28. robots.txt allowed /download/ on 2026-11-15, and the job checks it every time. The Three Kings parades, the Royal Page and the family film festival are not in "Infantils". Facts plus a link only; no AI.

    - id: osm-playgrounds
      name: OpenStreetMap - playgrounds, libraries, museums, indoor play
      type: overpass
      url: https://overpass-api.de/api/interpreter
      enabled: true
      refresh_days: 7
      note: Open data (ODbL). Every place links to its map page and shows the credit. One small question a week.
```

## features/22_daily_real_events.feature
```gherkin
@mvp
Feature: Real events and places, every morning
  Scenario: New official events appear without anyone doing anything
    Given the site publishes official events by itself
    When the town hall adds a family event with a time and a place
    Then families see it on the map the next morning

  Scenario: A cancelled event disappears
    Given a published event from the town hall
    When the town hall cancels it or takes it off its agenda
    Then families no longer see it the next morning

  Scenario: A broken feed does not empty the map
    Given published events from the town hall
    When the town hall's feed is down or almost empty
    Then the events stay and the dashboard shows the problem

  Scenario: The editor has the last word
    Given an editor corrected one event and took another off the site
    When the daily job runs again
    Then the correction stays and the other event does not come back

  Scenario: Places without a known name or opening hours are not made up
    Given a playground without a name inside a named park
    When places are gathered from OpenStreetMap
    Then families see the park with a playground
    And the page says it is a public space instead of making up opening hours
```

## Decided by Assel, 28 December 2026
After an editor decides on an event, any change in the town hall's entry takes it off the site and asks the editor again; the review page shows
both versions; decisions are remembered for months. Events nobody decided on keep following the town hall by themselves, except when the text
announces a change. When a second entry on the same day says "cancelled" and one title contains the other ("Contes. Cancel·lat per pluja"), the first one goes off and the
editor is asked. An entry Kiddu already knew as its own event, at another time or place, only cancels itself: the family films run twice a day.
One feed per town. It is one source whatever its address. The category and the title words of a feed decide which new events come in; when
an event leaves them, the editor is asked. An event read from a web page always waits for the editor.

Public parks, squares and playgrounds are open to everyone, so they show on whatever day a parent picks, even without listed hours. Hours that
are listed still count, and other places without hours (a library, a museum) show only under "Any time". Optional line for feature 02:
```gherkin
    And public parks, squares and playgrounds without listed hours count as open
```
