# Design Load: "Not scored" bars were invisible

**Date:** 2026-12-14
**Status:** LIVE on production 2026-12-14 16:13 SGT (`7089a60`). What's new entry live with `92606ce`.
**Migration:** none.

## What Nic asked for

"Fix fcfs color disappearing", with a screenshot of a blank gap in one designer's column. The screenshot is the Design Load board (designer names along the bottom), so the fix was made there.

## Cause

A job with no due date or no AI score is "Not scored" (urgency level 0). Its bar colour was `bg-muted/40`. The theme colours in `tailwind.config.ts` are bare `var()` strings, so slash-opacity on them has never compiled: the bar had no background at all. It still took up space and still opened its bubble on hover, which is why the gap showed a job card ("Due: —") beside nothing.

Same family as `bg-green`, `bg-ink/95` and `ring-X/20` (see CONTEXT.md, 2026-09-04 and 2026-09-14).

## Fix

One line in `src/lib/utils/design-urgency.ts`: level 0's `barClass` is now `bg-[color-mix(in_srgb,var(--muted)_40%,transparent)]`, the same 40% grey that was intended, working in light and dark. `URGENCY_META` is the single source for the bars, the legend, My Jobs and the admin AI Scores summary, so all of them follow.

## Checks

- The new class is present in the built stylesheet; `bg-muted/40` is not (Tailwind CLI run against the real config).
- Type-check clean.
- Dev preview and production each matched by `/api/version` hash.
- Not done: nobody on this side looked at the real page. Nic to glance at the live board (on his checklist).

## Commits

- `7089a60` fix(design-load): unscored bars were invisible. dev, then the same sha to main.
- `92606ce` session docs + What's new (14 Dec, "Fixed": one line).

## Left open

- **The first push to main carried five older dev commits** that had not reached main: `6ebc6a7` (old plain jobsheet layout removed), `8807025` + `d45dec4` (a jobsheet starting line and its revert), and two docs commits from the Muse session. Flagged to Nic; whether `6ebc6a7` had been preview-tested was not checked. The Greenqubes Jobs sheet is on his checklist to glance at.
- **Same dead class elsewhere, not fixed:** `bg-muted/10` on the empty-designer placeholder in `DesignerBar.tsx`, and on the "low" severity tag in `BugReportButton.tsx` and `BugReportsTab.tsx` (also `border-muted/30`).
- **Session start was partial:** `docs/plan.md` and `docs/CONTEXT.md` were read in part (they are too long to read whole in one go), and the previous session note was not opened. AI importance question skipped at Nic's request.
- Two auto-fixer items from 11 Dec still wait for a session (nos. 31 and 32): the Person-in-Charge and Add coordinator lists are cut off by the Job Details box; the fix is to float both lists on top of the page like the time picker.
