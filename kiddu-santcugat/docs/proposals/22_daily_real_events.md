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

## config/sources.yaml (add the first, replace `osm-playgrounds` with the second)
```yaml
    - id: ajuntament-families-rss
      name: Ajuntament de Sant Cugat - whole agenda, events for families (RSS)
      type: rss
      url: https://www.santcugat.cat/download/agenda.rss
      enabled: true
      titles_with: [famili, infant, infantil, nens, canalla, titelles, contes, reis, patge, patgessa, fanalets, trenet, cinema de nadal, una hora de magia]
      titles_without: [va x tu, va per tu, joves, adults, sorteig, conferencia, xerrada]
      note: Official feed, checked 2026-12-28. The Three Kings parades, the Royal Page and the family film festival are only here, not in "Infantils".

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
    And the opening hours say "not specified"
```

## One decision for you: parks when a parent picks a day
Feature 02 says a day filter shows "places open in that period". Almost no park in OpenStreetMap has opening hours, so in a try-out with
real data 24 of 25 parks were hidden under "This weekend" and only visible under "Any time". The code follows your scenario as written.
If you want them shown, change that line of feature 02 to:
```gherkin
    Then I only see events happening in that period, places open in that period, and outdoor places whose hours are not specified
```
