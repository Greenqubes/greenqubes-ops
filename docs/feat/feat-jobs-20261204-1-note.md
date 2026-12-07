# Designer or None required, Unassigned tab, phone-size My Jobs panel

**Dates:** 2026-12-04 → 05
**Status:** LIVE on production 2026-12-05 10:46 SGT (`4215545`). What's new entry dated 2026-12-05.
**Migration:** 0074 (`jobs.no_designer boolean not null default false`), applied before the code.

## What Nic asked for

1. A third button, "Unassigned", on the scheduler's My Jobs panel: a count of jobs on the schedule with no driver yet, listed under every sales person's name as fold-down headings.
2. The design brief description no longer required; designers pickable on a Draft; a "None" card in the Designers row, because some jobs need no designer. Asked whether the choice should be required, Nic chose: "a required choice since its for clarity. enforce this is better."
3. After phone testing: the My Jobs panel should cover the whole screen on a phone, with bigger text and buttons, and the three buttons equal width (PC too, with the panel a little wider).

## What was built

**Designer choice (one rule).** `designerChoiceMade(designerCount, noDesigner)` in `src/lib/utils/design-brief-rules.ts`. A job needs at least one designer, or None. It is checked on screen and again on the server at:

- Draft → Ongoing: `src/app/api/jobs/[id]/stage/route.ts`
- Every push to schedule, from Drafts or Ongoing: `src/app/api/jobs/[id]/submit/route.ts`
- Ready to install: `src/lib/arrange/actions.ts`

The server answers 422 `designer_choice`; the screen shows "Pick a designer, or None, in the Design brief first" and scrolls to the brief card.

**None.** Saved through the existing designers route (`POST /api/jobs/[id]/designers` with `none`). Picking a designer clears None and the other way round. The tile is the last one in `DesignerGrid`.

**Unassigned tab.** `unassignedBySales` in `src/lib/utils/my-jobs.ts`: scheduled jobs whose last day is today or later and that have no confirmed non-support crew (`StageJob.hasDriver`). Every sales person is listed even with nothing under them; other PICs (coordinator, scheduler) and "no PIC" are appended only when they have jobs. Scheduler and admin only.

**Phone panel.** `MyJobsPanel` is full width below laptop size with its own ✕ and larger text; on a PC it is 320px (was 288px), and `ScheduleShell` / `StageListShell` leave the same room.

## What testing found

Nic found that a scheduled job moved back to Ongoing and pushed again was not asked for a designer. The rule had only covered jobs leaving Drafts. It now covers every push to schedule and Ready to install.

## Went live with this

`945e022` (designers pickable at every stage, the brief as a pop-up, designers told only once the job is Ongoing or Scheduled) was on `dev` but not production until this release.

## Left open

- To arrange "Client OK" does not check the designer choice. Jobs already in To arrange can reach the schedule without it.
- On a phone, the bug and assistant round buttons float over the open panel.
- The installer's look-only designer row has no None tile.
- Names folded shut in the Unassigned tab reopen on reload.
- Older Ongoing jobs with no designer are asked once, the next time someone pushes them.
