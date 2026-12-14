# Job form: Person-in-Charge and Add coordinator lists float above the card

**Date:** 2026-12-14
**Status:** LIVE on production 2026-12-14 18:45 SGT (`64506c5`). What's new line added to the 14 Dec entry. Not tested before going live; Nic checked the lists on the live app afterwards ("lists look right").
**Migration:** none.

## What Nic asked for

"Fix the person-in-charge list cut off". These are auto-fixer items 31 and 32, both left as `needs_session` on 2026-12-11 because the fix touches shared building blocks the overnight fixer may not change.

## Cause

Person-in-Charge moved into the Job Details card on 2026-12-10 and sits near its bottom. Every job-form card is a `CollapseCard` with `overflow-hidden`, which cuts off anything absolutely positioned inside it. The name list opened and only one or two names showed; the Add coordinator list showed none. Same bug as the time picker and address box on 2026-09-14.

## Fix

`src/components/SearchableSelect.tsx` and `src/components/MultiUserSelect.tsx` now portal their list to `<body>` and position it with the existing `useAnchoredDropdown` / `dropdownStyle`, at `z-[80]`, preferred height 224px (the old `max-h-56`).

- The outside-click handler tests the portalled list (`listRef`) as well as the wrapper, or a tap on a name would close the list before the click landed.
- `MultiUserSelect` keeps its 224px width, capped to the wrapper's width.
- `SearchableSelect`'s list is no longer glued to the trigger (`border-t-0`, `rounded-b-none` removed): it sits 4px away with a full border, and opens upward when there is no room below.

Reach: Person-in-Charge and Sub POC, coordinators, Company and Client Name, on both the New Job and edit forms.

## Checks

- Type-check clean.
- `toast-layer.test.ts` and `anchored-dropdown.test.ts` pass.
- Dev preview and production each matched by `/api/version` hash (proves the build, not the behaviour).
- **Not done:** no browser check. Nic said "push to main" before the preview had finished building. The test list is at the top of his checklist.

## Commits

- `64506c5` fix(job-form): pick-lists float above the card instead of being clipped. dev, then the same sha to main.
- `ce7deb8` session docs + What's new.

## Left open

- Done after the note was first written: `autofix_items` 31 and 32 set to `closed` with a reason, and their two `bug_reports` rows set to `fixed` (Supabase REST, on Nic's word). `autofix_items` has no "fixed" status for work done in a session; `closed` is the one to use.
- **The push to main carried the parallel session's commits** (`cca6add` Bryan removal, `8e31e9f` handover book, `efbb8d9` its session docs): docs, CLAUDE.md, `scripts/handover-booklet.js` and a small edit to `user-meta.test.ts`. No app behaviour.
- If the list ever opens in the wrong place inside a modal with `scrollBody`, check that modal's layer: the list is `z-[80]`, and the highest overlay today is 90 (gallery DeleteDialog).
- `UserMenu` is the one remaining absolutely-positioned menu; it is not inside a card, so it was left alone.
