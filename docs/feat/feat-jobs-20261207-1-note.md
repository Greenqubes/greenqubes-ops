# Anyone as driver, Unassigned tab counts support crew, designer review fixes

**Date:** 2026-12-07
**Status:** LIVE on production 2026-12-07 17:26 SGT (`8cceef3`). What's new entry dated 2026-12-07.
**Migration:** none.

## What Nic asked for

1. A review of the designer work on `dev` since `321cb35`: the 24 Nov "designers at every stage, soft brief pop-up" change and the 4–5 Dec "designer or None" follow-up.
2. From the scheduler: the option to pick any user as a job's driver.
3. From the scheduler: jobs that already have people on them, but no driver yet because it is not confirmed, were flooding the new Unassigned tab.
4. After a refresher on the review, a go-ahead to fix its first two findings.

## What the review found

1. `POST /api/jobs/[id]/designers` checked the caller's role and that they could see the job, but not whether they may edit it or whether it was completed. Fixed.
2. To arrange's Client OK did not check the designer-or-None rule, so a job whose designers were cleared after Ready could reach the schedule with neither. Fixed.
3. `fieldBorder(false)` in `DesignBriefSection.tsx` is dead code. Left as is.

## What was built

**Anyone as driver.** Both job forms (`JobDetailShell`, `NewJobShell`) have a "Show everyone" / "Drivers only" switch beside the Drivers heading, for schedulers only. Switched on, the Drivers grid adds everyone from `getSupportUsers` (every user except HR and the AI account). Whoever is already on the job's main crew stays listed with the switch off, so they can be taken off. Picking someone as a driver removes them from Support crew on that job; the edit form now does this in `toggleFormal`, as the new-job form already did.

Nothing on the server changed for this. `/assign-installers` never checked the Driver tick, the clash check goes by the job row (`is_sub_installer`), not the person, and `buildBands` in `driver-board.ts` already gives an assigned non-driver a container below the regular drivers.

**Unassigned tab.** `StageJob.hasDriver` became `hasCrew`: any `job_assignees` row that is not a suggestion, driver or support. `unassignedBySales` in `src/lib/utils/my-jobs.ts` uses it. On the live data that day, 3 of the 6 listed jobs had confirmed support crew and dropped off.

**Designer locks on the server.** `designersEditable(viewer, job)` in `src/lib/utils/job-stage-rules.ts`: never on a Completed job; on an Ongoing job only those `canEditAtStage` allows (creator, sales PIC, coordinators on it, schedulers, admin). The designers route reads the job once through the caller's own session (which keeps Draft privacy) and answers 403 when the rule says no.

**Client OK.** `clientOk` in `src/lib/arrange/actions.ts` checks `designerChoiceMade` after the required-fields check and answers 422 `designer_choice`, which the To arrange card already translates.

## Checks

Type check, all 98 test files and the production build passed. New test cases: four for `designersEditable` in `job-stage-rules.test.ts`; the Unassigned case in `my-jobs.test.ts` renamed to `hasCrew`. Neither change was clicked through in a browser by Claude.

## Left open

- The 4pm "jobs still to arrange" Telegram still wants a driver, so it lists jobs the Unassigned tab now skips. Nic to decide whether it should follow.
- Once a support-only job leaves the tab, only the driver board's Unassigned container shows it still needs a driver.
- "Show everyone" / "Drivers only" are English only, like the "Drivers" heading.
- Review item 3 (dead `fieldBorder(false)`).
- The 2 Ongoing jobs created before the designer-or-None rule still have neither; they are asked at their next push or Client OK.
