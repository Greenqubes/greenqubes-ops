# Person-in-Charge required, moved into Job Details, blank for schedulers

**Date:** 2026-12-10
**Status:** LIVE on production 2026-12-10 17:47 SGT (`f6883eb`). What's new entry dated 2026-12-10.
**Migration:** none.

## What Nic asked for

1. Some jobs are created by the scheduler, who does not change the Person-in-Charge from his own name. Move the field somewhere more visible.
2. When the account's role is scheduler, do not pre-fill Person-in-Charge. Leave it empty.
3. Make the dropdown required when it is empty.
4. Follow-ups during the session: Sub POC / Coordinators moves with it; then both sit between Punctuality and the Production ready / DO issued tickboxes.

Assumptions stated to Nic and not objected to: a plain admin counts as scheduler (so also blank); existing jobs are untouched; Duplicate by a scheduler also starts blank.

## What was built

**The move.** Person-in-Charge and Sub POC / Coordinators left the Team card on both job forms (`NewJobShell`, `JobDetailShell`). `CoreSection` gained a `beforeFlags` slot, rendered between Punctuality and the Production ready / DO issued row, and both forms pass the two fields through it. The Team card now starts at Notes. On the edit form the installer's read-only Person-in-Charge box and the × reset button moved with it unchanged.

**Blank for schedulers.** New Job defaults `sales_poc_id` to `''` when `role === 'scheduler'` (`getEffectiveRole` returns scheduler for a plain admin) and inserts `null` instead of falling back to the creator. `/api/jobs/[id]/duplicate` does the same. Every other role still gets their own name.

**Required.** `sales_poc_id` joined `REQUIRED_JOB_FIELDS` in `src/lib/utils/job-form-rules.ts`. It is listed last because the list order must match screen order: the form scrolls to the first gap. Through `missingForStage` this covers the forms' Save as Ongoing and Push to Schedule, the `/stage` route (Draft → Ongoing) and the To arrange actions, both of which already selected the column. A Draft still saves without it. The field shows the usual red "* This field is required" and carries `data-required-field="sales_poc_id"`.

## Checks

- Type check, every test file and the production build passed for the first commit; type check and every test file for the second (Vercel built it for the preview and production).
- Live database, read-only: no open job had a null Person-in-Charge, so the new rule blocked nobody's existing job. `jobs.sales_poc_id` was already nullable.
- The Draft handover path (`/api/jobs/[id]/handover`) accepts a job whose original Person-in-Charge is null.
- Tests updated: the required-fields order in `job-form-rules.test.ts` and `job-stage-rules.test.ts`, plus a case for a missing Person-in-Charge.
- Not clicked through in a browser by Claude.

## Commits

- `992ab0e` — the move to the top of Job Details, blank for schedulers, required.
- `f6883eb` — the two fields placed between Punctuality and the tickboxes; Person-in-Charge flagged last.
- `2fe46ea` — session-end docs and the What's new entry.

## Left open

- Existing jobs that carry the scheduler's name were not changed. Nic to decide whether to fix them.
- Jobs the scheduler creates through the assistant chat: not checked whose name they get.
- `/submit` (Push to Schedule) has no server-side required-field check, for this field or the other six. The form enforces it.
- "Person-in-Charge" and "Sub POC / Coordinators" are English-only labels, as before.
- AI importance question skipped this session (Nic's call).
