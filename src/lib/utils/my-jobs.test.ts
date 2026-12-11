/**
 * Standalone test for the My Jobs panel's list (no test framework).
 * Run: npx tsx src/lib/utils/my-jobs.test.ts
 * Exits 1 on any failure.
 */
import { byClient, myJobs, unassignedBySales } from './my-jobs'

let failures = 0
function check(name: string, actual: unknown, expected: unknown) {
  const a = JSON.stringify(actual), e = JSON.stringify(expected)
  if (a === e) console.log(`  ✓ ${name}`)
  else { console.error(`  ✗ ${name}\n      expected: ${e}\n      actual:   ${a}`); failures++ }
}
const ME = 'u-me', OTHER = 'u-other'
const j = (id: string, status: string, date: string | null, o: Partial<{ created_by: string; sales_poc_id: string; coordinatorIds: string[]; designerIds: string[]; arrange_state: string }> = {}) => ({
  id, status, date, project_title: id, client: 'C',
  created_by: o.created_by ?? OTHER, sales_poc_id: o.sales_poc_id ?? OTHER, coordinatorIds: o.coordinatorIds ?? [],
  designerIds: o.designerIds ?? [], arrange_state: o.arrange_state ?? null,
})
const jobs = [
  j('made-by-me',  'scheduled', '2026-10-20', { created_by: ME }),
  j('my-pic',      'scheduled', '2026-10-12', { sales_poc_id: ME }),           // Nic's screenshot: "jobs that they are PIC"
  j('coord-on',    'awaiting_date', null,     { coordinatorIds: [ME] }),
  j('dated-pend',  'awaiting_date', '2026-11-01', { created_by: ME }),
  j('my-draft',    'pending', null,           { created_by: ME }),
  j('not-mine',    'scheduled', '2026-10-10'),
  j('done',        'completed', '2026-10-01', { created_by: ME }),
]
const g = myJobs(jobs, ME)
const ids = (xs: Array<{ id: string }>) => xs.map(x => x.id)

// THE TRAP: raw 'pending' is a Draft. Grouping by raw status would put
// my-draft under Ongoing.
check('raw pending lands in Drafts', ids(g.draft), ['my-draft'])
check('Ongoing: dated first, undated last', ids(g.ongoing), ['dated-pend', 'coord-on'])
check('Scheduled: soonest first, creator AND PIC included', ids(g.scheduled), ['my-pic', 'made-by-me'])
check("someone else's job is not mine", [...g.draft, ...g.ongoing, ...g.scheduled].some(x => x.id === 'not-mine'), false)
check('completed drops off', [...g.draft, ...g.ongoing, ...g.scheduled].some(x => x.id === 'done'), false)

console.log('designer mode:')
// Nic, 2026-10-19: a designer's panel lists the jobs ASSIGNED to them, Ongoing
// and Scheduled, until the job is completed — not what they created.
const D = 'u-designer'
const dJobs = [
  j('d-sched',   'scheduled',     '2026-10-25', { designerIds: [D] }),
  j('d-ongoing', 'awaiting_date', null,         { designerIds: [D] }),
  j('d-made',    'scheduled',     '2026-10-21', { created_by: D }),   // made it, not assigned
  j('d-done',    'completed',     '2026-10-01', { designerIds: [D] }),
  j('d-other',   'scheduled',     '2026-10-22', { designerIds: ['u-someone'] }),
]
const dg = myJobs(dJobs, D, 'designer')
check('assigned Ongoing job listed', ids(dg.ongoing), ['d-ongoing'])
check('assigned Scheduled job listed; creating a job is not being assigned', ids(dg.scheduled), ['d-sched'])
check('completed drops off', [...dg.draft, ...dg.ongoing, ...dg.scheduled].some(x => x.id === 'd-done'), false)
check('default mode is unchanged by designerIds', ids(myJobs(dJobs, D).scheduled), ['d-made'])

console.log('scheduler mode:')
// Nic, 2026-10-19: a scheduler arranges EVERYONE's work, so their "Not
// scheduled" list is the whole company — their own drafts, then every Ongoing
// job. NOT the company's scheduled jobs: "wont it flood his side bar?" Their
// own scheduled jobs are under Mine instead.
const S = 'u-sched'
const sJobs = [
  j('s-own-draft',   'pending',       null,         { created_by: S }),
  j('s-other-draft', 'pending',       null,         { created_by: 'u-x' }),   // admin can read every draft — still not theirs
  j('s-ongoing-any', 'awaiting_date', null),                                  // nobody's in particular
  j('s-ongoing-dated', 'awaiting_date', '2026-11-02'),
  j('s-sched-mine',  'scheduled',     '2026-10-30', { created_by: S }),
  j('s-sched-other', 'scheduled',     '2026-10-30'),
  j('s-done',        'completed',     '2026-10-25'),
]
const sg = myJobs(sJobs, S, 'scheduler')
check('only their OWN drafts', ids(sg.draft), ['s-own-draft'])
check('every Ongoing job, dated first', ids(sg.ongoing), ['s-ongoing-dated', 's-ongoing-any'])
check('no scheduled jobs at all — not even their own (that is Mine)', ids(sg.scheduled), [])
check('completed drops off', [...sg.draft, ...sg.ongoing, ...sg.scheduled].some(x => x.id === 's-done'), false)

console.log('To arrange section:')
// Nic, 2026-11-06 (panel screenshot): "this side panel need to include a To
// arrange as well". An Ongoing job sales marked ready is still raw
// awaiting_date — grouping by stage alone left it under Ongoing.
const aJobs = [
  j('a-offered', 'awaiting_date', '2026-11-12', { created_by: ME, arrange_state: 'offered' }),
  j('a-needs',   'awaiting_date', null,         { sales_poc_id: ME, arrange_state: 'needs_date' }),
  j('a-early',   'awaiting_date', '2026-11-09', { coordinatorIds: [ME], arrange_state: 'clash' }),
  j('a-plain',   'awaiting_date', null,         { created_by: ME }),
  j('a-others',  'awaiting_date', null,         { arrange_state: 'no_fit' }),
  j('a-design',  'awaiting_date', null,         { designerIds: [ME], arrange_state: 'needs_date' }),
]
const ag = myJobs(aJobs, ME)
check('a job in To arrange gets its own section, dated first', ids(ag.arrange), ['a-early', 'a-offered', 'a-needs'])
check('…and leaves Ongoing, so it never shows twice', ids(ag.ongoing), ['a-plain'])
check('someone else\'s To arrange job is not mine', ag.arrange.some(x => x.id === 'a-others'), false)
check('scheduler: every To arrange job in the company',
  ids(myJobs(aJobs, 'u-sched', 'scheduler').arrange), ['a-early', 'a-offered', 'a-needs', 'a-others', 'a-design'])
check('scheduler: Ongoing keeps only the plain ones', ids(myJobs(aJobs, 'u-sched', 'scheduler').ongoing), ['a-plain'])
check('designer: an assigned job in To arrange', ids(myJobs(aJobs, ME, 'designer').arrange), ['a-design'])
check('a scheduled job never lands in To arrange', myJobs([j('x', 'scheduled', '2026-11-20', { created_by: ME })], ME).arrange, [])

// The scheduler's Unassigned tab (Nic, 2026-12-04).
const u = (id: string, status: string, date: string | null, pic: string | null, o: { hasCrew?: boolean; date_end?: string; salesName?: string } = {}) =>
  ({ id, status, date, sales_poc_id: pic, ...o })
const ug = unassignedBySales([
  u('late',       'scheduled', '2026-12-10', 's-amy'),
  u('soon',       'scheduled', '2026-12-05', 's-amy'),
  u('has-crew',   'scheduled', '2026-12-06', 's-amy', { hasCrew: true }),
  u('past',       'scheduled', '2026-12-01', 's-amy'),
  u('running',    'scheduled', '2026-12-02', 's-amy', { date_end: '2026-12-04' }),   // multi-day, ends today
  u('ongoing',    'awaiting_date', '2026-12-08', 's-amy'),
  u('coord-pic',  'scheduled', '2026-12-07', 'c-joe', { salesName: 'Joe' }),
  u('no-pic',     'scheduled', '2026-12-07', null),
], [{ id: 's-amy', name: 'Amy' }, { id: 's-ben', name: 'Ben' }], '2026-12-04')
check('every sales person has a heading, even with no jobs; other PICs after them',
  ug.map(g => g.name), ['Amy', 'Ben', 'Joe', null])
check('only scheduled jobs with no crew, from today on, soonest first', ids(ug[0].jobs), ['running', 'soon', 'late'])
check('a sales person with nothing is still listed', ug[1].jobs, [])
check('no person-in-charge gets its own group', ids(ug[3].jobs), ['no-pic'])

console.log('group by client:')
const bc = byClient([
  { id: 'a', client: 'Fossil',  client_poc_name: 'Cynthia' },
  { id: 'b', client: 'Sunglass Hut', client_poc_name: null },
  { id: 'c', client: 'fossil ', client_poc_name: 'David' },
  { id: 'd', client: 'Fossil',  client_poc_name: ' cynthia' },
])
check('company then client name, ignoring capitals and spacing, first-seen order',
  bc.map(c => [c.company, c.clients.map(p => [p.name, ids(p.jobs)])]),
  [['Fossil', [['Cynthia', ['a', 'd']], ['David', ['c']]]], ['Sunglass Hut', [['', ['b']]]]])

if (failures) { console.error(`\n${failures} failure(s)`); process.exit(1) }
console.log('\nall my-jobs checks passed')
