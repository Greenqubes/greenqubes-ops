import type { Crew } from './installer-crew'

/**
 * Shared pieces for the old "Greenqubes Jobs" Google Sheet, filled from the
 * app (Nic, 2026-11-11). The layout itself lives in jobsheet-layout.ts; the
 * first, plain 12-column layout that used to live here was removed
 * 2026-12-14, once the real sheet ran script v2.
 */
export type SheetJob = {
  id: string
  date: string
  date_end: string | null
  time_start: string | null
  time_end: string | null
  punctuality: 'strict' | 'flexible'
  project_title: string | null
  client: string
  description: string | null
  location: string
  client_poc_name: string | null
  client_poc_phone: string | null
  /** The job's sales person — his PIC column. */
  salesName: string | null
  crew: Crew
}

const utc = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)) }
const isoOf = (dt: Date) => dt.toISOString().slice(0, 10)

/** '16:00:00' → '4:00 PM'. */
function clock(t: string): string {
  const [h, m] = t.slice(0, 5).split(':').map(Number)
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`
}

export function sheetTime(start: string | null, end: string | null): string {
  if (!start) return ''
  return end ? `${clock(start)} - ${clock(end)}` : clock(start)
}

/** Drivers, then support crew, then outside contractors — "CK+Razu", the
 *  way the sheet's Remarks column writes a crew. */
export function crewLine(crew: Crew): string {
  return [...crew.drivers, ...crew.support, ...crew.externals].map(p => p.name).join('+')
}

/** A real YYYY-MM-DD that falls on a Monday, else null. */
export function parseWeek(raw: unknown): string | null {
  if (typeof raw !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null
  const dt = utc(raw)
  if (Number.isNaN(dt.getTime()) || isoOf(dt) !== raw) return null
  return dt.getUTCDay() === 1 ? raw : null
}

