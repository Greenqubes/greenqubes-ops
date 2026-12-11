# Change history on every job

**Date:** 2026-12-11
**Status:** LIVE on production 2026-12-11 19:48 SGT (`aff8c1b`). What's new line added to the 2026-12-11 entry (`bd0e759`).
**Migration:** 0075 (`job_history`), applied before the code on Nic's "apply".

## What Nic asked for

A record on every job of who changed what, at the very bottom of the job page, for all roles, in small faint grey text. He chose the full list over a single "last changed" line, and asked for crew changes to be included. This was the "Change history on every job" item on the To-build list since 2026-11-13.

## What was built

**Recording (migration 0075).** The database writes the history itself, through triggers, so every way a job changes is covered without any route having to remember: the job form, stage buttons, schedule drags, To arrange, the assistant.

- `log_job_changes` on `jobs`: one row per changed field, old → new, for 22 fields (stage, title, dates, times, company, client name and number, location, description, punctuality, Person-in-Charge, Production ready, DO issued, production instructions, notes, design brief, design due date, design completed, no designer, To arrange state). Values are cut at 300 characters. Person-in-Charge is stored as a name.
- `log_job_crew` on `job_assignees`, `job_designers`, `job_coordinators` and `job_external_contacts`: "added" and "removed" lines for drivers, support crew, designers, coordinators and contractors, with suggestions kept apart (`driver_suggested` and so on).
- Crew saves delete every row and re-insert the kept ones. The trigger drops a "removed" line when the same person is re-added by the same actor within 15 seconds, so an unchanged crew records nothing.
- Both triggers swallow their own errors, so the history can never fail a save.
- `job_financials` has no trigger. Prices cannot reach the history.

**Who made the change.** `get_my_id()` for a signed-in write. Server routes that write with the service key now call `createServiceClient(profile.id)`, which sends an `x-gq-actor` header; the trigger trusts it only when the caller is `service_role`. Routes updated: stage, complete, revert-complete, design-complete, design-reopen, handover, designers (and `setJobDesigners`), the To arrange actions, and Bin restore. A write with no person (crons, AI design scoring) shows as "System".

**Who can read it.** Anyone who can see the job (the policy reads `jobs` under the caller's own policies), plus the 0062 "pending private" restrictive policy. Installers never see `*_suggested` lines. There are no write policies, and `job_history_add` / `job_history_actor` are revoked from `authenticated`, so nobody can forge a line through the API.

**Screen.** `src/features/job-detail/JobHistory.tsx`, rendered under `JobFormLayout` in `JobDetailShell`. Newest first, the last 5 with "Show all", ending on "Job created" with the creator's name. It reads after mount and reloads after a save. The wording is in `src/lib/utils/job-history.ts`: English only, stage names instead of raw statuses, dates as "12 Dec 2026", times as "1:30 PM", and long text fields only say "edited". The heading and buttons are translated (en, zh).

**Bin.** `job_history` joined `BIN_CHILD_TABLES` and the list inside `restore_job_snapshot`, which 0075 replaces. The restore sets `gq.history_off` so re-inserted crew is not logged as added, then writes one "Restored from the Bin" line. `actor_id` has no foreign key, so a restore cannot fail on a removed user.

## Checks

- The whole migration was dry-run on the live database inside one block that always raises, so nothing was saved. On one real scheduled job: a signed-in edit wrote 2 named rows (an untracked column wrote none); a crew delete and re-insert wrote 0 rows; a real removal wrote 1; a service-key write with the header was named; the header on a non-service session was ignored; the Person-in-Charge read 5 rows and an installer not on the job read 0; a direct insert was refused; deleting the job still worked. Confirmed afterwards that the table did not exist.
- `job-history.test.ts` (18 cases) and `bin-snapshot.test.ts` pass. Type check clean.
- After applying: table present, 5 triggers, latest migration 0075.
- Dev preview and production each confirmed by `/api/version` matching the hash of `aff8c1b`. Release time decoded from the production deployment's `x-vercel-id`.
- The live table held 2 rows shortly after go-live, the first at 19:47 SGT.

## Commits

- `aff8c1b`: the feature and migration 0075.
- `bd0e759`: What's new line.

## Left open

- Not seen in a browser by Claude. Nic pushed to main after the dev preview was up; whether he clicked through the five suggested checks was not stated.
- A real Bin restore with history, and a real service-key save carrying the name through the live app, were not exercised.
- The second production build (for `bd0e759`) was not waited on.
- History lines are English only.
- The production build was not run locally; Vercel built each push.
- `setJobCoordinators` (service key, no callers found) does not take an actor.
- Session start: the older history in `docs/plan.md` and the checklist's past Done sections were not read in full.
- AI importance question skipped this session (Nic's call).
