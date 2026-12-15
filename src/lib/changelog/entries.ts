// What's-new entries shown in the changelog popup.
//
// Written by hand at each session end (Nic, 2026-09-07) rather than generated
// from the bug_reports table: those messages are raw reporter wording, often
// duplicated, and carry the reporter's email — fine as a source to write FROM,
// not as something to show the whole team.
//
// ENGLISH ONLY, deliberately (Nic's call). Translating written prose into
// zh + bn every session is ongoing work, and bn is frozen. The popup's own
// chrome (title, buttons) is translated; these entries are not.
//
// Newest FIRST — the popup renders in array order and auto-opens when
// entries[0].date is newer than what the reader has already seen.
// Any section left out is skipped, heading and all.

export type ChangelogEntry = {
  /** ISO date, e.g. '2026-09-07'. Doubles as the "have they seen it" marker. */
  date: string
  /**
   * Release time, 24-hour 'HH:MM', Singapore time — shown beside the date as
   * h:mm AM/PM. Stored 24-hour so the AM/PM formatting happens in one place
   * instead of being hand-typed (and mistyped) per entry. Optional: older
   * entries without one just show the date.
   */
  time?: string
  /** Only when something CHANGES HOW PEOPLE WORK — shown first, highlighted. */
  headsUp?: string[]
  added?: string[]
  improved?: string[]
  fixed?: string[]
  /** Known problems still open. Honest, and stops repeat bug reports. */
  known?: string[]
}

export const CHANGELOG: ChangelogEntry[] = [
  {
    date: '2026-12-15',
    // Decoded from the production deployment's own x-vercel-id right after
    // /api/version flipped: 14:54 SGT for commit 90e5a07 (jobsheet note),
    // bumped to 16:35 SGT for commit 5fb6a16 (Translate buttons).
    time: '16:35',
    added: [
      'Job form: Translate now also works on Project Title, Production instructions, Design Brief and Notes.',
      'Schedulers: "Note for jobsheet" on the Team card shows in red on the Google Sheet.',
    ],
    improved: [
      'Using the app in English? Translate now shows you the Chinese.',
    ],
  },
  {
    date: '2026-12-14',
    // 16:13 SGT, decoded from the production deployment's own x-vercel-id
    // epoch 1797235994801, captured when /api/version flipped to 7089a60.
    // Bumped to 18:45 SGT for commit 64506c5 (pick-lists float), x-vercel-id
    // epoch 1797245103260.
    time: '18:45',
    fixed: [
      'Job form: the Person-in-Charge and Add coordinator lists are no longer cut off.',
      'Design Load: jobs with no due date show as grey bars, not a blank gap.',
    ],
  },
  {
    date: '2026-12-11',
    // 18:47 SGT, decoded from the production deployment's own x-vercel-id
    // epoch 1796986022214, captured the moment /api/version flipped to
    // commit b25ebd0 (Group by client, month view titles + day pop-up, Show
    // my jobs, installer Tomorrow + Drivers view). Never the local clock
    // (CLAUDE.md).
    // Bumped to 19:48 SGT for commit aff8c1b (job history), x-vercel-id
    // epoch 1796989729642.
    time: '19:48',
    added: [
      'Every job has a History list at the bottom: who changed what, and when.',
      'My jobs panel: tick "Group by client" to list jobs under company and client name.',
      'Month view shows job titles. Tap a day for its jobs, then a job to open it.',
      'Sales and coordinators: tick "Show my jobs" in Month view to see only yours.',
      'Installers: All Jobs has a Drivers view, grouping the day\'s jobs by team.',
    ],
    improved: [
      'Installers: "Up next" is now "Tomorrow" and lists tomorrow\'s jobs.',
      'Drivers and Week views show the date, with the jump calendar and Today button.',
    ],
  },
  {
    date: '2026-12-10',
    // 17:47 SGT, decoded from the production deployment's own x-vercel-id
    // epoch 1796896076224, captured the moment /api/version flipped to
    // commit f6883eb (Person-in-Charge required and moved into Job Details).
    // Never the local clock (CLAUDE.md).
    time: '17:47',
    headsUp: [
      'Person-in-Charge is now required before a job leaves Drafts. Schedulers: it starts blank on your new and duplicated jobs, so pick the sales person.',
    ],
    improved: [
      'Person-in-Charge and Sub POC / Coordinators moved into Job Details, above Production ready / DO issued.',
    ],
  },
  {
    date: '2026-12-07',
    // 17:26 SGT, decoded from the production deployment's own x-vercel-id
    // epoch 1796635591478, captured the moment /api/version flipped to
    // commit 8cceef3 (anyone as driver, Unassigned counts support crew,
    // designer review fixes). Never the local clock (CLAUDE.md).
    time: '17:26',
    added: [
      'Schedulers: tap "Show everyone" beside Drivers on a job to pick anyone as its driver.',
    ],
    improved: [
      'The Unassigned list in My Jobs now skips jobs that already have support crew confirmed.',
    ],
    fixed: [
      'Designers can no longer be changed on a completed job.',
      'Client OK now asks for a designer or "None" if the job has neither.',
    ],
  },
  {
    date: '2026-12-05',
    // 10:46 SGT, decoded from the production deployment's own x-vercel-id
    // epoch 1796438780474, captured the moment /api/version flipped to
    // commit 4215545 (designer or None, Unassigned tab, phone-size My Jobs
    // panel; 945e022 designers-at-every-stage rode along). Never the local
    // clock (CLAUDE.md).
    time: '10:46',
    headsUp: [
      'Every job now needs a designer picked, or "None", before it can move to Ongoing or onto the schedule. Older jobs will ask once the next time they are pushed.',
    ],
    added: [
      'Schedulers: a new "Unassigned" list in My Jobs shows scheduled jobs with no driver, under each sales person.',
      'Designers can be picked at any stage, including Drafts. They are told once the job is Ongoing.',
    ],
    improved: [
      'The design brief description is no longer required.',
      'My Jobs on a phone now fills the screen, with bigger text and buttons.',
    ],
  },
  {
    date: '2026-11-19',
    // 12:44 SGT, decoded from the production deployment's own x-vercel-id
    // epoch 1795063458526, captured the moment /api/version flipped to
    // dff12c0ffc67 (commit 3114579: chat on Ongoing jobs, multi-file chat,
    // gallery batch download, multi-day jobs not red). Never the local clock
    // (CLAUDE.md).
    time: '12:44',
    added: [
      'Job chat now opens as soon as a job is Ongoing.',
      'Attach several files at once in a job\'s chat.',
      'Gallery: tick several photos or files, then tap Download to save them all.',
    ],
    fixed: [
      'Jobs that run over several days no longer turn red before their last day.',
      'A chat file that failed to upload no longer looks as if it was sent.',
    ],
  },
  {
    date: '2026-11-17',
    // 19:24 SGT, decoded from the production deployment's own x-vercel-id
    // epoch 1794914668463, captured the moment /api/version flipped to
    // 4bbcde0661e2 (commit d12a1d9, column K + the year in L2). The 16 Nov
    // release (bc5d191, 19:56, epoch 1794830185272) is folded in here: the
    // sheet only changes once Nic pastes the new script, after this release.
    // Never the local clock (CLAUDE.md).
    time: '19:24',
    improved: [
      'The Greenqubes Jobs sheet now follows the scheduler\'s layout, each day grouped by driver.',
      'Each driver\'s jobs show in their colour: CK purple, Rintu green, Xiao Yi yellow.',
      'Strict times are a red cell; Production and DO get a tick when done.',
      'Each day ends with who\'s on MC, leave or a course, and any holiday.',
      'The week\'s year now shows at the top of each tab.',
    ],
  },
  {
    date: '2026-11-13',
    // 18:55 SGT, decoded from the production deployment's own x-vercel-id
    // epoch 1794567319662, captured the moment /api/version flipped to
    // ddb25f175111 (commit 8b076b8, groups fixes). The 16:23 release
    // (5de80ba, job groups + the sheet's full automation, epoch
    // 1794558227053) is folded into this same entry. Never the local clock
    // (CLAUDE.md).
    time: '18:55',
    headsUp: [
      'From tonight, the Greenqubes Jobs sheet fills itself from the app every hour. Don\'t type in it: add jobs in the app.',
    ],
    added: [
      'Jobs tab: tick jobs and tap **Group** to fold them into one named row.',
      'Use **Add to group** and **Remove from group**, or drag jobs in and out on a computer.',
      'Open a group to **Rename** or **Ungroup** it.',
    ],
    fixed: [
      'Dragging a job into a group now shows the whole row, not just its title.',
      'Renaming a group no longer flashes the previous name.',
    ],
  },
  {
    date: '2026-11-12',
    // 20:08 SGT, decoded from the production deployment's own x-vercel-id
    // epoch 1794485335055, captured the moment /api/version flipped to
    // a222744d13f8 (commit f6ffbb6, gallery + bulk move back + chat open to
    // the office). Never the local clock (CLAUDE.md).
    time: '20:08',
    added: [
      'Every job has a **Gallery** (below the chat on a computer): all its photos, files and links.',
      'Gallery: **Delete for me** hides a photo or file just for you.',
      'Your own chat photos can be deleted for everyone within 24 hours of sending.',
      'Jobs tab: tick several jobs to move them back a stage at once.',
    ],
    improved: [
      'Office staff can now open and post in any job\'s chat.',
      'The full-screen photo viewer has bigger Download and Delete buttons.',
    ],
  },
  {
    date: '2026-11-11',
    // 14:35 SGT, decoded from the production deployment's own x-vercel-id
    // epoch 1794378931237, captured the moment /api/version flipped to
    // d512b71aad6f (commit 65b9f0c, installer Team box + All Jobs + side
    // panel lines). Never the local clock (CLAUDE.md).
    time: '14:35',
    added: [
      'Installers: **All Jobs** shows every confirmed job for any day, view only.',
      'Installer job cards show the team: driver, support crew and external.',
    ],
    improved: [
      'Installer job cards now show the full address.',
      'The My jobs side panel shows each job\'s address and description.',
    ],
  },
  {
    date: '2026-11-06',
    // 21:35 SGT, decoded from the production deployment's own x-vercel-id
    // epoch 1793972136050, captured the moment /api/version flipped to
    // 575b8278dd3d (commit 08082d5, Change date link). The 13:07 (5b7adfc,
    // To arrange) and 17:58 (c20d4b0, My jobs panel + 4pm check) releases
    // are folded into this same entry. Never the local clock (CLAUDE.md).
    time: '21:35',
    headsUp: [
      'Sales: when a job is ready, tap **Ready to install** to send it to the scheduler.',
      'Schedulers: the Jobs tab now opens on **To arrange**, your list of jobs needing a date.',
    ],
    added: [
      'To arrange, a third list in the Jobs tab after Drafts and Ongoing.',
      'Sales can suggest a day range, a fixed day or any day, plus a time.',
      'Schedulers offer a date, time and crew for sales to check with the client.',
      '**Client OK** puts the job on the schedule; **Client said no** sends it back.',
      'The My jobs side panel has a To arrange section too.',
      'The 4pm "Jobs still to arrange" message now lists To arrange jobs.',
      'Schedulers: offered the wrong date? Tap **Change date** on the card to redo it.',
    ],
  },
  {
    date: '2026-11-04',
    // 21:45 SGT, decoded from the production deployment's own x-vercel-id
    // epoch 1793799946344, captured the moment /api/version flipped to
    // a38ee4a7c649 (commit b1c0ddf, completed-job photo fixes). Never the
    // local clock (CLAUDE.md).
    time: '21:45',
    headsUp: [
      'Schedulers: to close a job with no photos, use **Mark job complete**. Don\'t upload a stand-in photo.',
    ],
    added: [
      'Sales and schedulers can add or remove completion photos and signed DOs on completed jobs.',
    ],
  },
  {
    date: '2026-10-30',
    // 17:22 SGT, decoded from the production deployment's own x-vercel-id
    // epoch 1793352177376, captured the moment /api/version flipped to
    // 1bee5e8921ac (commit fcb0e69, client number auto-fill). Never the
    // local clock (CLAUDE.md).
    time: '17:22',
    added: [
      'Picking a client name fills in the contact number they used last time.',
      'Switching to a client with no number offers to keep the previous one.',
    ],
    fixed: [
      'The client name list now opens on saved jobs, not only new ones.',
    ],
  },
  {
    date: '2026-10-27',
    // 18:07 SGT, decoded from the production deployment's own x-vercel-id
    // epoch 1793095655576, captured the moment /api/version flipped to
    // 4074130bc039 (commit 76cdb47, Schedule | Completed switch). Never the
    // local clock (CLAUDE.md).
    time: '18:07',
    headsUp: [
      'The Completed tab is gone — use the Completed switch at the top of Schedule or My Jobs.',
    ],
    added: [
      'A Today button on the Drivers view.',
    ],
    improved: [
      'The date strip shows last and next month — tap one to jump there.',
      'The Drivers view says "On This Day" when you look at other dates.',
      'Bigger, bolder arrow buttons on the schedule and the date strip.',
    ],
    fixed: [
      'The arrows on the Drivers view now move one day at a time.',
    ],
  },
  {
    date: '2026-10-26',
    // 21:22 SGT, decoded from the production deployment's own x-vercel-id
    // epoch 1793020929999, captured the moment /api/version flipped to
    // eac95c302fc4 (commit 566081e, Support crew departments). Earlier
    // releases today: 17:21 (f52571a, My Jobs), 20:46 (ae99462, schedule
    // search). Never the local clock (CLAUDE.md).
    time: '21:22',
    headsUp: [
      'The ✕ on the My Jobs panel is now a search box — close it with the edge arrow.',
    ],
    added: [
      'Search My Jobs by title, company, client or location.',
    ],
    improved: [
      'Schedule search finds jobs on every date — tap a result to jump to it.',
      'Schedule search now also looks at job titles and client names.',
      'Support crew filters by department: Carpentry, Painter, Metalwork, Printing, Electrician.',
      'Designers can be added to Support crew again.',
      'My Jobs sections are colour-coded and fold away from their heading.',
      'Long job titles in My Jobs now show on two lines.',
    ],
  },
  {
    date: '2026-10-21',
    // 15:14 SGT, decoded from the production deployment's own x-vercel-id
    // epoch 1792566844307, captured the moment /api/version flipped to
    // 210699131799 (commit 195b2df). The first release of the day was 12:56
    // (ec96881). Never the local clock (CLAUDE.md).
    time: '15:14',
    headsUp: [
      'Schedulers can only move jobs they created back to Drafts.',
    ],
    fixed: [
      'Schedulers can push Ongoing jobs to the schedule from the job page.',
      'Crew a scheduler picks on an Ongoing job is confirmed when it is pushed.',
    ],
  },
  {
    date: '2026-10-19',
    // 18:49 SGT, decoded from the production deployment's own x-vercel-id
    // epoch 1792406957136, captured the moment /api/version flipped to
    // commit 40f1bfe. Never the local clock (CLAUDE.md).
    time: '18:49',
    headsUp: [
      'The Pending tab is now Jobs. Your old pending jobs are under Drafts.',
      'Drafts stay private. Move a job to Ongoing once the client confirms — the office then sees it.',
      'Moving a Scheduled job back to Ongoing takes its crew off the job.',
    ],
    added: [
      'Ongoing jobs: client confirmed, install date can come later.',
      'Designers can start work on Ongoing jobs before the install date is set.',
      'My Jobs panel on Schedule and Jobs — tap a job to jump to it.',
      'Schedulers get a Not scheduled list showing every Ongoing job.',
      'Designers see the jobs assigned to them in the panel until completed.',
      'Designers, production and HR can attach files on Ongoing and Scheduled jobs.',
    ],
  },
  {
    date: '2026-10-12',
    // 18:16 SGT, decoded from the production deployment's own x-vercel-id
    // epoch 1791800219629, captured the moment /api/version flipped to
    // 2b1450939704 (commit f9cb986). Never the local clock (CLAUDE.md).
    time: '18:16',
    added: [
      'HR can record staff away on courses or work trips, on the Leave page.',
      'An amber "Away" strip shows under On leave; tap it for the trip details.',
      'Scheduling someone who is away gives an amber warning — you can still assign them.',
    ],
  },
  {
    date: '2026-10-07',
    // 16:52 SGT, decoded from the production deployment's own x-vercel-id
    // epoch 1791363160237, captured the moment /api/version flipped to
    // 4a476cf52f68 (commit 9664b22). Never the local clock (CLAUDE.md).
    time: '16:52',
    headsUp: [
      'For the best DO scans, put the paper on something dark or plain — not on other papers.',
    ],
    added: [
      'Scan button in Signed DO turns a photo into a clean, straight PDF.',
      'On a PC, scan any DO photo already on a job; the PDF also downloads.',
    ],
    fixed: [
      'Error messages now show on top of pop-ups instead of hiding behind them.',
    ],
  },
  {
    date: '2026-09-28',
    // 21:23 SGT (bumped from 21:01 — the Job Bin release landed the same
    // evening), decoded from the production deployment's own x-vercel-id
    // epoch 1790601830215, captured the moment /api/version flipped to
    // c36efbc7aebd. This machine reports MPST and TZ= is ignored, so the
    // local clock is never the source (CLAUDE.md).
    time: '21:23',
    headsUp: [
      'Deleted jobs now go to a Bin. Profile picture → Bin to restore one for 3 months.',
      'Draft jobs are now visible only to their creator, sales PIC and coordinators.',
      'Support crew now lists only scheduler, coordinator, installer and production staff.',
    ],
    added: [
      'Translate button on Job Description, for Chinese and Bengali profiles.',
      'Role filter buttons under Support crew.',
      'Support crew can be picked when creating a new job.',
    ],
    improved: [
      'Wrong completion photos and signed DOs can be deleted by anyone on the job.',
      'Photos stay deletable for 24 hours after a job is completed.',
    ],
  },
  {
    date: '2026-09-18',
    // 15:28 SGT, decoded from the production deployment's own x-vercel-id
    // epoch AFTER it landed — captured at the moment the build flipped rather
    // than whenever it was next looked at. This machine reports MPST and TZ=
    // is ignored, so the local clock is never the source (CLAUDE.md).
    time: '15:28',
    improved: [
      'The schedule stays on the date you were viewing after you open a job.',
      'Closing the tab resets it to today.',
    ],
  },
  {
    date: '2026-09-17',
    // 18:42 SGT, decoded from the production deployment's own x-vercel-id
    // epoch AFTER it landed. This machine reports MPST and TZ= is ignored,
    // so the local clock is never the source (CLAUDE.md).
    time: '18:42',
    headsUp: [
      'Schedulers: the new Drivers view is where you arrange the day. Drag jobs between drivers.',
      'Everyone: tap your profile picture → Connect Summary, or the daily job messages cannot reach you.',
      'Swiping a job card sideways no longer deletes it. Use Delete on the job page instead.',
    ],
    added: [
      'Drivers view on the schedule — a coloured container per driver.',
      'Drag a job to another driver; it asks before anything is saved.',
      'A 6pm message with your jobs tomorrow and anything that changed.',
      'A 4pm message to schedulers listing every job still without a driver.',
      'Job cards now show the outside contractors on a job.',
    ],
    improved: [
      'Dragging a job shows a card following your cursor.',
      'External installers no longer accept or decline — agreed by phone beforehand.',
    ],
    fixed: [
      'A job crewed only by an outside contractor no longer looks unstaffed.',
    ],
    known: [
      'The daily messages reach only people who have tapped Connect Summary.',
      'Nobody is notified when a scheduled job’s date moves — a fix is being designed.',
    ],
  },
  {
    date: '2026-09-15',
    // 20:17 SGT — bumped from 19:40 when a second release went out the same
    // evening. ONE entry per date (CLAUDE.md): a second entry would not
    // reopen the popup, since `date` is what decides that, so the later
    // release is folded in here and the time moved to the latest deployment.
    // Both times decoded from the production deployment's own x-vercel-id
    // epoch AFTER each deploy landed — this machine reports MPST and TZ= is
    // ignored, so the local clock is never the source.
    time: '20:17',
    headsUp: [
      'Duplicate now leaves the address blank — tap "Use previous address" to bring it back.',
      'The Design brief only opens once a job is on the schedule.',
    ],
    added: [
      '**Attach files while creating a job** — no more saving first, then reopening.',
      'Job cards show the **full address**, plus driver and support crew.',
      'Pick 1, 2 or 3 job cards per row on a wide screen.',
      'Schedulers get a **Pending** tab — saved drafts were unreachable before.',
      'Sales can tick Production ready and DO issued on their own jobs.',
    ],
    improved: [
      'On phones the Design brief moved to the Team tab, above Team.',
      'The status pill now sits in the same corner on every card.',
    ],
    fixed: [
      'Very long titles and addresses no longer spill out of a job card.',
      'Crew names show in full — "Xiao Yi" was showing as "Xiao".',
    ],
  },
  {
    date: '2026-09-14',
    // 19:11 SGT, decoded from the production deployment's x-vercel-id epoch
    // after the deploy landed, per the CLAUDE.md rule. Cross-checked against
    // this machine's UTC epoch + 8h — both agreed to the minute.
    time: '19:11',
    added: [
      'Attach **videos** to completion photos, up to 100MB.',
      'Production can delete wrongly attached photos and videos.',
      'Installers can delete a completion photo they uploaded themselves.',
    ],
    improved: [
      'Failed uploads now say what went wrong instead of just "try again".',
      'Oversized videos are refused straight away, not after the upload.',
    ],
    fixed: [
      'The time picker is no longer cut off, and scrolls through the whole day.',
      'Address suggestions no longer pop open when you open a job.',
      'The chat window now opens beside its button after you move it.',
      'Error messages show in red. They had been green since August.',
    ],
  },
  {
    date: '2026-09-11',
    // Its own entry rather than added to the 10th on purpose: the popup only
    // reopens when the newest DATE is one the reader has not seen, and the
    // whole point of this entry is that everyone reads the log-in line.
    // 12:35 SGT — the production deployment's own clock, which is the rule
    // (Nic: "follow deployment time"). 11:26 was written here first from a
    // human reading and was an hour+ out. The decode was checked three ways
    // that afternoon and all three agreed to the second: this machine's UTC
    // epoch, Vercel's `Date` response header, and the x-vercel-id epoch. It is
    // only the shell's local-time LABEL that lies here (it says MPST).
    time: '12:35',
    headsUp: [
      '**LOG OUT AND LOG IN AGAIN** once, to switch on automatic updates.',
      'After that the app updates itself — if you are mid-typing it waits and shows a bar to tap.',
    ],
    improved: [
      'What\'s new is twice as wide on a computer.',
      'Older releases fold away here — tap a date to open it.',
    ],
  },
  {
    date: '2026-09-10',
    // 19:35 SGT — bumped from 18:46 when the second release of the day landed
    // (auto-refresh + the assistant scoring lines), per the one-entry-per-date
    // rule. Decoded from the production deployment's own x-vercel-id epoch
    // (UTC+8), probed after it landed. Never from a shell clock: this machine
    // reports MPST and `TZ=Asia/Singapore date` silently returns UTC.
    time: '19:35',
    headsUp: [
      'A job cannot go on the schedule until title, date, company, client, contact number and address are filled.',
      'Those details can be changed later, but not left empty.',
      'The app now updates itself — if you are mid-typing it waits and shows a bar to tap.',
    ],
    added: [
      'Start typing an address and pick it from the list — unit number and postcode fill in.',
      'Open Maps button beside the address.',
      'Call button beside the client contact number.',
      'End Date on a job, so it shows on every day it runs.',
    ],
    improved: [
      'Duplicating a job now copies the address too.',
      'Jobs with no start time are always a flexible window.',
      'Error messages sit beside the field name, in red.',
      'Knowledge saved from the assistant can now be filed for every role, not four.',
      'Anything about a person\'s leave, pay or medical matters stays with HR.',
    ],
    fixed: [
      'The Monday digest no longer offers to save answers the knowledge base already had.',
    ],
  },
  {
    date: '2026-09-09',
    // Bumped, not duplicated — one entry per DATE, so the popup does not
    // re-nag anyone who already read today's release.
    // 15:24 = the Vercel PRODUCTION deployment time for this release, read
    // off the deployment itself. Do NOT compute it with
    // `TZ=Asia/Singapore date` — that silently returns UTC in this shell and
    // put 07:33 here first (see CLAUDE.md session-end step 4).
    time: '15:24',
    headsUp: [
      'The schedule now shows who is on leave and every public holiday, to everyone.',
      'Everyone sees who is away — only HR and the admin can see the reason.',
      'A new HR / Finance role can see every job\'s prices, view-only.',
    ],
    added: [
      'HR / Finance role, with its own Leave page and read-only job pages.',
      'Leave records with morning and afternoon half days, kept by HR.',
      'Putting someone on a job while they are on leave now warns in red.',
      'Company events like a retreat show across every day they run.',
      'Singapore public holidays for 2026 appear on the schedule.',
    ],
    improved: [
      'Buttons and status labels now read properly instead of all lowercase.',
      'The Leave page fits a phone screen when adding or editing an entry.',
    ],
  },
  {
    date: '2026-09-07',
    time: '20:56',
    headsUp: [
      'The Installers list on a job is now Drivers, and shows only people ticked as Driver. Everyone else picks from Support crew just below it — nobody was removed and no job lost its crew.',
      'The FCFS board now shows driver rows only.',
    ],
    added: [
      'Sales can close off jobs they are Person-in-Charge for.',
      'Coordinators can close off jobs they are assigned to.',
      'Filter by role when picking a Person-in-Charge or Sub POC.',
    ],
    improved: [
      '"Mark job complete" now sits beside Save at the bottom of the job form.',
      'The job button row wraps on a phone instead of running off the screen.',
    ],
    fixed: [
      'Sales can add and remove coordinators on a job again.',
      'Sales edits to a job already on the schedule are no longer silently discarded.',
      'A closed job now offers "Reopen job" instead of pushing it to the schedule again.',
      'A save the system refuses now says so, instead of reporting success.',
    ],
    known: [
      'Nobody is notified when a scheduled job’s date moves — a fix is being designed.',
    ],
  },
]

/** The date the reader must have seen for the popup to stay closed. */
export const LATEST_CHANGELOG_DATE = CHANGELOG[0]?.date ?? ''

/** Per-person, per-device marker — mirrors the tour's seen flag. */
export function changelogSeenKey(userId: string): string {
  return `changelog-seen:${userId}`
}
