# Group by client, month view titles and day pop-up, Show my jobs, installer Tomorrow and Drivers view

**Date:** 2026-12-11
**Status:** LIVE on production 2026-12-11 18:47 SGT (`b25ebd0`). What's new entry dated 2026-12-11.
**Migration:** none.

## What Nic asked for

1. A tick box at the top right of the My Jobs panel that sorts jobs under client company, then client name. Stage sections stay; every role with the panel gets it. Follow-up: the new headings should fold.
2. Month view: job titles in each day box. Tapping a day opens a small pop-up of that day's jobs; tapping a job opens its page.
3. Sales and coordinators: a "Show my jobs" tick for the month view. Follow-up: put it on the same row as List · Drivers · Week · Month.
4. Installers: replace "Up next" with "Tomorrow".
5. Installers: a Drivers view, so they know which team to join after a job.
6. Drivers and Week views: the same date heading as the List view.

## What was built

**My Jobs panel** (`src/features/schedule/MyJobsPanel.tsx`). A "Group by client" tick on the title line, saved per device (`gq-my-jobs-by-client`, read after mount). Ticked, each stage section lists its jobs under company → client name, through `byClient` in `src/lib/utils/my-jobs.ts`: names match ignoring capitals and spacing, groups come in first-seen order so date order holds, and a blank company or name gets its own group. Both heading levels fold for the visit and open while searching. The scheduler's Unassigned tab uses the same grouping under each sales person.

**Month view** (`src/features/schedule/MonthView.tsx`, shared with `InstallerShell`). Up to three titles per day box, each with its punctuality colour on the left edge, then "+N"; the old dots are gone and the boxes are taller instead of square. Tapping a day with jobs opens the shared `Modal` listing title, start time and company; a job links to its page through the `jobHref` prop (installers pass `?from=installer`). "Open this day in the list" keeps the old drill-down, and an empty day still drills straight down.

**Show my jobs** (`ScheduleShell.tsx`). Sales and coordinators only, on the view-buttons row while Month is selected. It hands `MonthView` only `myJobs(...).scheduled`, the same "mine" as the panel, so the grid and the pop-up both narrow. It is not remembered. The view-buttons row now wraps instead of scrolling sideways, so the tick cannot sit off-screen on a phone.

**Date heading.** List, Drivers and Week share the date heading, the jump calendar and the Today button (`viewMode !== 'month'`). Month keeps the month label. Arrow steps are unchanged.

**Installer.** The `next` tab lists jobs starting tomorrow and is labelled Tomorrow (en, zh; bn shows the English word, as the old Bengali word meant "next" and new Bengali text is frozen). The tour line was updated. All Jobs (`AllJobsShell.tsx`) gained a List | Drivers switch: `byTeam` in `src/lib/utils/all-jobs.ts` groups the day's cards by their drivers (two or more named together), then outside contractors, then "No driver yet" last, with a lone driver's box in the driver-board colour. It regroups cards the page already had; nothing new is read for installers.

## Checks

- Type check passed after every change. `my-jobs.test.ts` and `all-jobs.test.ts` pass, each with one new case (`byClient`, `byTeam`).
- Nic tested the dev preview and said "looks good" before the push to main.
- Production confirmed by `/api/version` matching the hash of `b25ebd0`; release time decoded from the deployment's `x-vercel-id`.
- Not clicked through in a browser by Claude. The production build was not run locally; Vercel built each push.

## Commits

- `86d6bec`: Group by client tick.
- `c1ae9a8`: month view titles, day pop-up, Show my jobs, folding client headings.
- `43b3035`: installer Tomorrow tab.
- `b25ebd0`: date heading on Drivers and Week, Show my jobs on the view row, installer Drivers view.
- `2454d7f`: session-end docs and the What's new entry.

## Left open

- Nic reported "Show my jobs" missing on his phone before it moved rows. Nothing in the code hides it by screen size; the likely causes (a non-sales login, or a stale page) were not confirmed.
- Multi-day jobs show under the installer's Today and Tomorrow on their start day only.
- "Show my jobs" and the folded company and client headings reset on reload.
- On a phone the month day boxes fit about 8 to 10 letters of a title.
- The installer Drivers view shows a shared job once and gives an idle driver no box, unlike the scheduler's board.
- Session start: the older history in `docs/plan.md` and the checklist's past Done sections were not read in full.
- AI importance question skipped this session (Nic's call).
