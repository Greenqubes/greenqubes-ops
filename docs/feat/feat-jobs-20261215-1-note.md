# Session note: feat-jobs, 2026-12-15 (1)

Jobsheet refresh fixed, the scheduler's red note, and Translate on five boxes. All live.

## 1. The Greenqubes Jobs sheet stopped refreshing this week's tab

- The live app returned all 11 weeks correctly, so the fault was inside the sheet. Yesterday's first production push (16:11) came after the sheet's last refresh (13:41), so it was not the cause.
- **Likely cause, not confirmed:** Nic's manager took away Nic's editor rights on 14 Dec. The hourly timer runs with the rights of the account that set it up, and a locked tab refuses that account. Nobody has seen the lock list or the error itself.
- Script **v2.2** (`1e4be7b`): finishes the other tabs, then names any it couldn't make or fill, and any duplicate tabs.
- Script **v2.3** (`90e5a07`): the red note, and **Stop hourly refresh**. An account can only remove its own timer.
- Nic pasted the script and reports the sheet fixed. The plan was to run the timer from GreenqubesAI; **which account runs it now has not been confirmed.**

## 2. Note for jobsheet

- Migration **0076** (`jobs.sheet_note`), applied before the code. The trigger `guard_sheet_note()` refuses signed-in writes from anyone but scheduler and admin; tried as all eight roles on the live database and rolled back.
- Box at the bottom of the Team card. Others see it greyed out; on New Job it shows only to scheduler and admin. Blank on a duplicated job.
- On the sheet: under the crew's names, in brackets, bold red.
- Live 14:54 SGT (`90e5a07`). Nic confirmed it on the real sheet.
- Only `scheduled` jobs go to the sheet, so a completed job and its note drop off.

## 3. Translate button

- Project Title, Job Description, Production instructions, Design Brief and Notes, on new and existing jobs. Nothing is saved.
- **English profiles now get Chinese.** This replaces the 2026-09-28 rule that English needed no button.
- The prompt now describes the trade: "sticker man" first came out as a man made of stickers, and "artwork" as fine art. Known weak word: "paddle" (桨 is closer to a boat paddle).
- Live 16:35 SGT (`5fb6a16`).
- Offered and not wanted: translating every title and description automatically across all lists.

## 2027 tab names

The names start on Sunday, the weeks inside on Monday. The contents are right. Rename:

| Now | Should be |
|---|---|
| 3/1 | 4/1 to 10/1 |
| 10/1 | 11/1 to 17/1 |
| 17/1 | 18/1 to 24/1 |
| 24/1 | 25/1 to 31/1 |
| 31/1 | 1/2 to 7/2 |
| 7/2 | 8/2 to 14/2 |
| 14/2 | 15/2 to 21/2 |
| 21/2 | 22/2 to 28/2 |

"Now" is the date each tab name starts with.

## Open

- Confirm GreenqubesAI runs the hourly refresh.
- Check this week's tab on the morning of 16 Dec.
- Rename the 2027 tabs.
- Ask a Chinese-speaking colleague to check a few translations.

## Session housekeeping

- Session start: plan.md and CONTEXT.md were not read in full; AI importance skipped at Nic's request. Auto-fixer had nothing new.
- Handover book: what to do if the sheet stops refreshing. Booklet rebuilt, 11 pages in Word.
- Left untouched, as found: the `vault` change and the two 2026-12-03 storage documents.
