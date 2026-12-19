@mvp @events
Feature: A parent creates an event without an account
  Any parent can create a birthday party from the home page (the map). They get two links:
  the invitation to share once, and a private host link to manage the event. The event page
  replaces the group chat: answers, food, updates from the host and answered questions live
  there, so nobody has to follow another chat. Businesses will create events later.

  Scenario: Create an event from the home page
    Given a parent is on the home page
    When they tap "Create an event"
    Then they can choose "Birthday party"
    And events for businesses are shown as coming soon

  Scenario: A parent creates a birthday party without an account
    Given a parent is creating a birthday party
    When they fill in Laia turning 7 on 2027-01-15 at 17:30 at "Salting Rubí"
    And they add the food choices "Pizza" and "Hot dog" and the guests "Pau" and "Martina"
    And they create the event
    Then they see "Your event is ready"
    And they get an invitation link to share and a private host link
    And the invitation shows "Laia is turning 7!" with "Pau" and "Martina"

  Scenario: Missing details are pointed out
    Given a parent is creating a birthday party
    When they create the event without a date
    Then they are told the date is missing
    And what they typed is still there

  Scenario: The host manages the event from the same phone
    Given a parent has created a birthday party
    When they open the invitation
    Then they see a button to manage the event

  Scenario: The private host link works on another phone
    Given a parent has created a birthday party
    When they open the private host link on another phone
    Then they can manage the event there

  Scenario: Guests cannot manage the event
    Given a parent has created a birthday party
    When a guest opens the invitation
    Then they see no button to manage the event
    And the host page without the host link shows "Page not found"

  Scenario: Updates from the host instead of group chat messages
    Given a parent has created a birthday party
    When the host posts the update "Please bring grip socks"
    Then guests see "Please bring grip socks" in the updates on the invitation

  Scenario: Questions go to the host, answers go to everyone
    Given a parent has created a birthday party
    When a guest asks "Is there parking?"
    Then other guests do not see "Is there parking?"
    And the host sees the question "Is there parking?"
    When the host answers "Yes, free parking at the door"
    Then guests see "Is there parking?" answered with "Yes, free parking at the door"

  Scenario: Guests who answered see that the time changed
    Given a parent has created a birthday party
    And a guest answered for "Pau": coming, food "Pizza"
    When the host changes the start time to 18:00
    Then that guest sees that the time changed to "18:00"

  Scenario: The calendar entry follows changes
    Given a parent has created a birthday party
    When the host changes the start time to 18:00
    Then the calendar subscription on the invitation starts at 18:00

  Scenario: Your events are on the home page
    Given a parent has created a birthday party
    And a guest answered for "Pau": coming, food "Pizza"
    When the host opens the home page
    Then they see the event under "Your events" as the host
    And the guest sees the event under "Your events" as invited
