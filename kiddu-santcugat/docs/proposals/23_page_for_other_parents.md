# Proposal for Assel: the page parents send to other parents
Only Assel changes `features/` and `config/`. The page is built at `/ca/hola`, `/es/hola` and `/en/hola`; until the text below is
accepted, it is covered by `tests/ux/hola.spec.ts` and `tests/ux/phone.spec.ts`.

## features/23_page_for_other_parents.feature
```gherkin
@mvp
Feature: A page parents can send to other parents
  Scenario: What is on comes from the map
    Given events are published for this weekend
    When I open the page for other parents
    Then I see how many things there are to do this weekend, the same number as on the map
    And I see the next events, with a link to each

  Scenario: One tap to the map
    When I tap "See this weekend"
    Then I see the map with this weekend's plans, without an account

  Scenario: The demo film respects the visitor
    Given my phone asks for less motion
    When I open the page for other parents
    Then the film waits until I tap it

  Scenario: Passing it on
    When I tap "Send on WhatsApp"
    Then the message has a link to this page in my language
```

## Good to know
- The families and the birthday in the film and pictures are invented, and the page says so. The events in the film are real ones of
  January 2027. To film it again: `scripts/demo-video/` (`capture.mjs`, `render.mjs`, `pictures.mjs`), always on a local server.
- Nothing on the page counts visitors. Use the number of new plans and invitations to see whether it works.
