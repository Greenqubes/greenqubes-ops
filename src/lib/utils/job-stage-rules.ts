/**
 * Job-stage rules — pure, so the forms, the routes and the tests share them
 * (spec 2026-10-09-job-stages-design.md). Stages come from job-stage.ts;
 * never compare raw statuses here except through stageOf().
 */
import { REQUIRED_JOB_FIELDS, type RequiredJobField } from './job-form-rules'
import { stageOf, type Stage } from './job-stage'

type MaybeText = string | null | undefined
type Values = Partial<Record<RequiredJobField, MaybeText>>

/** Draft = the full form with nothing required (Nic, 2026-10-09). Ongoing =
 *  everything but the date. Scheduled = all six, as since 2026-09-10. */
export const REQUIRED_FOR_STAGE: Record<Stage, RequiredJobField[]> = {
  draft:     [],
  ongoing:   REQUIRED_JOB_FIELDS.filter(f => f !== 'date'),
  scheduled: [...REQUIRED_JOB_FIELDS],
  completed: [...REQUIRED_JOB_FIELDS],
}

const filled = (v: MaybeText) => (v ?? '').trim() !== ''

export function missingForStage(stage: Stage, values: Values): RequiredJobField[] {
  return REQUIRED_FOR_STAGE[stage].filter(f => !filled(values[f]))
}

/** Required-at-this-stage fields that HAD something and are now empty. */
export function clearedForStage(stage: Stage, original: Values, current: Values): RequiredJobField[] {
  return REQUIRED_FOR_STAGE[stage].filter(f => filled(original[f]) && !filled(current[f]))
}

const MOVES: ReadonlyArray<[Stage, Stage]> = [
  ['draft', 'ongoing'], ['draft', 'scheduled'],
  ['ongoing', 'scheduled'], ['ongoing', 'draft'],
  ['scheduled', 'ongoing'],
]
export function isStageMoveValid(from: Stage, to: Stage): boolean {
  return MOVES.some(([a, b]) => a === from && b === to)
}

export type StageJob4Rules = {
  status: string; created_by: string | null; sales_poc_id: string | null; coordinatorIds: string[]
}
/** isAdmin is the REAL role: a plain admin reads as 'scheduler' through
 *  getEffectiveRole, so `role` alone cannot tell the two apart. */
export type StageViewer = { id: string; role: string; isAdmin?: boolean }

const OFFICE_ALL = ['scheduler', 'admin']
const SHARER_ROLES = ['sales', 'coordinator']

/** Creator, sales PIC or a coordinator on the job. Also the To arrange
 *  "sales side" (arrange-rules.ts). */
export function isSharer(v: StageViewer, j: StageJob4Rules): boolean {
  return v.id === j.created_by || v.id === j.sales_poc_id || j.coordinatorIds.includes(v.id)
}

/** Creator, sales PIC, coordinators on it, schedulers, admin (spec). Scheduled
 *  and Draft jobs keep their existing gates; this answers for Ongoing. */
export function canEditAtStage(v: StageViewer, j: StageJob4Rules): boolean {
  if (OFFICE_ALL.includes(v.role)) return true
  return SHARER_ROLES.includes(v.role) && isSharer(v, j)
}

export function canMoveStage(v: StageViewer, j: StageJob4Rules, to: Stage): boolean {
  if (!isStageMoveValid(stageOf(j.status), to)) return false
  // Schedulers move only their OWN jobs into Drafts (Nic, 2026-10-21): a
  // Draft is private, so moving a sales job there hides it from the office
  // and its designers — "its sabotaging to push back to draft".
  if (to === 'draft' && v.role === 'scheduler' && !v.isAdmin && v.id !== j.created_by) return false
  return canEditAtStage(v, j)
}

/** Push to Schedule on the job page's scheduler/admin bar. Only admin had
 *  one (2026-09-15), which Ongoing turned into a dead end: the scheduler's
 *  panel lists every Ongoing job and they may add its date, but could not
 *  then put it on the schedule (Nic, 2026-10-21). They see only their own
 *  Drafts (0062), so pushing a Draft is pushing their own. */
export function schedulerCanPush(role: string, isAdmin: boolean, stage: Stage): boolean {
  return (role === 'scheduler' || isAdmin) && (stage === 'draft' || stage === 'ongoing')
}

/** What Push to Schedule does with a scheduler's unsaved crew picks (Nic,
 *  2026-10-21: "his role should allow him to add installer and push to
 *  schedule straight away"). They are confirmed BY the push — written once
 *  the job is on the schedule, never while it is Ongoing (formalCrewAllowed)
 *  — after the same clash check a Scheduled job's Save & notify runs. With
 *  no picks, the push keeps its own clash step over the crew already on it. */
export function pushCrewPlan(input: {
  assignsCrew: boolean; installerDirty: boolean; subDirty: boolean; installerCount: number
}): { confirmCrew: boolean; checkPicks: boolean } {
  const confirmCrew = input.assignsCrew && (input.installerDirty || input.subDirty)
  return { confirmCrew, checkPicks: confirmCrew && input.installerCount > 0 }
}

/** Designers may be picked at every stage (Nic, 2026-11-24), but a designer
 *  cannot see a Draft (0062) — so they are told only once the job is past
 *  Draft: at assignment if it already is, else when it leaves Drafts. */
export function designersToldNow(status: string): boolean {
  return stageOf(status) !== 'draft'
}

/** Who may change a job's designers — the form's own locks, for the server
 *  (review fix, 2026-12-07): never on a Completed job, and on an Ongoing
 *  one only those who may edit it. Draft privacy is the caller's read check. */
export function designersEditable(v: StageViewer, j: StageJob4Rules): boolean {
  const stage = stageOf(j.status)
  if (stage === 'completed') return false
  return stage !== 'ongoing' || canEditAtStage(v, j)
}

/** Formal crew is confirmed once a job is on the schedule. On a Ongoing job
 *  only suggestions are allowed, so no installer (0037) can ever see one. */
export function formalCrewAllowed(status: string): boolean {
  return stageOf(status) !== 'ongoing'
}

/** What linking an outside contractor to a job writes. Managers make a real
 *  link — except on an Ongoing job, where it is a suggestion: the contractor's
 *  page shows confirmed links only, so no outsider sees an Ongoing job, and
 *  To arrange's Client OK confirms the offered ones (spec 2026-11-04). Sales
 *  always suggest. */
export function externalLinkMode(role: string, status: string): 'link' | 'suggest' | 'forbidden' {
  if (['scheduler', 'coordinator', 'admin'].includes(role)) return formalCrewAllowed(status) ? 'link' : 'suggest'
  return role === 'sales' ? 'suggest' : 'forbidden'
}

/** What tapping a SUGGESTED contractor does. On a scheduled job a manager
 *  confirms it. On an Ongoing job only the scheduler side's own picks ride in
 *  a To arrange offer (contractorsInOffer), so a manager's tap on a sales
 *  suggestion takes it into his offer ('adopt' — the server re-stamps
 *  suggested_by) and a tap on his own pick removes it. Sales retract. */
export function externalSuggestionTap(o: {
  manager: boolean; sales: boolean; ongoing: boolean; byScheduler: boolean
}): 'confirm' | 'adopt' | 'remove' | null {
  if (o.manager) return !o.ongoing ? 'confirm' : o.byScheduler ? 'remove' : 'adopt'
  return o.sales ? 'remove' : null
}

/** Whether the job page offers chat at this stage. Drafts stay closed — a
 *  Draft is a private notepad. Ongoing opens it (Nic, 2026-11-18: until then
 *  the office had to talk about a confirmed job outside the app). Nothing
 *  on the server checks the stage: RLS (0071) and /messages never did, so
 *  this is the screen's rule alone. The 7-day close after completion is
 *  separate (ChatSection + /messages). */
export function chatOpenAtStage(stage: Stage): boolean {
  return stage !== 'draft'
}

/** Scheduled → Ongoing: crew hear immediately only for a job dated today;
 *  otherwise the 6pm summary tells them (same split as a board drag). */
export function postponeNotifyNow(jobDate: string | null, todayISO: string): boolean {
  return jobDate === todayISO
}

// ── Review fixes (2026-10-09) ────────────────────────────────────────────────

/** What the "Ongoing but not yours" lock covers. Designers are not sharers,
 *  but ANY designer keeps full use of the files — add, rename, delete — the
 *  same as on a Scheduled job: starting design on Ongoing jobs is the point
 *  of the stage (Nic, 2026-10-19; was assigned designers only). Core fields
 *  stay locked for them, as everywhere. */
export function pendingLocks(input: {
  stage: Stage; canEdit: boolean; isDesigner: boolean
}): { form: boolean; files: boolean } {
  const form = input.stage === 'ongoing' && !input.canEdit
  return { form, files: form && !input.isDesigner }
}

/** The job page's Delete button. DELETE /api/jobs/[id] bins only Drafts for
 *  sales and coordinators; schedulers may delete any job. */
export function canDeleteAtStage(role: string, stage: Stage): boolean {
  if (role === 'scheduler' || role === 'admin') return true
  if (role === 'sales' || role === 'coordinator') return stage === 'draft'
  return false
}

/** Which client writes a stage move. A move INTO Draft hides the row from
 *  a non-sharer (0062), and UPDATE … RETURNING on their own session then
 *  fails — so it is written on the service key, after the session read and
 *  canMoveStage authorised it (the handover route's pattern). */
export function stageWriteVia(from: Stage, to: Stage): 'session' | 'service' {
  void from
  return to === 'draft' ? 'service' : 'session'
}

/** How the New Job form saves each button. A push inserts a Draft that
 *  /submit flips. Designers (or None) go on right after the insert in every
 *  mode: /submit refuses a Draft with no designer choice, and tells the
 *  designers itself when the job leaves Drafts (2026-12-04). */
export function newJobPlan(
  mode: 'draft' | 'ongoing' | 'push_to_schedule',
  roleSuggests: boolean,
): { status: 'pending' | 'awaiting_date'; crewAsSuggestion: boolean } {
  return {
    status:           mode === 'ongoing' ? 'awaiting_date' : 'pending',
    crewAsSuggestion: roleSuggests || mode === 'ongoing',
  }
}
