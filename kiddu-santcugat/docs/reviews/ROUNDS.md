# Independent review rounds

This log is kept by the coordinator, following `.claude/skills/independent-review/SKILL.md`. A range
counts as **cleared** only when its last round meets the stop rule. Accepting or rejecting a finding
is Assel's decision. Where a row says "proposed", she hasn't decided it yet.

**Last cleared commit: none yet.**

| # | Date | Reviewer session | Range | Report | Verdict |
|---|---|---|---|---|---|
| 1 | 2026-12-20 | session_01Q95RvPjFDCkkMusy3z7wNf | features 18–20 and fixes up to 0a2643f | branch `claude/independent-review-2026-12-20` | 1 BLOCKER, 11 others |
| 2 | 2026-12-22 | session_01Q95RvQvZdpwnRP8pdr4rht | 0a2643f..d2e94aa, plus 908d978, c90df60, 764e011 | branch `claude/independent-review-2026-12-22` | 908d978 safe; MAJORs open (see below) |
| 3 | 2026-12-28 | session_01Q95RvS5rFpz4Ej27KMvQfR | 0a2643f..0d72b38 | branch `claude/independent-review-2026-12-28` (e2848a8) | FIX BEFORE REMINDING FAMILIES: 0 BLOCKER, 1 MAJOR, 7 MINOR |

## Round 1: what happened to each finding
| Finding | Outcome |
|---|---|
| 1 Notes readable with a copied guest id (BLOCKER) | fixed in 404979c, **reopened** by d2e94aa, fixed in 0d72b38 (the rule changed: the public page never renders a stored note) |
| 2 Photo cleaner kept hidden pictures and blocks | fixed in 8d32158 |
| 3 Old groups/plans read back empty | proposed: rejected, because production has no `group:`/`plan:` keys (checked 20 Dec) |
| 4 Features 18–20 contradict feature 08; specs written by the builder | **Assel to decide** |
| 5a Test hooks could run on Netlify | fixed in 9735895 |
| 5b Deploy previews share the store | proposed: rejected, because the site is not linked to a repo and all deploys are production (checked 20 Dec) |
| 6 Anyone with the link can change another family's answer | proposed: accepted until the party is over; revisit when parties and playdates are merged |
| 7 Question over the limit reported as sent | fixed in 0d72b38 |
| 8 Cleanup runs in one request | deferred until after 2027-01-30; revisit when there are more than 50 parties or plans |
| 9 Hard-coded limits | deferred until after 2027-01-30 (party freeze) |
| 10 A fix without a failing-first test | accepted; every fix since has one |
| 11 The daily cap is read-modify-write | deferred until after 2027-01-30 |
| 12 Coverage gaps | deferred until after 2027-01-30 |

## Round 2: NOT YET TRIAGED by the coordinator
Read the report itself. The coordinator hasn't verified these yet:
- 1 MAJOR: if the admin key is short, it can be guessed from a guest cookie.
- 2 MAJOR: after a form error the typed note is lost, and the page says the host has it.
- 3 MAJOR: 764e011 (not deployed) can undo a cancellation.
- 4 MAJOR (known as round 1 #6): anyone can remove or replace a note.
- Finding 5 onwards: MINOR, see the report.

## Round 3: what happened to each finding
The note and parent-name leak is confirmed closed (31 of 31 local probe paths showed nothing). The gate
on 0d72b38 passed: 101 unit, 115 browser tests. Party storage is unchanged.
| Finding | Outcome |
|---|---|
| M1 MAJOR: a second parent's note replaces the first parent's allergy note | **confirmed by the coordinator** (`noteToStore` keeps only the new note). Proposed: fix before reminding families. **Assel to decide** |
| 7 MINORs (answered-by name mix-up, two answers at the same moment, cookie-signing test gap, stale cookie pre-fills adults, JPEG APP0/APP14/ICC bodies, EXIF rotation dropped under 1 MB, test gaps) | not yet triaged one by one; none blocks the party |

## Deferred list (revisit triggers)
- Round 1 #8, #9, #11, #12: after 2027-01-30, when the party freeze ends.
- Round 1 #6, round 2 #4: when parties and playdates are merged.
