@mvp @party
Feature: Birthday party invitation with answers and food choices
  A parent hosts a child's birthday party. Invited families open one link (shared in the class
  WhatsApp group), see the invitation, say if their child comes and choose the child's food.
  No accounts: the link is the key. Only the host sees private notes such as allergies.

  Background:
    Given the host has created the party "Laia's birthday" for Laia turning 7
    And the party is on 2027-01-15 at 17:30 at "Salting Rubí"
    And the food choices are "Pizza", "Hot dog" and "Sandwich"
    And the invited children are "Pau", "Martina" and "Leo"

  Scenario: The invitation shows place, time and who is invited
    When a parent opens the party link
    Then they see "Laia is turning 7!"
    And they see the date "15 January 2027" and the time "17:30"
    And they see the place "Salting Rubí" with a link to a map
    And they see "Pau", "Martina" and "Leo" with "No answer yet"
    And they can add the party to their calendar

  Scenario: A parent says their child is coming and chooses the food
    When a parent opens the party link
    And they answer for "Pau": coming, food "Pizza"
    Then "Pau" shows "Coming" with "Pizza"
    And the food totals show "Pizza" 1

  Scenario: Brothers and sisters can come too
    When a parent opens the party link
    And they answer for "Martina": coming, food "Hot dog", with sister "Ona" eating "Sandwich"
    Then "Martina" shows "Coming" with "Hot dog"
    And "Ona" is listed as coming with "Sandwich"

  Scenario: A parent says their child cannot come
    When a parent opens the party link
    And they answer for "Leo": not coming
    Then "Leo" shows "Not coming"
    And the counts show 0 coming, 1 not coming and 2 waiting

  Scenario: A child who is not on the list can still answer
    When a parent opens the party link
    And they answer for a child not on the list called "Biel": coming, food "Pizza"
    Then "Biel" shows "Coming" with "Pizza"

  Scenario: Food must be chosen when the child is coming
    When a parent opens the party link
    And they answer for "Pau": coming, without choosing food
    Then they are asked to choose the food
    And "Pau" still shows "No answer yet"

  Scenario: A parent can change their answer
    Given "Pau" has answered coming with food "Pizza"
    When a parent opens the party link
    And they answer for "Pau": coming, food "Sandwich"
    Then "Pau" shows "Coming" with "Sandwich"
    And the food totals show "Pizza" 0

  Scenario: Allergies and notes are only for the host
    When a parent opens the party link
    And they answer for "Pau": coming, food "Pizza", note "No nuts please"
    Then the party page does not show "No nuts please"
    And the host sees "No nuts please" next to "Pau"

  Scenario: The host sets up the party without an account
    Given the host is logged in to the admin area
    When the host creates a party for "Laia" turning 7 on 2027-01-15 at 17:30 at "Salting Rubí"
    And adds the food choices "Pizza" and "Hot dog"
    And adds the invited child "Pau"
    Then the host gets a link to share and a ready WhatsApp message
    And the party page shows "Laia is turning 7!" and "Pau"

  Scenario: Nobody else can manage the party
    When someone who is not logged in opens the host page of the party
    Then they see "Page not found"

  Scenario: Party data does not live forever
    Given the party ended more than 14 days ago
    When a parent opens the party link
    Then they see "Page not found"
