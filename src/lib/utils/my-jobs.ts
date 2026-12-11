/**
 * The My Jobs panel's list (Nic's screenshot, 2026-10-08): jobs the viewer
 * created, is the sales PIC of, or coordinates — grouped by stage, soonest
 * first, undated last. Completed jobs drop off by themselves.
 */
import { stageOf } from './job-stage'

export type MyJobInput = {
  id: string; status: string; date: string | null
  created_by: string | null; sales_poc_id: string | null; coordinatorIds: string[]
  /** Designers on the job — for a designer's panel (2026-10-19). */
  designerIds?: string[]
  /** Set while an Ongoing job is in To arrange (2026-11-04). */
  arrange_state?: string | null
}
/** Drafts · Ongoing · To arrange · Scheduled — a job's life, top to bottom.
 *  To arrange is an Ongoing job sales marked ready (Nic, 2026-11-06: "this
 *  side panel need to include a To arrange as well"); it leaves Ongoing so it
 *  never shows twice. */
export type MyJobsGroups<T> = { draft: T[]; ongoing: T[]; arrange: T[]; scheduled: T[] }

const byDate = (a: { date: string | null }, b: { date: string | null }) => {
  if (a.date && b.date) return a.date.localeCompare(b.date)
  if (a.date) return -1
  if (b.date) return 1
  return 0
}

/** 'mine': jobs the viewer created, is PIC of or coordinates (sales, coordinator,
 *  scheduler, admin). 'designer': jobs the viewer is ASSIGNED to design, until
 *  the job is completed (Nic, 2026-10-19). 'scheduler': the scheduler's "Not
 *  scheduled" list — their own drafts plus EVERY Ongoing job in the company.
 *  No scheduled jobs: the whole company's would flood the panel (Nic,
 *  2026-10-19); their own are under 'mine'. */
export type MyJobsMode = 'mine' | 'designer' | 'scheduler'

export function myJobs<T extends MyJobInput>(
  jobs: T[], userId: string, mode: MyJobsMode = 'mine',
): MyJobsGroups<T> {
  const out: MyJobsGroups<T> = { draft: [], ongoing: [], arrange: [], scheduled: [] }
  for (const job of jobs) {
    const stage = stageOf(job.status)
    if (stage === 'completed') continue
    const isMine = job.created_by === userId || job.sales_poc_id === userId || job.coordinatorIds.includes(userId)
    const listed =
      mode === 'designer'  ? (job.designerIds ?? []).includes(userId) :
      mode === 'scheduler'
        // Drafts stay their own — admin can read every draft, and a
        // colleague's notepad is not work to arrange.
        ? (stage === 'draft' ? isMine : stage === 'ongoing')
        : isMine
    if (!listed) continue
    out[stage === 'ongoing' && job.arrange_state ? 'arrange' : stage].push(job)
  }
  // Array.prototype.sort is stable: undated jobs keep their input order
  // (newest first, from getStageJobs).
  out.draft.sort(byDate); out.ongoing.sort(byDate); out.arrange.sort(byDate); out.scheduled.sort(byDate)
  return out
}

/** The panel's "Group by client" tick (Nic, 2026-12-11): a list split under
 *  company, then client name. Names match ignoring capitals and spacing; groups
 *  come in the order their first job appears, so the list's date order holds.
 *  A blank company or name is its own group ('' — the panel labels it). */
export function byClient<T extends { client: string | null; client_poc_name?: string | null }>(
  jobs: T[],
): Array<{ company: string; clients: Array<{ name: string; jobs: T[] }> }> {
  const clean = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim()
  const out: Array<{ company: string; clients: Array<{ name: string; jobs: T[] }> }> = []
  for (const job of jobs) {
    const company = clean(job.client), name = clean(job.client_poc_name)
    let c = out.find(x => x.company.toLowerCase() === company.toLowerCase())
    if (!c) out.push(c = { company, clients: [] })
    let p = c.clients.find(x => x.name.toLowerCase() === name.toLowerCase())
    if (!p) c.clients.push(p = { name, jobs: [] })
    p.jobs.push(job)
  }
  return out
}

/** The scheduler's "Unassigned" list (Nic, 2026-12-04): jobs on the schedule
 *  with nobody confirmed on them yet, driver or support (2026-12-07) — from
 *  today on, under their sales person-in-charge. Every sales person gets a
 *  heading even with nothing under it; a PIC who is not sales, or no PIC at
 *  all (name null), is added after them only when they have a job. */
export type SalesPerson = { id: string; name: string }
export type UnassignedInput = {
  status: string; date: string | null; date_end?: string | null
  sales_poc_id: string | null; salesName?: string | null; hasCrew?: boolean
}
export function unassignedBySales<T extends UnassignedInput>(
  jobs: T[], sales: SalesPerson[], todayISO: string,
): Array<{ id: string | null; name: string | null; jobs: T[] }> {
  const out: Array<{ id: string | null; name: string | null; jobs: T[] }> = sales.map(s => ({ ...s, jobs: [] }))
  for (const job of jobs) {
    const lastDay = job.date_end && job.date && job.date_end > job.date ? job.date_end : job.date
    if (stageOf(job.status) !== 'scheduled' || job.hasCrew || !lastDay || lastDay < todayISO) continue
    let group = out.find(g => g.id === job.sales_poc_id)
    if (!group) out.push(group = { id: job.sales_poc_id, name: job.sales_poc_id ? job.salesName ?? null : null, jobs: [] })
    group.jobs.push(job)
  }
  for (const g of out) g.jobs.sort(byDate)
  return out
}
