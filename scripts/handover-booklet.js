// Builds docs/Greenqubes Ops - Handover Book.docx, the Word form of docs/handover.md.
// The text lives in BOTH files: change them together (CLAUDE.md, session end step 5).
// The docx library is not a project dependency. To rebuild, from a scratch folder:
//   npm install docx && node <repo>/scripts/handover-booklet.js "<repo>/docs/Greenqubes Ops - Handover Book.docx"
// (run it from the scratch folder so require('docx') resolves there, e.g. copy this file in first).
// Then open the result in Word and check it is still 11 pages with no stray last line.
const fs = require('fs');
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType,
  ShadingType, BorderStyle, AlignmentType, HeadingLevel, PageBreak, Header, Footer,
  PageNumber, LevelFormat, VerticalAlign, TabStopType,
} = require('docx');

const FONT = 'Arial';
const SLATE = '4A5158';
const LIME = '91C740';
const SOFT = 'F1F6E8';
const GREY = 'F2F3F4';
const W = 9638; // A4 width minus 2 cm margins, in DXA

// **bold** inline markup -> runs
function runs(text, base = {}) {
  return text.split(/(\*\*[^*]+\*\*)/).filter(Boolean).map((part) =>
    part.startsWith('**')
      ? new TextRun({ text: part.slice(2, -2), bold: true, font: FONT, ...base })
      : new TextRun({ text: part, font: FONT, ...base }));
}
const p = (text, opts = {}) =>
  new Paragraph({ children: runs(text, opts.run), spacing: { after: 120, line: 300 }, ...opts.para });
const bullet = (text, level = 0) =>
  new Paragraph({ children: runs(text), numbering: { reference: 'bul', level }, spacing: { after: 80, line: 290 } });
const step = (text, ref = 'num') =>
  new Paragraph({ children: runs(text), numbering: { reference: ref, level: 0 }, spacing: { after: 100, line: 290 } });
const h1 = (text) => new Paragraph({ heading: HeadingLevel.HEADING_1, pageBreakBefore: true, children: [new TextRun({ text, font: FONT })] });
const h2 = (text) => new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun({ text, font: FONT })] });
const rule = () => new Paragraph({ border: { bottom: { style: BorderStyle.SINGLE, size: 12, color: LIME, space: 1 } }, spacing: { after: 200 } });
const gap = (n = 120) => new Paragraph({ spacing: { after: n }, children: [] });

const thin = { style: BorderStyle.SINGLE, size: 4, color: 'C9CDD1' };
const borders = { top: thin, bottom: thin, left: thin, right: thin };
function cell(text, width, { head = false, fill } = {}) {
  const lines = Array.isArray(text) ? text : [text];
  return new TableCell({
    width: { size: width, type: WidthType.DXA },
    borders,
    verticalAlign: VerticalAlign.TOP,
    margins: { top: 90, bottom: 90, left: 120, right: 120 },
    shading: head ? { type: ShadingType.CLEAR, fill: SLATE, color: 'auto' }
      : fill ? { type: ShadingType.CLEAR, fill, color: 'auto' } : undefined,
    children: lines.map((t) => new Paragraph({
      spacing: { after: 40, line: 270 },
      children: runs(t, head ? { bold: true, color: 'FFFFFF', size: 20 } : { size: 20 }),
    })),
  });
}
function table(widths, head, rows) {
  return new Table({
    width: { size: W, type: WidthType.DXA },
    columnWidths: widths,
    rows: [
      ...(head ? [new TableRow({ tableHeader: true, cantSplit: true, children: head.map((t, i) => cell(t, widths[i], { head: true })) })] : []),
      ...rows.map((r, ri) => new TableRow({
        cantSplit: true,
        children: r.map((t, i) => cell(t, widths[i], { fill: ri % 2 ? GREY : undefined })),
      })),
    ],
  });
}
// Tinted call-out box
function box(title, lines, fill = SOFT) {
  const edge = { style: BorderStyle.SINGLE, size: 4, color: LIME };
  return new Table({
    width: { size: W, type: WidthType.DXA },
    columnWidths: [W],
    rows: [new TableRow({ cantSplit: true, children: [new TableCell({
      width: { size: W, type: WidthType.DXA },
      shading: { type: ShadingType.CLEAR, fill, color: 'auto' },
      borders: { top: edge, bottom: edge, right: edge, left: { style: BorderStyle.SINGLE, size: 36, color: LIME } },
      margins: { top: 140, bottom: 140, left: 220, right: 200 },
      children: [
        new Paragraph({ spacing: { after: 80 }, children: [new TextRun({ text: title, bold: true, font: FONT, size: 24, color: SLATE })] }),
        ...lines.map((t) => new Paragraph({ spacing: { after: 60, line: 290 }, children: runs(t) })),
      ],
    })] })],
  });
}

const children = [];
const add = (...x) => children.push(...x);

// ───────── Cover ─────────
add(
  gap(2600),
  new Paragraph({ spacing: { after: 120 }, children: [new TextRun({ text: 'GREENQUBES OPS', font: FONT, size: 28, bold: true, color: LIME, characterSpacing: 60 })] }),
  new Paragraph({ spacing: { after: 200 }, children: [new TextRun({ text: 'Handover Book', font: FONT, size: 84, bold: true, color: SLATE })] }),
  rule(),
  p('How to keep the company\u2019s operations app running, and how to carry on the work, when Nicholas is away or has left.', { run: { size: 26, color: SLATE }, para: { spacing: { after: 1800, line: 340 } } }),
  table([2600, 7038], null, [
    ['**Written**', '14 December 2026'],
    ['**Prepared by**', 'Nicholas Wong, with Claude'],
    ['**For**', 'Whoever looks after the app in his absence. No coding background needed.'],
    ['**Live app**', 'https://greenqubes-ops.vercel.app'],
    ['**Passwords**', 'None are written in this book, on purpose. It only says where each one is kept.'],
  ]),
);

// ───────── Contents ─────────
add(h1('Contents'), rule());
[
  ['1', 'What this system is'],
  ['2', 'If Nicholas is away for a few days'],
  ['3', 'If the app is down or badly broken'],
  ['', 'How to roll back the live app'],
  ['4', 'Accounts: who holds the keys'],
  ['5', 'What runs by itself'],
  ['6', 'Carrying on the work without Nicholas'],
  ['7', 'Gaps to close'],
  ['', 'Record of changes to this book'],
].forEach(([n, t]) => add(new Paragraph({
  spacing: { after: 140 },
  tabStops: [{ type: TabStopType.LEFT, position: 700 }],
  children: [new TextRun({ text: `${n}\t`, font: FONT, bold: true, color: LIME, size: 26 }), new TextRun({ text: t, font: FONT, size: n ? 26 : 22, color: n ? '000000' : '5F666D' })],
})));
add(
  gap(300),
  box('How to use this book', [
    'Something is wrong right now: go to **section 3**.',
    'Nicholas is on leave and you need to do something in the app: **section 2**.',
    'You are taking the system over: read **sections 1, 4 and 6** first.',
    'Wherever you see **GAP**, that item is not solved yet. All gaps are listed in **section 7**.',
  ]),
  gap(200),
  p('Keep this book current. Review it whenever an account, a password holder or a machine changes, and note the change on the last page.', { run: { color: '5F666D', size: 20 } }),
);

// ───────── 1 ─────────
add(h1('1.  What this system is'), rule(),
  bullet('A web app the whole company uses every day: sales, schedulers, coordinators, designers, production, installers and HR.'),
  bullet('It holds every job, the schedule, crew assignments, job files and photos, leave, and the Telegram messages that tell people what to do.'),
  bullet('Live address: **https://greenqubes-ops.vercel.app**'),
  bullet('It was built by Nicholas working with Claude, an AI coding assistant. There is no outside vendor and no support contract.'),
  gap(160),
  h2('In numbers, on 14 December 2026'),
  table([3200, 6438], ['Measure', 'Figure'], [
    ['People using it', '38, across 8 roles'],
    ['Jobs handled', '473, of which 410 are completed'],
    ['Files and photos stored', '1,524'],
    ['In daily use since', 'Early September 2026 (work began 30 April 2026)'],
    ['Updates announced to the team', '28 since September'],
  ]),
  gap(160),
  h2('What it costs to run each month'),
  table([3000, 2600, 4038], ['Service', 'Cost', 'Note'], [
    ['Claude Max plan', 'S$149.99', 'Used to build and maintain the app, and by the overnight auto-fixer'],
    ['Vercel', 'US$21.80', 'Runs the live app'],
    ['Cloudflare', 'US$5', 'Photo and file storage'],
    ['Anthropic API', 'US$20 per top-up', 'Tops itself up by US$20 whenever the balance falls to US$5. How often depends on use.'],
    ['Voyage AI', 'US$0', 'Free at this size. A card is on file for any future charge.'],
    ['Google Cloud', 'US$0', 'Free at this size. A card is on file for any future charge.'],
    ['Supabase', 'US$0', 'Free plan. No card on file.'],
  ]),
  p('All of the above are billed to Nicholas’s personal credit card, and he claims them back from the company each month (see section 7, gap 8).', { run: { color: '5F666D', size: 20 } }),
);

// ───────── 2 ─────────
add(h1('2.  If Nicholas is away for a few days'), rule(),
  box('The app runs by itself', ['Nothing needs doing each day. Every timed message in section 5 goes out on its own.']),
  gap(160),
  h2('What waits until he is back'),
  bullet('New features and changes.'),
  bullet('Fixes from the overnight auto-fixer. It prepares fixes each night, but nothing goes live until Nicholas approves it on Telegram. Unapproved fixes simply wait.'),
  h2('What someone else can do meanwhile'),
  p('These need the GreenqubesAI admin login to the app.'),
  table([3600, 6038], ['To do this', 'Go here'], [
    ['Add, remove or change a person', 'Profile picture \u2192 Admin \u2192 Users'],
    ['Bring back a deleted job', 'Profile picture \u2192 Bin'],
    ['See if something is failing', 'Admin \u2192 Health. Every timed job shows its last run. A failed one shows in red.'],
    ['See what staff have reported', 'Admin \u2192 Bugs, and Admin \u2192 Crashes'],
  ]),
  gap(160),
  p('There is no second admin in the app yet. One will be added when there is a suitable person (decided 14 December 2026).', { run: { color: '5F666D' } }),
);

// ───────── 3 ─────────
add(h1('3.  If the app is down or badly broken'), rule(),
  p('Work down this list and stop when it is fixed.'),
  step('**Is it only one person?** Ask them to close the tab and open it again, then to log out and in.', 'n3'),
  step('**Check the services themselves.** Vercel, Supabase and Cloudflare each have a public status page. If one is having an outage, wait. Nothing on our side will fix it.', 'n3'),
  step('**Ask Claude before changing anything.** See the box below.', 'n3'),
  step('**Roll back,** only if Claude advises it or nobody can reach Claude. Steps are on the next page.', 'n3'),
  step('**Still broken:** this needs someone who can work on the code. See section 6.', 'n3'),
  gap(120),
  box('Ask Claude first', [
    'Open Claude Code in the project folder. It is installed on Nicholas\u2019s PC and on the server PC in the office.',
    'Say what is wrong in plain words: what people see, since when, and on which screen. For example:',
    '**\u201CSince 3pm nobody can open a job. Don\u2019t change anything yet, just tell me what happened.\u201D**',
    'Claude can see what went live and when, read the error logs and check the database. It will say whether a roll-back is the right move.',
    'Follow its advice. A roll-back done on a guess can make things worse.',
  ]),
  gap(160),
  p('**The data is safe during all of this.** An app outage does not delete jobs or files.'),
);

add(h1('How to roll back the live app'), rule(),
  p('A roll-back puts the previous version of the app back on the live address. It takes about a minute and can be undone.'),
  table([4819, 4819], ['It helps when', 'It does not help when'], [
    ['The trouble started straight after a new version went live.',
      ['A service is having an outage (step 2).', 'The trouble started with a database change. A roll-back does not undo database changes, and the older version may not work with the newer database. Ask Claude.', 'Only one person is affected.']],
  ]),
  gap(160),
  h2('Steps'),
  step('Sign in to Vercel with the GreenqubesAI email. Open the project **greenqubes-ops**.', 'nrb'),
  step('Open the **Deployments** tab. Look only at rows marked **Production**. The top one, marked **Current**, is the live version.', 'nrb'),
  step('Find the newest Production row from **before** the trouble started. Its status must be **Ready**.', 'nrb'),
  step('On that row, open the **\u22EF** menu \u2192 **Instant Rollback** \u2192 confirm. On some plans only the version just before the current one can be chosen.', 'nrb'),
  step('Wait a minute. Open https://greenqubes-ops.vercel.app/login in a fresh tab and check it loads. Staff tabs refresh themselves within about three minutes.', 'nrb'),
  p('The menu names above were written from general knowledge of Vercel and have not been tried on this account. The wording on screen may differ slightly.', { run: { color: '5F666D', size: 20 } }),
  h2('Afterwards'),
  bullet('**New versions stop going live by themselves.** Vercel holds the live address on the old version until someone undoes it: Deployments \u2192 the row to make live \u2192 **\u22EF** \u2192 **Promote to Production** (or **Undo Rollback**). Until then, the auto-fixer\u2019s approved fixes will not reach the live app either.'),
  bullet('**The faulty version is still in the code.** The roll-back only changes what is shown. Someone must still fix or reverse the faulty change, or it comes back with the next release. Tell Claude a roll-back was done, and when.'),
  bullet('Write down the time of the roll-back and which version was chosen.'),
);

// ───────── 4 ─────────
add(h1('4.  Accounts: who holds the keys'), rule(),
  box('One mailbox owns almost everything', [
    'The company\u2019s **GreenqubesAI mailbox** is the login for nearly every service below.',
    '**Nicholas and Benny (manager) both hold that mailbox\u2019s password.**',
    'Nicholas holds the password for each service. Benny can get into any of them with \u201Cforgot password\u201D, which sends a reset link to that mailbox.',
  ]),
  gap(80),
  table([1900, 3338, 2500, 1900], ['Service', 'What it does for us', 'Login', 'Password held by'], [
    ['GreenqubesAI Gmail account', 'The mailbox behind every login below', 'GreenqubesAI email', 'Nicholas and Benny (manager)'],
    ['GitHub', 'Stores all the code and its full history', 'GreenqubesAI email', 'Benny (manager)'],
    ['Vercel', 'Runs the live app and the timed jobs', 'GreenqubesAI email', 'Nicholas'],
    ['Supabase', 'The database and staff sign-in', 'GreenqubesAI email', 'Nicholas'],
    ['Cloudflare', 'Stores every photo and file', 'GreenqubesAI email', 'Nicholas'],
    ['Voyage AI', 'Search over company knowledge', 'GreenqubesAI email', 'Nicholas'],
    ['Google Cloud', 'Address suggestions on the job form', 'GreenqubesAI email', 'Nicholas'],
    ['Google Sheets', 'The view-only Greenqubes Jobs sheet', 'GreenqubesAI email', 'Nicholas'],
    ['Anthropic API account', 'The assistant, translation and scoring inside the app', 'GreenqubesAI email (since 14 Dec 2026) and Nicholas\u2019s work email', 'Nicholas'],
    ['Claude subscription', 'Claude on both PCs, and the overnight auto-fixer', 'Nicholas\u2019s work email  **GAP**', 'Nicholas'],
    ['Telegram bots (four)', 'Every Telegram message the app sends', 'Nicholas\u2019s personal Telegram  **GAP**', 'Nicholas'],
  ]),
  h2('Not yet written down  (GAP)'),
  bullet('**No company phone.** If any sign-in asks for a code by phone, note whose phone it is. If it is Nicholas’s, Benny’s reset route is blocked without him.'),
  bullet('**Every paid service is billed to Nicholas’s personal credit card.** If the card is cancelled or expires, services stop at the next failed bill.'),
);

// ───────── 5 ─────────
add(h1('5.  What runs by itself'), rule(),
  p('All times are Singapore time.'),
  h2('Run by the live app'),
  table([3000, 6638], ['When', 'What'], [
    ['2:00 AM daily', 'Auto-fixer looks at new bug and crash reports'],
    ['3:00 and 3:30 AM daily', 'Clears out old temporary uploads'],
    ['4:00 AM daily', 'Empties Bin entries past their keep time'],
    ['5:00 AM daily', 'Keeps the separate Warehouse app\u2019s database awake'],
    ['8:00 AM daily', 'Closes off the weekly digest vote'],
    ['8:30 AM daily', 'Design scoring and designer reminders'],
    ['9:00 AM and 6:00 PM daily', 'Overdue job alerts'],
    ['9:00 AM Mondays', 'Weekly digest of assistant conversations'],
    ['4:00 PM daily', '\u201CJobs still to arrange\u201D Telegram to schedulers'],
    ['6:00 PM daily', 'Each crew member\u2019s summary for tomorrow'],
    ['Every hour', 'The Greenqubes Jobs Google Sheet refreshes itself. This one runs inside the sheet, under the Google account that set it up.'],
  ]),
  p('**If the Greenqubes Jobs sheet stops refreshing:** sign in to Google as GreenqubesAI, open the sheet and choose Greenqubes \u2192 Refresh now. A red message names any tab it could not fill. Then choose Greenqubes \u2192 Set up hourly refresh. The refresh should always run from GreenqubesAI: if it runs from a person\u2019s account and that person loses edit rights, it stops.', { para: { spacing: { before: 120, after: 120, line: 300 } } }),
  gap(160),
  h2('Run by the server PC in the office'),
  table([3000, 6638], ['When', 'What'], [
    ['2:00 AM daily', 'Backup: every file and a full copy of the database to E:\\Greenqubes-Archive. Database copies are kept 30 days.'],
    ['2:30 AM daily', 'Company knowledge notes are synced into the assistant'],
  ]),
  gap(120),
  box('If the server PC is off', [
    'If it is switched off, or it restarted and nobody signed in, both jobs stop **without any warning**. The app keeps working, but there are no new backups.',
    '**To check:** open E:\\Greenqubes-Archive\\db and look at the newest file\u2019s date. It should be today\u2019s.',
    'More detail is in the project: docs/server-pc-sync-checklist.md and docs/backup-setup-complete.md.',
    '**GAP:** restoring from a backup has never been practised.',
  ]),
);

// ───────── 6 ─────────
add(h1('6.  Carrying on the work without Nicholas'), rule(),
  h2('Who can do it'),
  p('Someone comfortable building with an AI coding assistant, or a hired developer. The company would likely train or hire for it. Allow about a month to learn the business rules. The code itself is ordinary: Next.js, Supabase (Postgres), Cloudflare R2 and Vercel.'),
  p('**What does not transfer on paper:** knowing what the scheduler, sales and installers actually need, and when to say no. A successor should spend their first weeks with those people, not with the code.'),
  h2('What they need on day one'),
  step('Access to the GitHub repository **Greenqubes/greenqubes-ops**.', 'n6'),
  step('**The secrets file** (.env.local, 31 keys). It is not on GitHub. Today the only copy is on Nicholas\u2019s PC (**GAP**). Every value can also be read again from Vercel \u2192 Settings \u2192 Environment Variables.', 'n6'),
  step('**Claude Code,** opened in the project folder. It reads the project\u2019s own instructions and picks up where the last session ended. It needs a paid Claude account. Two PCs have it installed and signed in: Nicholas\u2019s PC and the server PC, where scripts/open-claude.bat opens it in the right folder. Both use the one Claude account on Nicholas\u2019s work email (**GAP**).', 'n6'),
  h2('Where the knowledge is'),
  table([3700, 5938], ['File in the project', 'What it holds'], [
    ['CLAUDE.md', 'The working rules. Read first.'],
    ['docs/CONTEXT.md', 'Why things are the way they are: every standing decision'],
    ['docs/plan.md', 'The history, session by session'],
    ['docs/nic-checklist.md', 'What is still open'],
    ['docs/superpowers/specs/', 'The design for each feature'],
    ['docs/autofix/', 'How the overnight auto-fixer is set up and what it may touch'],
    ['docs/security-audit-20260813.md', 'The August security review'],
  ]),
  gap(60),
  box('Rules that must not be broken', [
    'Every change goes to the test copy (dev) first and is checked there. Only then does it go to the live app (main).',
    'Database changes are applied before the code that needs them, and each gets the next free number. CLAUDE.md says how.',
    'Test previews share the live database. A \u201Ctest\u201D that changes data changes real data.',
  ]),
);

// ───────── 7 ─────────
const DONE = 'E4F0D0';
function gapRow(n, what, status, done) {
  return new TableRow({ cantSplit: true, children: [
    cell(String(n), 600, { fill: done ? DONE : undefined }),
    cell(what, 6838, { fill: done ? DONE : undefined }),
    cell(status, 2200, { fill: done ? DONE : undefined }),
  ] });
}
add(h1('7.  Gaps to close'), rule(),
  p('Green rows are closed. The rest are open, most urgent first.'),
  new Table({
    width: { size: W, type: WidthType.DXA }, columnWidths: [600, 6838, 2200],
    rows: [
      new TableRow({ tableHeader: true, children: [cell('#', 600, { head: true }), cell('Gap', 6838, { head: true }), cell('Status', 2200, { head: true })] }),
      gapRow(1, ['**A second key holder.** The manager holds the GreenqubesAI mailbox password.', 'Still to check: that no sign-in step sends a code to Nicholas\u2019s own phone.'], '**In place**', true),
      gapRow(2, ['**Anthropic API account** (what the app\u2019s AI features bill to) opened to the GreenqubesAI email.', 'The app\u2019s key belongs to the organisation, not the person, so nothing in the app changed.'], '**Done** 14 Dec 2026', true),
      gapRow(3, ['**Change the database password.** It is written in plain text in an old backup guide inside the project.', 'After changing it in Supabase, update it on the server PC the same day or the backup stops. Then run the backup once to test.'], 'Open'),
      gapRow(4, ['**The Claude subscription** is on Nicholas\u2019s work email and cannot be moved: Anthropic does not allow changing a Claude account\u2019s email (checked 14 Dec 2026).', 'Either the company keeps that mailbox alive after he leaves, for example forwarding it to the GreenqubesAI mailbox; or the plan is cancelled and bought again on a new account, and the auto-fixer\u2019s cloud task is set up again (docs/autofix/SETUP.md, steps 1, 3 and 4).', 'It is the only Claude account on both PCs. If it lapses, \u201Cask Claude first\u201D stops working and so does the auto-fixer.'], 'Open: needs agreement'),
      gapRow(5, ['**Telegram bots** transferred to another holder. There is no company phone, so the receiver would be a trusted person\u2019s own Telegram, such as the manager\u2019s.', 'For each of the four bots, in Telegram\u2019s BotFather: /mybots \u2192 pick the bot \u2192 Transfer Ownership \u2192 choose recipient \u2192 enter the new owner\u2019s Telegram username. The app\u2019s settings do not change.'], 'Open: decide who'),
      gapRow(6, ['**A safe place for passwords.** The service passwords and a copy of the secrets file kept in one company store. Not in chat, not in email.'], 'Open'),
      gapRow(7, ['**A practice restore.** Bring one backup back into a spare database once, and write down the steps.'], 'Open'),
      gapRow(8, ['**Billing.** Every paid service is on Nicholas’s personal credit card. Move each one to a company card. The monthly costs are listed in section 1.'], 'Open'),
      gapRow(9, ['**A second admin** in the app itself.'], 'Deferred until there is a suitable person'),
      gapRow(10, ['**A named backup person,** who sits in on a few sessions and makes one small change themselves, start to finish.'], 'Deferred until there is a suitable person'),
    ],
  }),
);

// ───────── Change record ─────────
add(h1('Record of changes to this book'), rule(),
  p('Add a line whenever an account, a password holder or a machine changes.'),
  table([2000, 5438, 2200], ['Date', 'What changed', 'By'], [
    ['14 Dec 2026', 'First version. Anthropic API account opened to the GreenqubesAI email.', 'Nicholas'],
    ['15 Dec 2026', 'What to do if the Greenqubes Jobs sheet stops refreshing.', 'Nicholas'],
    ...Array.from({ length: 11 }, () => [' ', ' ', ' ']),
  ]),
);

const numLevel = { level: 0, format: LevelFormat.DECIMAL, text: '%1.', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 500, hanging: 400 } }, run: { bold: true, color: SLATE } } };
const doc = new Document({
  creator: 'Greenqubes',
  title: 'Greenqubes Ops: Handover Book',
  styles: {
    default: {
      document: { run: { font: FONT, size: 22 } },
      heading1: { run: { font: FONT, size: 40, bold: true, color: SLATE }, paragraph: { spacing: { before: 0, after: 80 }, keepNext: true } },
      heading2: { run: { font: FONT, size: 26, bold: true, color: SLATE }, paragraph: { spacing: { before: 260, after: 120 }, keepNext: true } },
    },
  },
  numbering: { config: [
    { reference: 'bul', levels: [{ level: 0, format: LevelFormat.BULLET, text: '\u2022', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 500, hanging: 300 } } } }] },
    ...['num', 'n3', 'nrb', 'n6'].map((reference) => ({ reference, levels: [numLevel] })),
  ] },
  sections: [{
    properties: { page: { margin: { top: 1300, bottom: 1200, left: 1134, right: 1134 } }, titlePage: true },
    headers: {
      default: new Header({ children: [new Paragraph({
        border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: 'C9CDD1', space: 4 } },
        children: [new TextRun({ text: 'Greenqubes Ops  \u00B7  Handover Book', font: FONT, size: 16, color: '7A8289' })],
      })] }),
      first: new Header({ children: [new Paragraph({ children: [] })] }),
    },
    footers: {
      default: new Footer({ children: [new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [new TextRun({ text: 'Page ', font: FONT, size: 16, color: '7A8289' }), new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 16, color: '7A8289' }),
          new TextRun({ text: '   \u00B7   Holds no passwords   \u00B7   15 December 2026', font: FONT, size: 16, color: '7A8289' })],
      })] }),
      first: new Footer({ children: [new Paragraph({ children: [] })] }),
    },
    children,
  }],
});

Packer.toBuffer(doc).then((buf) => { fs.writeFileSync(process.argv[2], buf); console.log('wrote', process.argv[2], buf.length); });
