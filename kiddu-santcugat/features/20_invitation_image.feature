@mvp @events
Feature: Invitation image
  The host can add a picture to the invitation (a card they designed, a drawing, a photo).
  It shows at the top of the invitation and in the link preview when the link is shared.
  Pictures are cleaned: location and camera data are removed before anyone can see them.
  The picture is deleted together with the event.

  Scenario: The host adds an invitation image when creating the event
    Given a parent is creating a birthday party
    When they fill in Laia turning 7 on 2027-01-15 at 17:30 at "Salting Rubí"
    And they add the invitation image "invitation.png"
    And they create the event
    Then the invitation shows the image
    And the link preview of the invitation uses the image

  Scenario: Only pictures can be added
    Given a parent is creating a birthday party
    When they fill in Laia turning 7 on 2027-01-15 at 17:30 at "Salting Rubí"
    And they add the invitation image "notes.txt"
    Then they are told only pictures can be added
    And the name and place they typed are still there

  Scenario: Location data is removed from photos
    Given a parent is creating a birthday party
    When they fill in Laia turning 7 on 2027-01-15 at 17:30 at "Salting Rubí"
    And they add the invitation image "photo-with-gps.jpg"
    And they create the event
    Then the image guests can open has no location or camera data

  Scenario: The host changes and removes the image later
    Given a parent has created a birthday party
    When the host sets the invitation image "invitation.png"
    Then the invitation shows the image
    When the host removes the invitation image
    Then the invitation shows no image

  Scenario: The image is deleted with the event
    Given a parent has created a birthday party
    And the host sets the invitation image "invitation.png"
    When the host deletes the event
    Then the image can no longer be opened

  Scenario: Date fields fit side by side on a phone
    Given a parent is creating a birthday party
    Then no field overlaps another
