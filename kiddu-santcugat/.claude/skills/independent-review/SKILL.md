---
name: independent-review
description: "Kiddu's gate before code reaches families: a fresh session that never saw the build reviews a git range against the owner's checklist (checklist.md). Use before every production deploy, after every fix a round found, and whenever someone asks for an independent review. The building session runs this skill to start and triage a round; it never reviews its own work."
---

# Independent review (Kiddu Sant Cugat)

**The session that wrote the code never clears it.** Neither does a session that wrote a competing
fix for the same bug, or a subagent, fork or resume of either. A reviewer is a brand-new session that
reads the code and tries to break it. The checklist it works through is the owner's:
[`checklist.md`](checklist.md). Only Assel changes that file.

Why this is strict: on 20–22 Dec 2026 one privacy bug (families' allergy notes on the party page)
was "fixed" twice by the builder and reopened once, each time with green tests the builder had
written. Only fresh reviewers found it. See [Lessons](#lessons-from-this-project).

## When a round is required
- Before every production deploy, including a one-line fix. Copy-only changes (wording, labels,
  links, with no logic, data or permission change) may skip it **only if Assel agrees each time**.
- After fixing anything a round found. A fix is new, unreviewed code, so it gets its own round.
- Before reminding families or sharing a link more widely after a privacy fix.
- A deploy that cannot wait (a live leak) may go out first. The round then runs the same day, and
  Assel is told the deploy happened before review.

## 1. Compute the subject from git (the coordinator does this)
```bash
git fetch origin
git log --oneline <last cleared commit>..HEAD   # everything since the last round cleared
git status --porcelain -uall                    # must be empty: review a still, committed tree
```
- `<last cleared commit>` is the newest commit a round cleared in `docs/reviews/ROUNDS.md`. If none
  has been cleared, use the deployed commit's parent range back to the last reviewed point. Never
  shrink the range by hand to make it fit.
- Push the branch first, so the reviewer clones exactly that state.
- Later rounds review only the commits since the previous round. Name the wider range as context to
  read for interactions.

## 2. Start the reviewer
Use `create_session` (claude-code-remote) with:
- `source_url` = this repo, `source_revision` = the build branch;
- `outcome_branch` = `claude/independent-review-<YYYY-MM-DD>`;
- `prompt` = the brief below.

Then schedule a check-in with `send_later` (about 3 hours), because a session that finishes cleanly
may not report back. Never poll in a loop.

### The brief: these parts, in this order, and nothing else
1. **What Kiddu is**, in two sentences. Point to `CLAUDE.md`, `features/`, `config/` and this skill's
   `checklist.md`. Name the trust boundaries: public invitation and plan pages (anyone with a link),
   the host link (secret key), the admin area (admin key), the Netlify Blobs store (one site-wide store).
2. **The subject**: the exact `git log --oneline` range, one line per commit, saying what each commit
   claims. Say which earlier range is context only.
3. **Who uses it, and what stays serious however rare the trigger**: real parents on phones, links
   shared in WhatsApp groups. Any family's private data reaching another family or the public is
   BLOCKER-level, even if it takes editing a cookie.
4. **The job**: "Work through every item of `checklist.md` that the range touches. For each one,
   say what you ran or read, and the result. Then find anything else that would harm a family." Ask
   for the literal triggering steps and who performs them. Ask for each finding to be labelled
   INTRODUCED or PRE-EXISTING.
5. **The output and hard limits**, copied from [Reviewer rules](#reviewer-rules) below.

Do **not** put in the brief: your own suspicions, earlier findings, your argument for the design, or
"do you approve?". A reviewer asked whether it approves will say yes.

## Reviewer rules
(The brief copies these.)
- **No requests to production** while a real event is live (the party freeze in `CLAUDE.md`): no GETs
  either, and no Netlify API or Blobs. All testing is local (`npm run dev`, `KIDDU_STORE_DIR`, the gate).
- **No fixes.** Don't change app code, tests, `features/` or `config/`. Describe the fix in words.
  The only files you add are the report and probes under `docs/reviews/`.
- No deploys, merges or pull requests, and no messages except the final one.
- Never print secrets or env values.
- Run `npm run gate` once on the subject's last commit (Playwright with `--trace off`) and report the
  numbers.
- To prove a test fails without its fix, revert the fix locally and run the test. Say which ones
  you actually ran.
- Report: `docs/reviews/<YYYY-MM-DD>-independent-review.md`, starting with a verdict line:
  `SAFE TO KEEP LIVE` / `FIX BEFORE NEXT SHARE` / `TAKE THE PAGE DOWN`. Findings are ranked
  BLOCKER / MAJOR / MINOR. Each finding has:
  - what is wrong;
  - `file:line`;
  - the steps and who performs them;
  - the probe or test you ran, with its output;
  - CONFIRMED or PLAUSIBLE, and INTRODUCED or PRE-EXISTING;
  - the fix, in words.

  Then list every checklist item you checked and found fine. Tag claims [Certain] / [Likely] / [Guessing].
- Commit, push to the outcome branch, send ONE `send_message` to the build session (verdict, count per
  severity, one line per BLOCKER/MAJOR, report commit id), then stop.

## 3. When the report arrives (the coordinator does this)
Severity labels and "CONFIRMED" are the reviewer's claims, not results.
1. **Question zero**: in one sentence, what actually goes wrong for a family? If it doesn't sound bad
   read aloud, it isn't a fix.
2. Check it against the code by hand. Then reproduce it with a test that **fails** on the current
   code, before any fix. If you can't make it fail, record the finding as disproved.
3. **A second finding in the same mechanism changes the rule, not the case.** Write the rule the code
   follows now in one sentence, then change that sentence (e.g. "the public page never renders a
   stored note", not "this path no longer pre-fills it").
4. Accepting or rejecting a finding is **Assel's decision** (CLAUDE.md, "What never delegates"). Bring
   her each finding: your verdict, the evidence, and the decision she needs to make.
5. Every fix lands with its failing-first test and goes through the full gate, then **a new round on the
   fix commits only**.
6. Record the round in `docs/reviews/ROUNDS.md`: round number, range, verdict, per finding what happened
   (fixed in <commit> / rejected because ... / deferred until <trigger>), and the commit it cleared.

**Stop rule**: a range is cleared when the last round found nothing above MINOR that this range
introduced, no BLOCKER or MAJOR of any age is open, and nothing was changed after that round.
MINORs go on the deferred list in `ROUNDS.md` with a revisit trigger. They don't open a new round.

## Lessons from this project
These are the reasons for the rules above, so judge the edge cases by them.
- **20 Dec, round 1**: the guest cookie held a guest id that the page itself prints, so anyone with the
  link could read another family's allergy note. The builder's tests never tried a copied id.
- **20 Dec**: the reviewer of round 1 then wrote a fix of its own, so it could no longer judge either
  fix. From now on: *reviewers describe fixes, never write them.*
- **20 Dec, d2e94aa**: the builder's follow-up ("an empty note keeps the old one") handed a validly
  signed cookie to anyone who sent a blank answer. That reopened the leak. The builder's own browser
  test performed exactly this attack but never looked at the attacker's screen. *An attack test must
  check what the attacker sees.*
- **22 Dec**: the fix that held changed the rule ("the public page never shows a stored note"), not the
  case. *Second finding, same mechanism → change the rule.*

Parts adapted from the `independent-review` skill in phuryn/product-engineering (MIT, © 2026 Pawel Huryn).
