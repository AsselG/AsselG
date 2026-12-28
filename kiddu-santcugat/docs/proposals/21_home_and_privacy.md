# Proposal for Assel: home page and privacy notes
Only Assel changes `features/` and `config/`. The pages are built; until the text below is accepted, they are covered by
`tests/ux/home.spec.ts`.

## features/21_home_and_privacy.feature
```gherkin
@mvp
Feature: An introduction for new families, and clear privacy notes
  Scenario: A new visitor sees what Kiddu is for
    Given Kiddu does not know me on this phone
    When I open the home page
    Then I see "It takes a village. Not 47 messages." above the map
    And I can start an invitation without an account

  Scenario: One tap turns the class chat into an answer
    Given I see the introduction
    When I tap "Tidy it up"
    Then the example chat becomes one card with who is coming and the food

  Scenario: Families who already use Kiddu go straight to their events and the map
    Given I have a family profile or an event on this phone
    When I open the home page
    Then I do not see the introduction

  Scenario: Privacy notes in plain words
    When I open the privacy notes from any page
    Then I see what is kept, who sees it and when it is deleted
    And the number of days is the one in the site config
```

## config/site.yaml
```yaml
privacy:
  contact: "<an email address made for Kiddu>"   # shown publicly on /privacy
```
