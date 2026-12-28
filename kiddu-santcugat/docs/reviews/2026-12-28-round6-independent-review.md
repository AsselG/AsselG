**Live version (0d72b38): FIX BEFORE NEXT SHARE**
**ef2ea32: SAFE TO DEPLOY.** Nothing above MINOR is open in it. Deploying it fixes both serious problems on the live page (L1, L2). N1 is one sentence of text and is worth correcting first.

# Independent review, round 6 (2026-12-28)

- Subject: `586cc01..ef2ea32`, one commit (ef2ea3264d7c56ecbebb743b0d7b68a9ab733427). `0d72b38..586cc01` was read for interactions only and was not reviewed again line by line.
- Count in ef2ea32: 0 BLOCKER, 0 MAJOR, 4 MINOR (3 INTRODUCED, 1 PRE-EXISTING).
- Count on the live version only, both gone in ef2ea32: 1 BLOCKER, 1 MAJOR.
- Gate, run once on ef2ea32: exit 0. Typecheck clean, **137 unit tests in 18 files passed, 130 browser tests passed**, none failed.
- All testing was local, in Chromium. No request went to production, Netlify or Blobs.
- Probes: `probes/round6-probe.mjs` (P1-P10) and `probes/round6-probe-b.mjs` (Q1-Q3).

## The uncomfortable part
[Certain] The live code replaces a child's allergy note when a second parent writes a note, and shows no sign of it.
[Guessing] Whether this has already happened to a real family is unknown; I did not look at production.
A deploy stops new losses but **cannot bring back a note that was already replaced**. The host should ask each family that is coming about allergies directly.

## Live version only (fixed by deploying ef2ea32)

### L1 - BLOCKER - A second parent's note replaces the first parent's allergy note
CONFIRMED, PRE-EXISTING. This is round 3 M1. I rank it BLOCKER because this round's brief puts a silently lost allergy note at that level.
- Where: `app/api/party/[id]/answer/route.ts` and `keepEarlier` in `lib/party-logic.ts`, at 0d72b38.
- Steps: (1) Mum answers for Pau with the note "Nut allergy". (2) Dad opens the same link on his phone, picks Pau and writes "Picked up 19:30". (3) Dad sends.
- P8 output: `note: 'Picked up 19:30'`, sister gone, adults 0. The host row reads "Pau answered by Marta Picked up 19:30", so the host also sees the wrong author.
- In ef2ea32 (P6): `note: 'Nut allergy · Picked up 19:30'`, with the sister and 2 adults kept.
- Fix: deploy ef2ea32.

### L2 - MAJOR - A phone that once answered for a child can read the number of adults sent later
CONFIRMED, PRE-EXISTING. It is one number, with no name or note, so I rank it below L1. Under a strict reading of the brief ("any private data") it would also be a BLOCKER. The action is the same.
- Where: `app/[lang]/party/[id]/page.tsx` at 0d72b38 (`defaultValue={own?.adults ?? 0}`). The cookie stays valid after another phone answers.
- Steps: (1) Anyone with the link answers for Pau. (2) Pau's family answers with 3 adults. (3) The first person opens the page again.
- Q3 output: live page `value="3"`; ef2ea32, same cookie and store: no value. Neither page contained the note or the parent's name.
- Fix: deploy ef2ea32.

## Findings in ef2ea32

### N1 - MINOR - The help text tells a family to leave the field empty when nobody stays, but empty keeps the old number
CONFIRMED, INTRODUCED.
- Where: `lib/i18n.ts:110`, `:255`, `:399` (`partyAdultsKeep`), shown at `app/[lang]/party/[id]/page.tsx:167`. The rule is `lib/party-logic.ts:242`.
- Steps: (1) A parent answers with 2 adults. (2) Plans change and nobody will stay. (3) The parent reads "Leave it empty if nobody stays, or to keep the number already sent", leaves it empty and sends.
- P1 output: the parent sees "Thank you! Pau is on the list." The host still sees `2`.
- Harm: the host expects two adults who will not be there. The parent cannot notice, because the number is never shown back.
- Why not MAJOR: it needs a change from some adults to none, and it affects a head count, not a note. It is the mirror of round 5 M2, which was MAJOR because any untouched form erased the number.
- Test gap: the new test types `0`, so it never follows the sentence on screen.
- Fix: say "Write 0 if nobody stays. Empty keeps the number already sent." in ca, es and en.

### N2 - MINOR - After a "no", "keep the number already sent" is not true
CONFIRMED, INTRODUCED. Storing 0 on a "no" is older; the empty field that hides it is new.
- Where: `lib/party-logic.ts:114` and `:133` store 0 adults for a "no"; the text is the one in N1.
- Steps: (1) A parent answers yes with 2 adults. (2) Sends "no". (3) Sends "yes" again and leaves adults empty.
- P2 output: `adults: 0` after the last step. The sister is gone too, but that is visible in the form and the public list. The note and the parent's name stay.
- On 586cc01 the same phone saw a 0 in the field, so it could correct it.
- Fix: no storage change is needed. When the child's public status is "no", show a text asking for the number again. The status is public, so this reveals nothing.

### N3 - MINOR - Choose another child, leave the page, press Back, choose the first child: the sister is removed
CONFIRMED in Chromium, INTRODUCED. Other browsers not tested.
- Where: `components/AnswerCheck.tsx:43-53`. The emptied fields come back after Back, but `seenFor` and `seenSib` are switched on again. The server then reads the empty fields as "taken out".
- Steps: (1) A parent who already sent Pau with sister Ona opens the form. (2) Chooses Jan. (3) Opens another page and presses Back. (4) Chooses Pau, yes, Pizza, and sends.
- P3: after Back, `sib: '', seen: 'seenFor:on,seenSib:on'`. Stored: `sib: ''`. The note, the name and the 2 adults stay.
- Q2 control: 586cc01 keeps `with Ona (Pasta)`; ef2ea32 lists nobody.
- Harm: one child and one meal missing from the host's totals. The public list shows it, but nobody is told.
- Fix: when the page is shown, compare the chosen child with `filledFor`. If they differ, or the sibling fields no longer match what the server filled in, switch the "seen" fields off.

### N4 - MINOR - Changing the child before the scripts load still carries the first child's answers over
CONFIRMED, PRE-EXISTING. The commit fixes the normal case; the review log says it needs JavaScript.
- Where: `components/AnswerCheck.tsx:42-53`. The listener only sees changes made after it starts.
- Steps: (1) A parent who answered for Pau opens the page on a slow connection. (2) Chooses Jan before the scripts arrive. (3) Sends.
- P4 output: Jan is stored with `food: 'Pizza', sib: 'Ona'`, so Ona is counted under both children. No private field is carried over.
- Fix: run the same check once at start: if the chosen child is not `filledFor`, empty the fields then.

## What the commit claims
| Claim | Result |
|---|---|
| Adults starts empty for everyone | [Certain] True for no cookie, own, bare id, forged and other-child cookies, in three languages (Q1) |
| Empty keeps the number already sent | [Certain] True for yes to yes (P1, P6). Not after a "no" (N2) |
| Another child empties the first one's answers, never the note | [Certain] True once scripts have loaded. Exceptions: N3, N4 |
| The form says to write the parent's name each time | [Certain] Present in ca, es, en |
| Privacy page: number of adults, and what stays of a class | [Certain] Matches the code. `leaveGroup` and `deleteFamily` in `lib/social.ts` never delete `group:` or `invite:` |
| No change to what is stored for a party | [Certain] No storage, route or merge file changed. The live version and ef2ea32 write the same 11 fields (P6) |

## Families who answered on the live version and come back (P6, P7)
- [Certain] Note, sister and number of adults are kept. The name must be written again, and the form says so.
- [Certain] They cannot remove an old note until they answer once more; the option is not offered.
- [Certain] A page opened before the deploy and sent after it still sends the old form's 0, so the number of adults becomes 0. The note and the sister stay (P7). The live version does the same today. It ends when old tabs are closed.

## Checklist
| Item | What I ran or read | Result |
|---|---|---|
| 1 Private stays private | Q1: 215 responses (5 cookies, 7 addresses, 3 languages, HTML and page data, calendar file) fetched with different adults, name and note | [Certain] 0 contain a private word. 0 differ once Next's random ids and piece order are removed. Control: 210 of 210 pages differ when a public field changes |
| 1 Redirects | P5: a stranger's answer against three stored states, with and without "remove" | [Certain] Same reply every time. The new-child path, questions and logs were not probed again; this commit does not touch them |
| 2 Ids are public | Bare id, forged signature, another child's signature (Q1) | [Certain] Fine |
| 3 No child data, cookies, location | Read the diff | [Certain] No new field or cookie. The conflict with features 18-20 still waits for Assel |
| 4 Photos | Not touched | Gate only |
| 5 Host and admin areas | Not touched | Gate only |
| 6 Party storage | Diff of storage files; stored fields compared (P6) | [Certain] Unchanged |
| 7 live-party.test.ts | `git diff` for both ranges | [Certain] Empty; passes |
| 8 Ordinary use loses nothing | P1-P4, P6, P7, P9 | [Certain] No note was lost in any of them. Exceptions: N2, N3 |
| 9 Deletion promises | Not touched; privacy text read | [Certain] Text matches the code |
| 10 features and config | `git diff` for both ranges | [Certain] Empty |
| 11 Steps not weakened | `git diff` for both ranges | [Certain] No change in this commit. In the wider range the whole-row check excludes only the parent-name line, as the changed rule requires |
| 12 Failing test first | Ran `answer.spec.ts` from ef2ea32 against the app at 586cc01 | [Certain] The three new or changed tests fail for the right reason (adults showed "2"; food stayed "Pizza"; no name help). The other 4 pass |
| 13 Values from config | Read the diff | [Certain] No new limit. The older `max={4}` still waits for Assel |
| 14 Test hooks | Not touched | Gate only |
| 15 AI output | Not touched | Gate only |
| 16 Gate | `npm run gate`, `--trace off` | [Certain] 137 + 130 passed |
| 17 No lost updates | No write path changed | Gate only |
| 18 Phone | P10 at 320px in ca, es (dark), en; gate's size and axe checks; looked at the Catalan picture | [Certain] No sideways scroll, fields 46px high, texts in three languages. Only the wording is wrong (N1) |

"Remove the notes" ticked and then another child chosen (P9): [Certain] nothing is removed for either child.

## Limits of this review
- Only Chromium was used. Safari on iPhone may restore forms differently, so N3 and N4 may look different there. [Guessing]
- L1 and L2 were proved on the code at 0d72b38, which the brief says is live. I did not check production.
