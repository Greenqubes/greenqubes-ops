/**
 * Turns a job_history row (migration 0075) into the one grey line shown at
 * the bottom of the job page. Pure, so its test runs standalone.
 *
 * English only, like the What's new entries: the lines are a record, and
 * dates and month names are always English anyway (CLAUDE.md hard rule).
 */
import { stageOf } from './job-stage'

export type HistoryRow = {
  id: string
  at: string
  actor_name: string | null
  field: string
  old_value: string | null
  new_value: string | null
}

const LABEL: Record<string, string> = {
  status: 'Stage', project_title: 'Title', date: 'Date', date_end: 'End date',
  time_start: 'Start time', time_end: 'End time', client: 'Company',
  client_poc_name: 'Client name', client_poc_phone: 'Client contact no.',
  location: 'Location', punctuality: 'Punctuality', sales_poc_id: 'Person-in-Charge',
  production_ready: 'Production ready', do_issued: 'DO issued',
  design_due_date: 'Design due date', no_designer: 'No designer needed',
  arrange_state: 'To arrange',
}
// Long free text: old → new would bury the list, so only say it was edited.
const LONG: Record<string, string> = {
  description: 'Description', notes: 'Notes', sheet_note: 'Note for jobsheet',
  production_instructions: 'Production instructions', design_brief: 'Design brief',
}
const CREW: Record<string, string> = {
  driver: 'Driver', support: 'Support crew', designer: 'Designer',
  coordinator: 'Coordinator', contractor: 'Contractor',
  driver_suggested: 'Suggested driver', support_suggested: 'Suggested support crew',
  contractor_suggested: 'Suggested contractor',
}
const STAGE = { draft: 'Draft', ongoing: 'Ongoing', scheduled: 'Scheduled', completed: 'Completed' }
const ARRANGE: Record<string, string> = {
  needs_date: 'Waiting for a date', offered: 'Offered to client',
  no_fit: "Couldn't fit", clash: 'Crew clash',
}
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function show(field: string, v: string | null): string {
  if (v == null || v === '') return '—'
  if (field === 'status') return STAGE[stageOf(v)]
  if (field === 'arrange_state') return ARRANGE[v] ?? v
  if (field === 'punctuality') return v[0].toUpperCase() + v.slice(1)
  if (v === 'true') return 'Yes'
  if (v === 'false') return 'No'
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v)
  if (d) return `${+d[3]} ${MONTHS[+d[2] - 1]} ${d[1]}`
  const tm = /^(\d{2}):(\d{2})(:\d{2})?$/.exec(v)
  if (tm) return `${+tm[1] % 12 || 12}:${tm[2]} ${+tm[1] < 12 ? 'AM' : 'PM'}`
  return v
}

/** What changed, or null for a row with nothing to say (pending →
 *  awaiting_approval is Draft → Draft; an unknown field from a newer DB). */
export function historyText(r: HistoryRow): string | null {
  if (r.field === 'restored') return 'Restored from the Bin'
  if (r.field === 'design_completed_at') return r.new_value ? 'Design completed' : 'Design reopened'
  if (LONG[r.field]) return `${LONG[r.field]} edited`
  if (CREW[r.field]) {
    return r.new_value ? `${CREW[r.field]} added: ${r.new_value}` : `${CREW[r.field]} removed: ${r.old_value ?? '—'}`
  }
  const label = LABEL[r.field]
  if (!label) return null
  const from = show(r.field, r.old_value), to = show(r.field, r.new_value)
  return from === to ? null : `${label}: ${from} → ${to}`
}

/** "11 Dec 2026, 3:42 PM", always Singapore time whatever the device says. */
export function historyWhen(iso: string): string {
  const d = new Date(new Date(iso).getTime() + 8 * 3600_000)
  const h = d.getUTCHours()
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}, ` +
    `${h % 12 || 12}:${String(d.getUTCMinutes()).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}
