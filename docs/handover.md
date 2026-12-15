# Greenqubes Ops: Handover Book

_Written 2026-12-14. Keep this current: review it whenever an account, a password holder or a machine changes._

This book is for whoever has to look after the Greenqubes Ops app when Nicholas (Nic) is away or has left. It needs no coding background to read. **It holds no passwords on purpose.** It only says where each one is kept.

Items marked **GAP** are not solved yet. They are listed together in section 7.

---

## 1. What this system is

- A web app the whole company uses every day: sales, schedulers, coordinators, designers, production, installers and HR.
- It holds every job, the schedule, crew assignments, job files and photos, leave, and the Telegram messages that tell people what to do.
- Live address: https://greenqubes-ops.vercel.app
- It was built by Nic working with Claude (an AI coding assistant). There is no outside vendor and no support contract.

**What it costs to run each month** (all billed to Nic's personal credit card and claimed back from the company each month, see section 7):

| Service | Cost | Note |
|---|---|---|
| Claude Max plan | S$149.99 | Used to build and maintain the app, and by the overnight auto-fixer |
| Vercel | US$21.80 | Runs the live app |
| Cloudflare | US$5 | Photo and file storage |
| Anthropic API | US$20 per top-up | Tops itself up by US$20 whenever the balance falls to US$5. How often depends on use. |
| Voyage AI | US$0 | Free at this size. A card is on file for any future charge. |
| Google Cloud | US$0 | Free at this size. A card is on file for any future charge. |
| Supabase | US$0 | Free plan. No card on file. |

## 2. If Nic is away for a few days

**The app runs by itself.** Nothing needs doing each day. All the timed messages in section 5 go out on their own.

What waits until he is back:
- New features and changes.
- Fixes from the overnight auto-fixer. It prepares fixes each night but nothing goes live until Nic approves it on Telegram. Unapproved fixes simply wait.

What someone else can do meanwhile, signed in to the app as an admin:
- **Add, remove or change a person:** profile picture → Admin → Users.
- **Bring back a deleted job:** profile picture → Bin.
- **See if something is failing:** Admin → Health. Every timed job shows its last run; a failed one shows in red.
- **See what staff have reported:** Admin → Bugs and Admin → Crashes.

There is no second admin in the app yet. One will be added when there is a suitable person (Nic, 2026-12-14). Until then, these need the GreenqubesAI admin login.

## 3. If the app is down or badly broken

Work down this list and stop when it is fixed.

1. **Is it only one person?** Ask them to close the tab and open it again, then to log out and in.
2. **Check the services themselves.** Vercel, Supabase and Cloudflare each have a public status page. If one is having an outage, wait. Nothing on our side will fix it.
3. **Ask Claude before changing anything.** Open Claude Code in the project folder and say what is wrong in plain words: what people see, since when, and on which screen. For example: "Since 3pm nobody can open a job. Don't change anything yet, just tell me what happened."
   - Claude can see what went live and when, read the error logs and check the database. It will say whether a roll-back is the right move.
   - Follow its advice. A roll-back done on a guess can make things worse.
4. **Roll back, only if Claude advises it or nobody can reach Claude.** Steps below.
5. **Still broken:** this needs someone who can work on the code. See section 6.

The data is safe during all of this. An app outage does not delete jobs or files.

### How to roll back the live app

A roll-back puts the previous version of the app back on the live address. It takes about a minute and can be undone.

**It helps when** the trouble started straight after a new version went live.

**It does not help when:**
- A service is having an outage (step 2).
- The trouble started with a database change. A roll-back does not undo database changes, and the older version may not work with the newer database. Ask Claude.
- Only one person is affected.

**Steps:**
1. Sign in to Vercel with the GreenqubesAI email. Open the project **greenqubes-ops**.
2. Open the **Deployments** tab. Look only at rows marked **Production**. The top one, marked **Current**, is the live version.
3. Find the newest Production row from **before** the trouble started. Its status must be **Ready**.
4. On that row, open the **⋯** menu → **Instant Rollback** → confirm. (On some plans only the version just before the current one can be chosen.)
5. Wait a minute. Open https://greenqubes-ops.vercel.app/login in a fresh tab and check it loads. Staff tabs refresh themselves within about three minutes.

**Afterwards, two things to know:**
- **New versions stop going live by themselves.** After a roll-back, Vercel holds the live address on the old version until someone undoes it: Deployments → the row to make live → **⋯** → **Promote to Production** (or **Undo Rollback**). Until then, the overnight auto-fixer's approved fixes will not reach the live app either.
- **The faulty version is still in the code.** The roll-back only changes what is shown. Someone must still fix or reverse the faulty change, or it comes back with the next release. Tell Claude a roll-back was done, and when.

Write down the time of the roll-back and which version was chosen.

## 4. Accounts: who holds the keys

One company mailbox (the GreenqubesAI one) owns almost everything. **Nic and Benny (manager) both hold that mailbox's password.** Nic holds the password for each service; Benny can get into any of them by using "forgot password", which sends a reset link to that mailbox.

| Service | What it does for us | Login | Password held by |
|---|---|---|---|
| GreenqubesAI Gmail account | The mailbox itself. It is the login for the services below and receives their password resets. | GreenqubesAI email | Nic and Benny (manager) |
| GitHub | Stores all the code and its full history | GreenqubesAI email | Benny (manager) |
| Vercel | Runs the live app and the timed jobs | GreenqubesAI email | Nic |
| Supabase | The database and staff sign-in | GreenqubesAI email | Nic |
| Cloudflare | Stores every photo and file | GreenqubesAI email | Nic |
| Voyage AI | Search over company knowledge | GreenqubesAI email | Nic |
| Google Cloud | Address suggestions on the job form | GreenqubesAI email | Nic |
| Google Sheets | The view-only Greenqubes Jobs sheet | GreenqubesAI email | Nic |
| Anthropic API account | The assistant, translation and scoring inside the app | GreenqubesAI email (since 2026-12-14) and Nic's work email | Nic |
| Claude subscription | Claude on both PCs and the overnight auto-fixer | Nic's work email (**GAP**) | Nic |
| Telegram bots (four) | Every Telegram message the app sends | Nic's personal Telegram (**GAP**) | Nic |

Also needed, and not yet written down (**GAP**):
- There is no company phone. If the mailbox or any service asks for a code sent to a phone, note here whose phone that is. If it is Nic's, the manager's reset route above is blocked without him.
- **Every paid service is billed to Nic's personal credit card.** If that card is cancelled, expires or is removed, the services stop when the next bill fails. The amounts are in section 1.

## 5. What runs by itself

All times are Singapore time.

**Run by the live app (Vercel):**

| When | What |
|---|---|
| 2:00 AM daily | Auto-fixer looks at new bug and crash reports |
| 3:00 and 3:30 AM daily | Clears out old temporary uploads |
| 4:00 AM daily | Empties Bin entries past their keep time |
| 5:00 AM daily | Keeps the separate Warehouse app's database awake |
| 8:00 AM daily | Closes off the weekly digest vote |
| 8:30 AM daily | Design scoring and designer reminders |
| 9:00 AM and 6:00 PM daily | Overdue job alerts |
| 9:00 AM Mondays | Weekly digest of assistant conversations |
| 4:00 PM daily | "Jobs still to arrange" Telegram to schedulers |
| 6:00 PM daily | Each crew member's summary for tomorrow |
| Every hour | The Greenqubes Jobs Google Sheet refreshes itself (this one runs inside the sheet, under the Google account that set it up) |

**If the Greenqubes Jobs sheet stops refreshing:** sign in to Google as GreenqubesAI, open the sheet and choose Greenqubes → Refresh now. A red message names any tab it could not fill. Then choose Greenqubes → Set up hourly refresh. The refresh should always run from GreenqubesAI: if it runs from a person's account and that person loses edit rights, it stops.

**Run by the server PC in the office (not by the app):**

| When | What |
|---|---|
| 2:00 AM daily | Backup: every file and a full copy of the database to `E:\Greenqubes-Archive` (database copies kept 30 days) |
| 2:30 AM daily | Company knowledge notes are synced into the assistant |

- If the server PC is off, or restarted and nobody signed in, both stop without any warning. The app keeps working, but there are no new backups.
- To check: open `E:\Greenqubes-Archive\db` and look at the newest file's date. It should be today's.
- More detail: `docs/server-pc-sync-checklist.md` and `docs/backup-setup-complete.md`.

**GAP:** restoring from a backup has never been practised.

## 6. Carrying on the work without Nic

**Who can do it:** someone comfortable building with an AI coding assistant, or a hired developer. The company would likely train or hire for it. Allow about a month to learn the business rules. The code is ordinary: Next.js, Supabase (Postgres), Cloudflare R2, Vercel.

**What they need on day one:**
1. Access to the GitHub repository `Greenqubes/greenqubes-ops`.
2. The secrets file (`.env.local`, 31 keys). It is not on GitHub. Today the only copy is on Nic's PC (**GAP**). Every value can also be read again from Vercel → Settings → Environment Variables.
3. Claude Code, opened in the project folder. It reads the project's own instructions and picks up where the last session ended. It needs a paid Claude account. Two PCs have it installed and signed in: Nic's PC and the server PC in the office (there, `scripts/open-claude.bat` opens it in the right folder). Both use the one Claude account on Nic's work email (**GAP**).

**Where the knowledge is:**

| File | What it holds |
|---|---|
| `CLAUDE.md` | The working rules. Read first. |
| `docs/CONTEXT.md` | Why things are the way they are: every standing decision |
| `docs/plan.md` | The history, session by session |
| `docs/nic-checklist.md` | What is still open |
| `docs/superpowers/specs/` | The design for each feature |
| `docs/autofix/` | How the overnight auto-fixer is set up and what it may touch |
| `docs/security-audit-20260813.md` | The August security review |

**Rules that must not be broken:**
- Every change goes to the test copy (`dev`) first and is checked there. Only then does it go to the live app (`main`).
- Database changes are applied before the code that needs them, and each gets the next free number. `CLAUDE.md` says how.
- Test previews share the live database. A "test" that changes data changes real data.

**What does not transfer on paper:** knowing what the scheduler, sales and installers actually need, and when to say no. A successor should spend their first weeks with those people, not with the code.

## 7. Gaps to close

1. ~~**A second key holder.**~~ **In place:** the manager holds the GreenqubesAI mailbox password. Still to check: that no sign-in step sends a code to Nic's own phone (there is no company phone).
2. **A company password store.** The service passwords and a copy of the secrets file go in it. Not in chat, not in email.
3. ~~**Anthropic account (the one the app's AI features bill to):** give the GreenqubesAI email access.~~ **Done 2026-12-14 by Nic.** The app's key belongs to the organisation, not the person, so nothing in the app changed.
4. **The Claude subscription** that Nic's sessions and the auto-fixer run on is on the same work email. Anthropic does not allow changing a Claude account's email (checked 2026-12-14), so it cannot be moved: either the company keeps that mailbox alive after Nic leaves (for example forwarding it to the GreenqubesAI mailbox), or the plan is cancelled and bought again on a new account, and the auto-fixer's cloud task is set up again there (`docs/autofix/SETUP.md`, steps 1, 3 and 4). Note who pays. It is the only Claude account on both PCs: if it lapses or the mailbox closes, "ask Claude first" stops working on both, and so does the overnight auto-fixer.
5. **Telegram bots** transferred to another holder. There is no company phone, so no company Telegram account: the receiver would be a trusted person's own Telegram, such as the manager's. Until then, the four bots belong to Nic's personal account. For each bot, in Telegram's BotFather: `/mybots` → pick the bot → **Transfer Ownership** → choose recipient → enter the new owner's Telegram username. The app's settings do not change: the bots keep their keys.
6. **A second admin** in the app itself. Deferred until there is a suitable person (Nic, 2026-12-14).
7. **Change the database password.** It is written in plain text in `docs/backup-setup-complete.md`. After changing it, update it on the server PC or the backup stops.
8. **A practice restore.** Bring one backup back into a spare database once, and write down the steps.
9. **Billing.** Every paid service is on Nic's personal credit card. Move each one to a company card. The monthly costs are listed in section 1.
10. **A named backup person,** who sits in on a few sessions and makes one small change themselves, start to finish.
