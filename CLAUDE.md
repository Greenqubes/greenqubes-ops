# Greenqubes — Claude Instructions

## Unattended auto-fixer — read this first if `GQ_AUTOFIX=1`

If the environment variable `GQ_AUTOFIX` is `1`, you are the **unattended overnight auto-fixer** running in Anthropic's cloud, not a session with Nic. **Skip "Session start" and "Session end" below entirely, never ask anyone anything, and follow `docs/autofix/RULES.md` and nothing else.** The Hard rules and Known issues below still apply. (Nic, 2026-11-04. Design: `docs/superpowers/specs/2026-11-04-auto-fixer-design.md`.)

If `GQ_AUTOFIX` is not set, ignore this section — it is a normal session.

---

## Session start (every session, no exceptions)

Before doing anything else:

1. Pull latest changes on `dev`: run `git checkout dev && git pull`
2. Read `docs/plan.md` top to bottom
3. Read `docs/context.md` top to bottom
4. Read `docs/nic-checklist.md` top to bottom — list the unchecked items from the "Pending — Next Session" section as bullet points in your response, grouped by their sub-headings
5. Read the latest session note — find it by looking at the bottom of the completed sessions table in `docs/plan.md` and following the linked note path
6. Ask Nic: "Any updates to the AI importance scoring categories in the tagger? (1–5 scale in `src/lib/ai/tagger.ts`)"
7. **Auto-fixer catch-up** (once migration 0069 is applied): list `autofix_items` that went live since the last session (Supabase REST, read-only), and check `dev` contains `main` — `git merge-base --is-ancestor origin/main origin/dev`. If not (an item has `dev_sync_needed`), merge `main` into `dev` before any other work. **If any item has `main_broken`**, a go-live merge reached `main` but production failed to build it (the live app is still on the old version): tell Nic, then fix or revert that merge on `main` before anything else goes live. Fixes Nic approved on the bug bot reach `main` without a session.
8. Do not proceed until Nic confirms you have the right context

---

## Known issues — do not touch without a clear new lead

**React hydration error #418 on /schedule (production only)**
Multiple fix attempts were made in Session 17.3 — NotificationDrawer, JobRow, ScheduleShell today prop, replacing toLocaleDateString with static formatters, disabling SSR entirely via dynamic import. None resolved it in production. All fixes were force-reverted. The page works after a manual refresh. Do not attempt again without a specific new hypothesis. Leave it alone.

---

## Session end (when Nic says to end the session)

Before closing off:

1. Update `docs/plan.md` — mark completed items with `[Nic]` tag, add any new sessions or notes
2. Update `docs/context.md` — update the "Last updated" line and migration plan checkboxes
3. Update `docs/nic-checklist.md` — tick off anything Nic completed this session, tag each item `[Nic]`, add any new pending items
4. **If anything reached `main` this session, write the changelog entry** — add it to `src/lib/changelog/entries.ts` (newest first), then commit and push it with everything else. It is what the team sees in the "What's new" popup, so:
   - **One entry per date, not per push.** If today already has an entry, ADD to it and bump its `time` — never create a second entry for the same date. `date` is what decides whether the popup reopens for someone.
   - `time` is 24-hour `HH:MM` Singapore time; the popup formats it to AM/PM. **Take it from the Vercel PRODUCTION deployment for that release** — open the deployment and read its created time (it shows GMT+8). That is the moment the team could actually see the change, which is what they read the timestamp as. (Nic, 2026-09-09.)
     - **Never take the time from this machine's clock — not `TZ=Asia/Singapore date`, and not plain `date` either.** `TZ=…` is ignored (no tzdata here) and **silently returns UTC** — that put `07:33` on a release that went live at `15:24`. Plain `date` is no safer: this shell reports itself as **MPST**, not SGT (Nic, 2026-09-10). Neither is Singapore time, and neither is the deployment's time.
     - **Decode it from the production deployment instead** — that is Vercel's own clock, and it is the moment the team could actually see the change. If the dashboard is not to hand, read it off a production response: `curl -sI https://greenqubes-ops.vercel.app/login | grep -i x-vercel-id` returns `…::<id>-<epoch-ms>-<hash>`; take the epoch-ms, drop the last 3 digits, and convert to UTC+8 with `date -u -d @$((TS + 8*3600)) '+%Y-%m-%d %H:%M'`. Probe **after** the deploy has landed, not before, or you stamp the previous release. Sanity-check the result: a wrong answer is usually 8 hours out.
     - A time written earlier in the session is stale by the time it ships — set it at merge time, not before.
   - Sections in order, each optional and skipped when empty: `headsUp` (only when something changes how people WORK), `added`, `improved`, `fixed`, `known` (still-open problems).
   - **English only** (Nic, 2026-09-07) — entries are prose and are not translated; the popup's own chrome is.
   - Write from the reader's side of the screen: what changed for THEM, never the code. "Sales can close their own jobs" — not "widened the sales RLS policy". No file names, no migration numbers, no jargon.
   - **One line per item — roughly 8–15 words. Say what changed, then stop.** (Nic, 2026-09-08, after the first entry ran 30–47 words a bullet.) Cut the *why*, the how-to and the reassurance: this is a popup people skim, and anyone who wants the detail opens the screen. The ONE place to spend more words is `headsUp`, where someone has to act differently and a second clause earns its place. If a bullet needs a second sentence, the first sentence is usually too long. The 2026-09-07 entry in `entries.ts` is the worked example.
   - If a change would confuse someone who doesn't read it, it belongs in `headsUp`, not `improved`.
   - Nothing reached `main`? Skip this step silently — do not write an entry for work that only sits on `dev`.
   - **Auto-fix lines are NOT written here.** Fixes Nic puts live from the bug bot carry their own one-line `whats_new_line` in the database, and the popup merges them in by date (major: the day it went live; minor: the following Monday). Do not copy them into `entries.ts`; a session's own entry for the same date combines with them automatically.
5. **Cross-check the handover book** (Nic, 2026-12-14). `docs/handover.md` is what someone else follows when Nic is away or has left, so it must match the system as it is today. Look back over what this session changed and update the book if any of these moved:
   - **Accounts and access** — a service added or dropped, a login moved to another email, who holds a password, who is an admin in the app, anyone added to or removed from GitHub or a team list.
   - **Billing** — a new paid service, a price change, or which card pays.
   - **What runs by itself** — any change to the timed jobs in `vercel.json`, the server PC's nightly tasks, or the jobsheet script.
   - **Secrets** — a key added, renamed, rotated or removed (names only; the book never holds a value).
   - **Recovery** — anything that changes the "app is down" steps, the roll-back steps, the backup, or where an Admin screen the book points to has moved.
   - **Gaps** — one closed, one opened, or a deferred one decided.

   When the book changes: edit `docs/handover.md`, add a line to its record of changes, make the same edit in `scripts/handover-booklet.js` and rebuild the Word booklet (`docs/Greenqubes Ops - Handover Book.docx`; the script's header says how). Tell Nic in one line what changed in the book. Nothing changed? Say "handover book checked, no change" and move on. **The book holds no passwords and no key values, ever.** Nic's own career, pay or promotion papers never go in this repo.
6. Read `docs/session-naming.md`, pick the best prefix + topic, and propose a filepath in the format `docs/{prefix}/{prefix}-{topic}-{YYYYMMDD}-{n}-note.md` — check the relevant `docs/{prefix}/` folder for existing files with the same topic+date and increment `{n}` accordingly — **confirm with Nic before creating the file**

---

## Deployment workflow — dev branch first

All code changes must be committed and pushed to the `dev` branch first. Vercel will generate a preview deployment automatically. Only after the preview is confirmed working should changes be merged into `main` (production). Never push untested changes directly to `main`.

**One narrow exception — the auto-fixer (Nic, 2026-11-04; wording approved by Nic 2026-11-05).** An overnight fix lives on its own `claude/autofix-*` branch with its own preview. When Nic tests that preview and tells the bug bot to put it live, the app merges **that one branch** into `main` and then `main` into `dev`. Nic's message is the explicit go-ahead for that fix only; it covers nothing else. Sessions still push `dev` first and need "push to main" as always.

The `feat-job-form-redesign`, `feat-workflow-v2`, and `feat-live-updates` branches are kept for historical record only — do not push new changes to them.

**Workflow V3 (project containers) was CANCELLED 2026-09-04 and its branch DELETED 2026-09-07** (both Nic's calls). Round 1 was built but never merged; rounds 2–3 were dropped. `feat-workflow-v3` is gone from this machine and from GitHub — unlike V2, it was NOT kept as an archive (Nic: "kill this v3 branch"). Its last commit was `5ea130b`; the code is recoverable only from GitHub's deleted-branch grace window or a local reflog, and only if resurrected soon. The spec and plans survive on `dev` under `docs/superpowers/` carrying cancelled banners — do not build from them. Migration `0051_job_projects.sql` stays applied to the shared DB and its file lives on `dev`/`main`: additive, unused by any code, and 0052+ are numbered on top of it — never renumber or drop it.

---

## When to suggest ultracode

`ultracode` is a word Nic can type into a message to switch on multi-agent mode: Claude splits a big job across several helpers that build and check parts side by side. It is more thorough but uses several times more usage than a normal session, so **Claude suggests it and Nic decides.** (Nic, 2026-11-18.)

**Suggest it before starting any code when the task hits two or more of these:**
- It changes **three or more separate features or screens** (e.g. schedule + job form + notifications).
- It needs a **new migration and** changes to both the server side (API routes, crons, Telegram) **and** the screens.
- The plan has **independent parts** that could be built at the same time, or will likely touch **15+ files**.
- It is a **sweep across the whole app**: every screen, every role or every API route (a permission change for one role everywhere, a translation pass, a rename used in many places).
- It changes **who can see or do what** (roles, RLS) in more than one feature. Mistakes there are costly, so the extra checking is worth it.

**Don't suggest it for:** a single bug fix, one screen's tweak, docs or changelog edits, anything around five files or fewer, or the overnight auto-fixer (`GQ_AUTOFIX=1` never asks anyone). When unsure, don't. A normal session handles most work.

**How to suggest it:** one short line before any work starts, saying what makes the task big, that ultracode would split it across several helpers, that it costs noticeably more, and that Nic switches it on by typing `ultracode` in the next message. Then wait. If Nic says no, carry on normally and don't raise it again for that task. Never start multi-agent work without that word; without it, the standing "no subagents" preference still applies.

**Reviewing, not building:** for a big *finished* branch before it goes to `main`, the matching option is `/code-review ultra`, a deep review that runs in the cloud. It is billed and Nic launches it; Claude only suggests it, using the same "two or more" test.

---

## Communication style

Always explain in plain, everyday language. Avoid coding terms unless necessary. If a technical term must be used, follow it immediately with a one-sentence plain explanation. Nic is a non-technical founder — explanations should be fast to read and easy to understand without a coding background.

---

## Hard rules

- Any overlay UI — modal, drawer, bottom sheet, slide-in panel — must layer **above** the bottom nav, never behind it. BottomNav sits at `z-50`; overlays use `z-[60]` or higher. Nothing interactive may ever be hidden or blocked by the bottom nav. (Nic, 2026-07-22, from Phase 3 smoke test.)
- zh/bn language settings are for UI text translation only. All date labels, day names, and month names are always English regardless of user language.
- Stack is locked. Do not suggest Firebase, AWS S3, OpenAI embeddings, Pinecone, or any alternative to the chosen services. See `docs/context.md` for the full list.
- Never add or remove roles without explicit user confirmation. Claude may suggest new roles but must not implement without approval.
- **Before creating ANY new migration file, claim its number first — no exceptions.** This has gone wrong on six consecutive numbers, because a duplicate is **silently skipped** by `npx supabase db push` with no error at all: the file looks applied, its SQL never runs, and the failure only surfaces later as a missing table or policy. So, in this order, every time:
  1. Run `npx supabase migration list` — the highest `remote` number is what the live DB actually has.
  2. Check **every branch, not just this one** — `git branch -a` then `git ls-tree -r --name-only <branch> -- supabase/migrations/` — because an unmerged branch can have already applied its number to the shared DB.
  3. Take the next number above **both**, and say in your response which number you took and what you checked.

  Two things that follow from this: **never renumber, edit or delete a migration that is already applied** (0051 is the standing example — applied, unused, and later files count on it), and **never reserve numbers in a plan document for work that is not being built yet** — write `<N>` / `<N+1>` and pick the real numbers at implementation time. Reserved numbers go stale and are worse than none. (Nic, 2026-09-07.)
- **Every migration that creates a table in `public` must GRANT access to it in the same file — no exceptions.** From 2026-10-30 Supabase stops granting Data API access to new `public` tables automatically; a table created without grants is unreachable from the app (permission denied), and this applies to preview branches and `supabase db reset` too. Tables that existed before that date keep their grants — do not add grants to them. Use exactly:
  ```sql
  grant select, insert, update, delete on public.<table> to authenticated;
  grant select, insert, update, delete on public.<table> to service_role;
  ```
  **Never grant to `anon`** unless Nic approves it for that table: nothing in this app reads tables signed-out (the `/ext/*` contractor pages go through server routes on the service key), so an `anon` grant only opens an unused door. RLS must still be enabled with policies as usual — grants decide whether the API can reach the table at all, RLS decides which rows. If a table uses `serial`/`identity` rather than a uuid default, also `grant usage, select on sequence` for its sequence to the same two roles. (Nic, 2026-09-30, from Supabase's notice.)
