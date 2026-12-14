# Handover book, a session-end rule to keep it current, and Bryan removed

**Date:** 2026-12-14
**Status:** on `dev` (`cca6add`, `8e31e9f`, plus the session-end commit). Nothing reached `main`. No "What's new" entry.
**Migration:** none.

## What Nic asked for

Whether someone could pick the system up and continue if he were no longer here. Later in the session: remove Bryan, who has left the company, from the system and the database; and a rule so the handover book is checked against every future change.

## What was built

**The handover book.** `docs/handover.md`, and the same text as an 11-page A4 Word booklet, `docs/Greenqubes Ops - Handover Book.docx`. Written for a reader with no coding background. Sections:

1. What the system is, with figures on the day (38 people across 8 roles, 473 jobs, 1,524 files) and the monthly running costs.
2. If Nic is away for a few days: the app runs itself; what an admin can still do.
3. If the app is down: one person or everyone, check the services' status pages, **ask Claude before changing anything**, then roll back. The roll-back steps have their own page, with when it helps and when it does not.
4. Accounts: which login each service uses and who holds the password.
5. What runs by itself, in Singapore time: the 12 timed jobs on Vercel, the hourly jobsheet refresh, and the server PC's 2:00 AM backup and 2:30 AM knowledge sync.
6. Carrying on the work: who could do it, what they need on day one, which files hold the knowledge, the rules that must not be broken.
7. Gaps to close, with a status for each.

The last page is a blank record of changes. The book holds no password and no key value.

**The booklet builder.** `scripts/handover-booklet.js` builds the Word file with the `docx` library. The text is in both the script and `handover.md`, so they change together. `docx` is not a project dependency: the script's header says how to run it from a scratch folder.

**CLAUDE.md, session end, new step 5.** Cross-check the handover book against what the session changed: accounts and access, billing, timed jobs, secrets (names only), recovery steps, gaps. Update the book and the booklet, add a line to the record of changes, tell Nic in one line. It also states that Nic's own career, pay or promotion papers never go in this repo.

## Facts recorded (from Nic)

- GitHub, Vercel, Supabase, Cloudflare, Voyage, Google Cloud and Google Sheets all sign in with the GreenqubesAI mailbox. Nic and Benny (manager) both hold that mailbox's password. Benny holds the GitHub password; Nic holds the rest.
- The Anthropic API account was opened to the GreenqubesAI email by Nic during the session.
- The Claude subscription (Claude on Nic's PC and the server PC, and the auto-fixer) is on Nic's work email. Anthropic's help centre says a Claude account's email cannot be changed (checked 2026-12-14).
- The four Telegram bots are on Nic's personal Telegram. Transfer: BotFather, `/mybots`, pick the bot, Transfer Ownership.
- There is no company phone.
- Costs per month: Claude Max S$149.99, Vercel US$21.80, Cloudflare US$5, Anthropic API in US$20 top-ups when the balance falls to US$5, Voyage and Google Cloud US$0 with a card on file, Supabase on the free plan with no card. All on Nic's personal card, claimed back from the company monthly.
- A second admin in the app and a named backup person are deferred until there is someone suitable.

## Bryan removed

Nic had already deleted his app user and removed him from GitHub, and confirmed he never held the secrets file, a seat on any service's team list, or the mailbox password. This session:

- Deleted his leftover Supabase sign-in account (no app user was linked to it; confirmed gone afterwards).
- Deleted `docs-bryan/` (three files), the `dev-bryan` branch on this PC and on GitHub (0 commits ahead of `dev`), the "Bryan is permanently skipped" paragraph in CLAUDE.md and three lines in `.claude/settings.local.json`.
- Replaced his name in the `user-meta` test fixture. The suite passes.

Left on purpose: his name in old session notes and plan history, two comments in applied migrations 0057 and 0059, and his one commit from May.

## Found, not fixed

- **The database password is in plain text** in `docs/backup-setup-complete.md` and its copy under `docs/pre-rebase-notes/`. Only the server PC's nightly backup uses it (`SUPABASE_DB_URL`, a machine environment variable); the app does not. To fix: change it in Supabase, update the server PC the same day, run the backup once, then clear it from the files.
- **Three other sign-in accounts have no app user.** Two were last used in September; one Gmail last signed in on 2026-12-12. Not touched.
- **Restoring from a backup has never been practised.**

## Checks

- Booklet opened in Word on this PC and every page looked at; each later edit re-checked for page count (11) and placement.
- `user-meta` test suite passes after the fixture rename.
- Dev preview confirmed on each pushed commit by `/api/version` hash.
- Not verified: the roll-back menu names (from general knowledge of Vercel, and the book says so); whether the assistant still answers after the API account change (on Nic's checklist).

## Commits

- `cca6add`: Bryan's folder, CLAUDE.md paragraph, settings lines, test fixture.
- `8e31e9f`: handover book, booklet, builder script, CLAUDE.md step 5. This replaced `2acbf0d`: a file committed by mistake was taken out by rewriting that one commit and pushing with `--force-with-lease`, on Nic's word.
- The session-end commit: plan, context, checklist and this note.

## Left open

- The gaps in the book's section 7, now at the top of Nic's checklist.
- The handover book is on `dev` only.
- Two untracked files dated 2026-12-03 (`storage-downloads-heavy-uploads` spec and plan) sit in the working folder. Not from this session; left alone.
- Session start: the older history in `docs/plan.md` and `docs/CONTEXT.md` and the checklist's past Done sections were not read in full. AI importance question skipped (Nic's call).
