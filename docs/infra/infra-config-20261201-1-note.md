# infra-config — Warehouse database keep-awake (2026-12-01)

A short side session. Nic skipped the session startup and asked for his
Warehouse Inventory app password. That app is a separate project
(`C:/Greenqubes_GitHub/warehouse-inventory`, its own Supabase database), not
part of Ops. One small piece landed in Ops.

## What happened

1. **The password could not be looked up.** It is stored nowhere on the PC and
   the database keeps only a scrambled form. Nic asked for a new one, and for
   the sign-in name to change from `nic` to `admin`.
2. **The warehouse database was paused.** Supabase's free plan pauses a
   project after about a week with no use; this one had been idle since the
   October stock take. Its address no longer existed, so nobody could sign in.
   Nic restored it from the Supabase dashboard. The restore took over ten
   minutes and passed through three stages (inactive, coming up, restoring);
   the tables are missing until the last stage finishes.
3. **Sign-in reset.** Name is now `admin`, with a new random password shown to
   Nic once and tested by signing in. It is the only account in that database.
   The password is not written in any file.
4. **Nic asked whether to move the warehouse database into Ops** to stay on
   the free plan. Decided against: warehouse sign-ins would mix with Ops
   sign-ins (Ops data is open to "anyone signed in", so every rule would need
   re-checking), table names clash, and the phone app would need rebuilding
   and reinstalling. Nic chose a daily keep-awake instead.

## What was built in Ops

- `src/app/api/cron/warehouse-keepalive/route.ts` — one small read against the
  warehouse database.
- `vercel.json` — runs it daily at 21:00 UTC (05:00 SGT). Production only;
  scheduled tasks do not run on previews.

Standing facts:

- The warehouse project's address and publishable key are written in the file
  on purpose. Both are public (built into the warehouse APK). No secret key of
  that project lives in Ops, and there is no env var to set.
- **A 401 answer is success.** Signed-out reads are locked out in that
  database, so the database itself answers "permission denied". Any answer
  below 500 means it was reached and is awake. The route returns
  `{ ok: true, status: 401 }`.
- A failure is only written to Vercel's logs. There is no alert.

## Checks

- Dev preview: ran once with the cron secret, got `ok: true`; refused (403)
  without the secret.
- Production: on build `982515d118d6` (commit `4a2297e`), ran once, `ok: true`.
  Confirmed 18:45 SGT.
- Type-check clean for the new file. ESLint is still not set up in this repo.

## How it was pushed

The main folder held another session's unfinished work and was behind `dev`,
so the commit was made in a temporary worktree on top of the latest
`origin/dev` and pushed by its exact commit to `dev`, then `main`. The main
folder was left as it was; its next `git pull` brings the two files in.

## Open

- **Not proven that Supabase counts this ping as use.** Nic to open the
  warehouse app around 10 Dec. If it has paused again, change the ping to a
  signed-in read, which needs one secret added in Vercel.
- If the warehouse app refuses sign-in after a long quiet spell, check
  `npx -y supabase@2 projects list` for an inactive project before anything
  else.
- No "What's new" entry: nothing the team sees changed.
- Session startup (including the AI importance question and the auto-fixer
  catch-up) was skipped at Nic's word.
