import { useState } from 'react'
import Link from 'next/link'
import { cn } from '@/lib/utils/cn'
import { Modal } from '@/components/Modal'
import { fmtTime } from './utils'
import { t } from '@/lib/i18n'
import type { ScheduleJob } from '@/lib/supabase/queries/jobs'
import type { LangCode } from '@/lib/i18n'
import type { AwayTrip } from '@/lib/utils/away-overlap'

const DAY_HEADERS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] // always English

interface MonthViewProps {
  monthCells:   (string | null)[]
  jobsByDate:   Record<string, ScheduleJob[]>
  selectedDate: string
  today:        string
  lang:         LangCode
  /** Optional: only the live schedule passes these; InstallerShell shares
   *  this component and renders unchanged without them. */
  leaveNamesByDate?: Record<string, string[]>
  holidayByDate?:    Record<string, string>
  awayByDate?:       Record<string, AwayTrip[]>
  /** Sales / coordinator only: the "Show my jobs" tick (Nic, 2026-12-11). */
  mineOnly?:     boolean
  onMineOnly?:   (on: boolean) => void
  /** Where a job in the day pop-up opens; installers pass their own link. */
  jobHref?:      (id: string) => string
  onSelectDate: (date: string) => void
  onDrillDown:  (date: string) => void  // select date + switch to list view
}

export function MonthView({
  monthCells, jobsByDate, selectedDate, today, lang,
  leaveNamesByDate = {}, holidayByDate = {}, awayByDate = {}, mineOnly = false, onMineOnly, jobHref = id => `/jobs/${id}`, onSelectDate, onDrillDown,
}: MonthViewProps) {
  // Tapping a day with jobs lists them in a pop-up; a job there opens its
  // page (Nic, 2026-12-11). An empty day still goes straight to the list.
  const [openDay, setOpenDay] = useState<string | null>(null)
  const dayJobs = openDay ? jobsByDate[openDay] ?? [] : []
  // pb-24 was mobile clearance for the fixed BottomNav; gone below lg now
  // (nav drawer instead — R2-T5 / F1). Shared by ScheduleShell and
  // InstallerShell, both lg-gate BottomNav the same way.
  return (
    <div className="px-4 pb-8 lg:pb-24">
      {onMineOnly && (
        <label className="mb-2 inline-flex items-center gap-2 rounded-lg border border-line bg-paper px-3 py-2 text-sm font-medium text-ink cursor-pointer">
          <input type="checkbox" checked={mineOnly} onChange={e => onMineOnly(e.target.checked)}
            className="h-4 w-4 accent-[var(--terracotta)]" />
          {t(lang, 'showMyJobs')}
        </label>
      )}
      {/* Day-of-week header */}
      <div className="grid grid-cols-7 gap-1 mb-1">
        {DAY_HEADERS.map((h, i) => (
          <div key={i} className="text-center text-[10px] text-muted uppercase tracking-wide py-1">
            {h}
          </div>
        ))}
      </div>

      {/* Calendar grid */}
      <div className="grid grid-cols-7 gap-1">
        {monthCells.map((d, i) => {
          if (!d) return <div key={i} />

          const jobs       = jobsByDate[d] ?? []
          const isToday    = d === today
          const isSelected = d === selectedDate
          const dayNum     = new Date(d + 'T00:00:00').getDate()
          const shown      = jobs.slice(0, 3)

          return (
            <button
              key={i}
              onClick={() => jobs.length > 0 ? setOpenDay(d) : onDrillDown(d)}
              className={cn(
                // Tall enough for three titles; min-w-0 so a long title
                // truncates instead of widening the column.
                'relative min-w-0 min-h-[76px] sm:min-h-[96px] overflow-hidden rounded-md border flex flex-col items-stretch justify-start pt-1 px-0.5 pb-0.5',
                'text-xs transition-colors cursor-pointer',
                isSelected
                  ? 'bg-ink border-ink text-paper'
                  : isToday
                    ? 'border-terracotta text-terracotta font-semibold bg-paper'
                    : 'border-line text-ink2 bg-paper hover:border-ink2'
              )}
            >
              <span className="leading-none">{dayNum}</span>
              {/* Corner markers: blue top-left = someone away, green
                  top-right = public holiday. Job dots stay under the number. */}
              {(leaveNamesByDate[d] ?? []).length > 0 && (
                <span className={cn(
                  'absolute top-0.5 left-0.5 w-1 h-1 rounded-full',
                  isSelected ? 'bg-white' : 'bg-brand-blue',
                )} />
              )}
              {holidayByDate[d] && (
                <span className={cn(
                  'absolute top-0.5 right-0.5 w-1 h-1 rounded-full',
                  isSelected ? 'bg-white' : 'bg-brand-green',
                )} />
              )}
              {/* Amber bottom-right = someone away on work (2026-10-09). */}
              {(awayByDate[d] ?? []).length > 0 && (
                <span className={cn(
                  'absolute bottom-0.5 right-0.5 w-1 h-1 rounded-full',
                  isSelected ? 'bg-white' : 'bg-brand-amber',
                )} />
              )}
              {/* Job titles (Nic, 2026-12-11), each with its punctuality colour
                  on the left edge; past three, a count. */}
              <span className="mt-1 flex flex-col gap-0.5 text-left">
                {shown.map(job => (
                  <span key={job.id} title={job.project_title || job.client}
                    className={cn(
                      'truncate border-l-2 pl-0.5 text-[9px] sm:text-[11px] leading-tight font-normal',
                      job.punctuality === 'strict' ? 'border-punct-strict' : 'border-punct-flex',
                      isSelected ? 'text-paper' : 'text-ink',
                    )}>
                    {job.project_title || job.client}
                  </span>
                ))}
                {jobs.length > shown.length && (
                  <span className={cn('text-[9px] sm:text-[10px] leading-tight', isSelected ? 'text-paper' : 'text-muted')}>
                    +{jobs.length - shown.length}
                  </span>
                )}
              </span>
            </button>
          )
        })}
      </div>

      <p className="text-center text-xs text-muted mt-3">{t(lang, 'monthViewHint')}</p>

      <Modal isOpen={!!openDay} onClose={() => setOpenDay(null)} scrollBody
        title={openDay ? new Date(openDay + 'T00:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) : undefined}>
        <ul className="-mx-2 flex flex-col gap-1">
          {dayJobs.map(job => (
            <li key={job.id}>
              <Link href={jobHref(job.id)}
                className={cn('block rounded-lg border-l-4 px-3 py-2 hover:bg-bg',
                  job.punctuality === 'strict' ? 'border-punct-strict' : 'border-punct-flex')}>
                <span className="block text-sm font-medium text-ink">{job.project_title || job.client}</span>
                <span className="block text-xs text-ink2">
                  {[fmtTime(job.time_start), job.project_title ? job.client : ''].filter(Boolean).join(' · ')}
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <button type="button" onClick={() => { const d = openDay!; setOpenDay(null); onDrillDown(d) }}
          className="mt-4 w-full rounded-lg border border-line py-2 text-sm font-medium text-ink2 hover:bg-bg">
          {t(lang, 'monthOpenDay')}
        </button>
      </Modal>
    </div>
  )
}
