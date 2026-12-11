'use client'

import { useState, useMemo, useEffect, useRef, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { useLiveChannel } from '@/lib/supabase/useLiveChannel'
import { createClient } from '@/lib/supabase/client'
import { Search, List, CalendarDays, Grid3X3, Truck, ChevronLeft, ChevronRight, ChevronDown, X, Plus } from 'lucide-react'
import Link from 'next/link'
import { cn } from '@/lib/utils/cn'
import { t as tr } from '@/lib/i18n'
import { ListView  } from './ListView'
import { DriverBoard } from './DriverBoard'
import { DateStrip } from './DateStrip'
import { DayNotices } from './DayNotices'
import { ColumnToggle, type ListColumns } from './ColumnToggle'
import { JumpCalendar } from './JumpCalendar'
import { WeekView  } from './WeekView'
import { MonthView } from './MonthView'
import { CompanyBar } from '@/components/CompanyBar'
import { useToast } from '@/components/Toast'
import { useBinEmptiesOn } from '@/features/bin/useBinEmptiesOn'
import { BottomNav } from '@/components/BottomNav'
import {
  toISO, shiftDate,
  getWeekDays, getMonthCells, monthLabel,
} from './utils'
import { dayWord, stepDate } from './date-strip-nav'
import { CompletedSwitch } from '@/components/CompletedSwitch'
import { resolveScheduleDate, scheduleDateKey } from '@/lib/utils/schedule-date'
import type { ScheduleJob, CrewMember, StageJob } from '@/lib/supabase/queries/jobs'
import { MyJobsPanel } from './MyJobsPanel'
import { ScheduleSearchResults } from './ScheduleSearchResults'
import { scheduleSearchResults } from '@/lib/utils/schedule-search'
import { viewAfterPick, blinkJobCards, parseScheduleJump } from './job-jump'
import { myJobs, type MyJobsMode, type SalesPerson } from '@/lib/utils/my-jobs'
import type { Holiday, CompanyEvent } from '@/lib/supabase/queries/leave'
import type { LeaveRecord } from '@/lib/utils/leave-overlap'
import { buildAwayByDate, type AwayTrip } from '@/lib/utils/away-overlap'
import type { LangCode } from '@/lib/i18n'
import type { Role } from '@/lib/supabase/types'

/** Per-device, like the date strip's week/month choice. */
const LIST_COLUMNS_KEY = 'gq-schedule-list-columns'
/** Per-device too: the scheduler lives on the board, sales on the list. */
const VIEW_MODE_KEY = 'gq-schedule-view-mode'

type ViewMode = 'list' | 'board' | 'week' | 'month'

interface ScheduleShellProps {
  jobs:     ScheduleJob[]
  lang:     LangCode
  role?:    Role
  /** Nav-only role (getNavRole): an admin who is not previewing gets their
   *  own tabs. Defaults to `role` — unchanged for everyone else. */
  navRole?: Role
  pageMode?: 'schedule' | 'completed'
  /** Optional so the pending/completed pages compile and render unchanged —
   *  leave and holidays only belong on the live schedule. */
  /** Driver board — only the live schedule passes these. */
  drivers?:     CrewMember[]
  supportPool?: CrewMember[]
  leaves?:   Array<LeaveRecord & { user_name: string }>
  holidays?: Holiday[]
  events?:   CompanyEvent[]
  /** Courses / business trips — amber, shown to every role. */
  awayTrips?: AwayTrip[]
  /** My Jobs panel (Nic's screenshot, 2026-10-08) — only the live schedule
   *  passes these, and only for sales / coordinator / scheduler. */
  myJobsSource?: StageJob[]
  myJobsMode?:   MyJobsMode
  /** Headings of the scheduler's Unassigned tab in the panel. */
  salesPeople?:  SalesPerson[]
  userId?:       string
}

export function ScheduleShell({ jobs, lang, role, navRole, pageMode = 'schedule', drivers = [], supportPool = [], leaves = [], holidays = [], events = [], awayTrips = [], myJobsSource, myJobsMode = 'mine', salesPeople, userId }: ScheduleShellProps) {
  // On a PC the open My Jobs panel takes the right edge; the page makes room.
  const [panelOpen, setPanelOpen] = useState(false)
  const today  = toISO(new Date())
  const router = useRouter()

  // Refresh server data on job changes (realtime) + every 2 min as fallback.
  // router.refresh() re-fetches server data while preserving all React state
  // (selected date, view mode, filters) — no visible disruption to the user.
  useLiveChannel({
    name:    'schedule-jobs-live',
    tables:  [{ table: 'jobs' }, { table: 'user_leaves' }, { table: 'public_holidays' }, { table: 'company_events' },
              { table: 'away_trips' }, { table: 'away_trip_people' }],
    onEvent: () => router.refresh(),
    poll:    { ms: 2 * 60 * 1000, fn: () => router.refresh() },
  })

  const [viewMode,     setViewMode]     = useState<ViewMode>('list')
  const [query,        setQuery]        = useState('')
  const [showSearch,   setShowSearch]   = useState(false)
  const [selectedDate, setSelectedDateState] = useState(today)
  const [showJump,     setShowJump]     = useState(false)
  const [selectedIds,  setSelectedIds]  = useState<Set<string>>(new Set())
  const [bulkBusy,     setBulkBusy]     = useState(false)
  const [confirmBulk,  setConfirmBulk]  = useState<'delete' | 'revert' | 'complete' | false>(false)
  const binDate = useBinEmptiesOn(confirmBulk === 'delete')
  const { error: showError } = useToast()

  // The date the user is working on is remembered for as long as the tab is
  // open (Nic, 2026-09-18: opening a job on 2 Oct and coming back dropped him
  // on today, every time). sessionStorage, not localStorage, is the whole of
  // his decision — it survives every move inside the app and empties itself
  // when the tab or the app closes, so tomorrow still opens on today.
  //
  // Wrapping the setter rather than touching the ten call sites means every
  // path that moves the date — paging arrows, date strip, jump calendar, month
  // drill-down, the Today button — persists without having to remember to. The
  // ref mirrors the state so the updater form stays pure.
  const dateRef = useRef(today)
  const setSelectedDate = useCallback((next: string | ((d: string) => string)) => {
    const value = typeof next === 'function' ? next(dateRef.current) : next
    dateRef.current = value
    setSelectedDateState(value)
    try { sessionStorage.setItem(scheduleDateKey(pageMode), value) } catch { /* private window */ }
  }, [pageMode])

  // Sales/coordinator bulk delete lived on the old Pending list; it moved to
  // the Drafts tab with it (StageListShell, 2026-10-09).
  const canBulkDelete = role === 'scheduler'
  // Undo accidental completions straight from the Completed list, and mark
  // jobs complete in bulk from the Schedule list (Nic, 2026-08-19).
  const canBulkRevert   = role === 'scheduler' && pageMode === 'completed'
  const canBulkComplete = role === 'scheduler' && pageMode === 'schedule'

  function toggleJob(id: string) {
    setSelectedIds(prev => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })
  }

  // Every response is read (2026-09-28). This used to fire the deletes and
  // clear the selection regardless — with the bin, a failed delete means the
  // job was NOT copied and is still here, and the person has to be told.
  // Failures stay ticked so it is obvious which ones, and a retry is one tap.
  async function handleBulkDelete() {
    setBulkBusy(true)
    try {
      const results = await Promise.all(
        [...selectedIds].map(id =>
          fetch(`/api/jobs/${id}`, { method: 'DELETE' })
            .then(r => ({ id, ok: r.ok }))
            .catch(() => ({ id, ok: false })))
      )
      const failed = results.filter(r => !r.ok).map(r => r.id)
      setSelectedIds(new Set(failed))
      setConfirmBulk(false)
      if (failed.length) showError(tr(lang, 'bulkDeleteFailed').replace('{n}', String(failed.length)))
      router.refresh()
    } finally {
      setBulkBusy(false)
    }
  }

  // Scheduler-only (the bar never shows for other roles here) and RLS lets
  // scheduler/admin update any job, so this stays a plain client-side update —
  // same as the job page's Mark job complete.
  async function handleBulkComplete() {
    setBulkBusy(true)
    try {
      const supabase = createClient()
      await supabase
        .from('jobs')
        .update({ status: 'completed', completed_at: new Date().toISOString() } as never)
        .in('id', [...selectedIds])
        .throwOnError()
      setSelectedIds(new Set())
      setConfirmBulk(false)
      router.refresh()
    } finally {
      setBulkBusy(false)
    }
  }

  async function handleBulkRevert() {
    setBulkBusy(true)
    try {
      await Promise.all(
        [...selectedIds].map(id => fetch(`/api/jobs/${id}/revert-complete`, { method: 'POST' }))
      )
      setSelectedIds(new Set())
      setConfirmBulk(false)
      router.refresh()
    } finally {
      setBulkBusy(false)
    }
  }

  // ── Filtering ──
  const filtered = useMemo(() => jobs.filter(j => {
    if (pageMode === 'schedule'  && j.status !== 'scheduled') return false // raw status — see job-stage.ts
    if (pageMode === 'completed' &&  j.status !== 'completed') return false
    return true
  }), [jobs, pageMode])

  // ── Search, across ALL dates (Nic, 2026-10-26) ──
  // The box used to filter only the day on screen, so a job on another date
  // read as "nothing found". While something is typed, a results list of
  // every match replaces the views; tapping one jumps to its date.
  const searching = showSearch && query.trim() !== ''
  const searchDays = useMemo(
    () => searching ? scheduleSearchResults(filtered, query, today, pageMode === 'completed' ? 'newest' : 'upcoming') : [],
    [searching, filtered, query, today, pageMode],
  )

  // Expand multi-day jobs so they appear on every date in their range
  const jobsByDate = useMemo(() =>
    filtered.reduce<Record<string, ScheduleJob[]>>((acc, j) => {
      if (j.date_end && j.date_end > j.date) {
        let cur = j.date
        while (cur <= j.date_end) {
          ;(acc[cur] ??= []).push(j)
          cur = shiftDate(cur, 1)
        }
      } else {
        ;(acc[j.date] ??= []).push(j)
      }
      return acc
    }, {}),
    [filtered]
  )

  // Month view's "Show my jobs" tick, sales + coordinator (Nic, 2026-12-11):
  // the same "mine" as the My Jobs panel. Not remembered — a forgotten tick
  // would read as jobs missing from the calendar.
  const [mineOnly, setMineOnly] = useState(false)
  const canMineOnly = pageMode === 'schedule' && (role === 'sales' || role === 'coordinator') && !!userId && !!myJobsSource
  const monthJobsByDate = useMemo(() => {
    if (!mineOnly || !canMineOnly) return jobsByDate
    const mine = new Set(myJobs(myJobsSource!, userId!).scheduled.map(j => j.id))
    return Object.fromEntries(Object.entries(jobsByDate).map(([d, js]) => [d, js.filter(j => mine.has(j.id))]))
  }, [mineOnly, canMineOnly, jobsByDate, myJobsSource, userId])

  // A leave range expands to every date it covers, same as multi-day jobs.
  // The 62-day guard mirrors leave-overlap's, against bad data.
  const leaveNamesByDate = useMemo(() => {
    const acc: Record<string, string[]> = {}
    for (const l of leaves) {
      let cur = l.date_start
      for (let i = 0; i < 62 && cur <= l.date_end; i++) {
        ;(acc[cur] ??= []).push(l.user_name)
        cur = shiftDate(cur, 1)
      }
    }
    return acc
  }, [leaves])

  const holidayByDate = useMemo(() => {
    const acc: Record<string, string> = {}
    for (const h of holidays) acc[h.holiday_date] = h.name
    return acc
  }, [holidays])

  // An event shows on EVERY day it covers — a 5–9 Aug retreat appears on all
  // five days, not just the first.
  const eventsByDate = useMemo(() => {
    const acc: Record<string, string[]> = {}
    for (const e of events) {
      let cur = e.date_start
      for (let i = 0; i < 62 && cur <= e.date_end; i++) {
        ;(acc[cur] ??= []).push(e.name)
        cur = shiftDate(cur, 1)
      }
    }
    return acc
  }, [events])

  // A trip shows on every day it actually covers (a trip ending at 00:00 does
  // not mark its last date).
  const awayByDate = useMemo(() => buildAwayByDate(awayTrips), [awayTrips])

  const weekDays   = useMemo(() => getWeekDays(selectedDate),   [selectedDate])
  const monthCells = useMemo(() => getMonthCells(selectedDate), [selectedDate])

  // ── Navigation ──
  function goBack()    { setSelectedDate(d => stepDate(viewMode, d, -1)) }
  function goForward() { setSelectedDate(d => stepDate(viewMode, d,  1)) }
  function drillDown(date: string) {
    setSelectedDate(date)
    setViewMode('list')
  }

  // My Jobs shortcut (Nic, 2026-10-14): land on the job's date, then scroll to
  // its card only if it is off screen, and blink it twice. Month has no cards,
  // so it switches to the day's List (like drillDown — not saved as a choice).
  // The card renders after this state change, so the blink waits for it a few
  // frames. Any search is cleared first: its results list would otherwise sit
  // over the day being jumped to (2026-10-26).
  const [blinkTarget, setBlinkTarget] = useState<{ id: string; n: number } | null>(null)
  // Set when the page was opened by a jump link, so restoring the saved view
  // below cannot put Month (which has no cards to blink) back over it.
  const jumpingRef = useRef(false)
  const pickJob = useCallback((iso: string, jobId: string) => {
    setQuery('')
    setShowSearch(false)
    setSelectedDate(iso)
    setViewMode(v => viewAfterPick(v))
    setBlinkTarget(prev => ({ id: jobId, n: (prev?.n ?? 0) + 1 }))
  }, [setSelectedDate])
  useEffect(() => {
    if (!blinkTarget) return
    let tries = 0
    let raf = 0
    const attempt = () => {
      if (blinkJobCards(document, blinkTarget.id) > 0 || ++tries > 30) return
      raf = requestAnimationFrame(attempt)
    }
    raf = requestAnimationFrame(attempt)
    return () => cancelAnimationFrame(raf)
  }, [blinkTarget])

  // ── Heading label ──
  const headingLabel = useMemo(() => {
    if (viewMode !== 'month') { // list, Drivers and Week share the date heading (Nic, 2026-12-11)
      return new Date(selectedDate + 'T00:00:00')
        .toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
    }
    return monthLabel(selectedDate)
  }, [viewMode, selectedDate])

  // Put the user back on the date they were working on. Read AFTER mount for
  // the same reason as the two settings below: /schedule is hydration-sensitive
  // (#418), so the first render must match the server's — which is today.
  // Nothing stored (first visit, or the tab was closed) resolves to today, and
  // a damaged value does too: every view indexes jobsByDate[selectedDate], so a
  // nonsense key would render an empty day with no explanation on it.
  //
  // Arriving from another page's My Jobs panel (?jump=<job>&date=<day>, Nic
  // 2026-10-19) wins over the remembered date: land on the job's day and
  // blink its card, then drop the parameters so a refresh does not jump again.
  useEffect(() => {
    const jump = pageMode === 'schedule' ? parseScheduleJump(window.location.search) : null
    if (jump) {
      jumpingRef.current = true
      pickJob(jump.date, jump.jobId)
      window.history.replaceState(null, '', '/schedule')
      return
    }
    let saved: string | null = null
    try { saved = sessionStorage.getItem(scheduleDateKey(pageMode)) } catch { /* private window */ }
    const restored = resolveScheduleDate(saved, today)
    dateRef.current = restored
    setSelectedDateState(restored)
  }, [pageMode, today, pickJob])

  // How many job cards sit side by side, remembered per device. Read only
  // AFTER mount: /schedule is hydration-sensitive (#418), so the first render
  // must match the server's — same rule DateStrip follows for its own toggle.
  const [listColumns, setListColumns] = useState<ListColumns>(1)
  useEffect(() => {
    const saved = Number(localStorage.getItem(LIST_COLUMNS_KEY))
    if (saved === 2 || saved === 3) setListColumns(saved)
  }, [])
  // The scheduler and admin land on the board — it is built for them and it
  // is where the day is arranged. Everyone else keeps the list they already
  // have, and either can switch; the choice is remembered per device. Read
  // AFTER mount for the same reason as listColumns: /schedule is
  // hydration-sensitive (#418).
  useEffect(() => {
    const saved = localStorage.getItem(VIEW_MODE_KEY)
    if (saved === 'board' || saved === 'list' || saved === 'week' || saved === 'month') {
      // The board only exists on the live schedule — pending jobs have no
      // drivers and completed jobs must not be dragged.
      const v: ViewMode = saved === 'board' && pageMode !== 'schedule' ? 'list' : saved
      setViewMode(jumpingRef.current ? viewAfterPick(v) : v)
      return
    }
    if (pageMode === 'schedule' && (role === 'scheduler' || navRole === 'admin')) setViewMode('board')
  }, [pageMode, role, navRole])

  const chooseView = (v: ViewMode) => {
    setViewMode(v)
    try { localStorage.setItem(VIEW_MODE_KEY, v) } catch { /* private window */ }
  }

  const chooseColumns = (n: ListColumns) => {
    setListColumns(n)
    try { localStorage.setItem(LIST_COLUMNS_KEY, String(n)) } catch { /* private window */ }
  }

  const views: { v: ViewMode; Icon: typeof List; label: string }[] = [
    { v: 'list',  Icon: List,         label: tr(lang, 'viewList')  },
    // The board only exists on the live schedule: pending jobs have no
    // drivers, and completed jobs must not be dragged.
    ...(pageMode === 'schedule'
      ? [{ v: 'board' as const, Icon: Truck, label: tr(lang, 'viewBoard') }]
      : []),
    { v: 'week',  Icon: CalendarDays, label: tr(lang, 'viewWeek')  },
    { v: 'month', Icon: Grid3X3,      label: tr(lang, 'viewMonth') },
  ]

  const listStrings = {
    noJobs:        tr(lang, 'noJobs'),
    strictOnTime:  tr(lang, 'strictOnTime'),
    flexibleWindow: tr(lang, 'flexibleWindow'),
    onLeave:       tr(lang, 'onLeaveLabel'),
    publicHoliday: tr(lang, 'publicHolidayLabel'),
    companyEvent:  tr(lang, 'companyEventLabel'),
    away:          tr(lang, 'awayLabel'),
  }

  return (
    <div className="min-h-screen bg-bg">

      <CompanyBar lang={lang} role={role ?? 'sales'} navRole={navRole} />

      {/* Only the schedule itself makes room for an open My Jobs panel — the
          top bar and bottom menu stay full width (Nic, 2026-10-14). */}
      <div className={cn(panelOpen && 'lg:pr-80')}>

      {/* ── Schedule | Completed ── replaced the "Company schedule" caption and
          every role's Completed tab (Nic's pick A, 2026-10-27). */}
      <CompletedSwitch role={role ?? 'sales'} current={pageMode === 'completed' ? 'completed' : 'live'} lang={lang} />

      {/* ── Header ── */}
      <div className="relative px-4 pt-3 pb-2 flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1">
            {/* Bigger and heavier than the old 16px muted arrows (Nic, 2026-10-27: "its kind small"). */}
            <button onClick={goBack}    aria-label="Previous" className="p-1 text-ink2 hover:text-ink transition-colors rounded">
              <ChevronLeft  size={22} strokeWidth={2.75} />
            </button>
            {/* Fixed min-width so the ‹ › arrows never shift with the label's text width */}
            {viewMode !== 'month' ? (
              <button
                onClick={() => setShowJump(s => !s)}
                className="flex items-center justify-center gap-1 px-1 min-w-[176px] rounded-lg hover:bg-ink/5 transition-colors"
              >
                <h1 className="font-display text-[26px] font-medium text-ink tracking-tight leading-none whitespace-nowrap">
                  {headingLabel}
                </h1>
                <ChevronDown size={14} className="text-muted shrink-0" />
              </button>
            ) : (
              <h1 className="font-display text-[26px] font-medium text-ink tracking-tight leading-none px-1 min-w-[210px] text-center whitespace-nowrap">
                {headingLabel}
              </h1>
            )}
            <button onClick={goForward} aria-label="Next" className="p-1 text-ink2 hover:text-ink transition-colors rounded">
              <ChevronRight size={22} strokeWidth={2.75} />
            </button>
            {/* The board shows one day too, so it gets the way back (Nic, 2026-10-27). */}
            {viewMode !== 'month' && selectedDate !== today && (
              <button
                onClick={() => setSelectedDate(today)}
                className="ml-1 px-2.5 py-[6px] text-[10px] font-semibold rounded-full border border-brand-amber bg-brand-amber-soft text-brand-amber transition-colors shrink-0"
              >
                {tr(lang, 'filterToday')}
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            // Closing the box also clears it, so no hidden search is left
            // holding the results list over the schedule.
            onClick={() => { if (showSearch) setQuery(''); setShowSearch(!showSearch) }}
            aria-label="Toggle search"
            className={cn(
              'p-2 rounded-lg border transition-colors',
              showSearch
                ? 'bg-ink border-ink text-paper'
                : 'bg-paper border-line text-ink2 hover:border-ink2'
            )}
          >
            <Search size={15} />
          </button>
          {(role === 'sales' || role === 'scheduler' || role === 'coordinator') && (
            <Link
              href="/jobs/new"
              data-tour="new-job"
              className="inline-flex items-center gap-1 px-3 py-[11px] text-xs rounded-lg font-semibold tracking-wide bg-terracotta text-white hover:brightness-90 active:brightness-75 transition-colors shrink-0"
            >
              <Plus size={12} />
              New
            </Link>
          )}
        </div>

        {showJump && viewMode !== 'month' && (
          <JumpCalendar
            selectedDate={selectedDate}
            today={today}
            jobsByDate={jobsByDate}
            onSelectDate={setSelectedDate}
            onClose={() => setShowJump(false)}
          />
        )}
      </div>

      {/* ── Search bar ── */}
      {showSearch && (
        <div className="px-4 pb-3">
          <div className="relative">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted pointer-events-none" />
            <input
              autoFocus
              value={query}
              onChange={e => setQuery(e.target.value)}
              onKeyDown={e => { if (e.key === 'Escape') setQuery('') }}
              placeholder={tr(lang, 'scheduleSearchHint')}
              className="w-full bg-paper border border-line rounded-full py-2 pl-8 pr-8 text-sm text-ink placeholder:text-muted focus:outline-none focus:border-terracotta"
            />
            {query && (
              <button
                onClick={() => setQuery('')}
                aria-label={tr(lang, 'myJobsClearSearch')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-ink"
              >
                <X size={13} />
              </button>
            )}
          </div>
        </div>
      )}

      {/* ── View toggle + filter chips ── */}
      <div className="flex flex-wrap items-center gap-2 px-4 pb-2">
        <div data-tour="schedule-views" className="flex bg-paper border border-line rounded-lg p-0.5 shrink-0">
          {views.map(({ v, Icon, label }) => (
            <button
              key={v}
              onClick={() => chooseView(v)}
              title={label}
              className={cn(
                'flex items-center gap-1 px-2.5 py-1.5 rounded-md text-[11px] font-medium transition-colors',
                viewMode === v ? 'bg-ink text-paper' : 'text-muted hover:text-ink'
              )}
            >
              <Icon size={11} />
              {label}
            </button>
          ))}
        </div>

        {/* Cards per row — list view only, and only where there is room to
            choose (Nic, 2026-09-15). */}
        {viewMode === 'list' && (
          <ColumnToggle value={listColumns} onChange={chooseColumns} lang={lang} />
        )}
        {viewMode === 'month' && canMineOnly && (
          <label className="shrink-0 inline-flex items-center gap-1.5 rounded-lg border border-line bg-paper px-2.5 py-1.5 text-[11px] font-medium text-ink cursor-pointer">
            <input type="checkbox" checked={mineOnly} onChange={e => setMineOnly(e.target.checked)}
              className="h-3.5 w-3.5 accent-[var(--terracotta)]" />
            {tr(lang, 'showMyJobs')}
          </label>
        )}
      </div>

      {/* ── Views ── (a search shows its results list instead) */}
      {searching && (
        <ScheduleSearchResults days={searchDays} query={query} lang={lang}
          onPick={j => pickJob(j.date, j.id)} />
      )}
      {!searching && viewMode === 'list' && (
        <ListView
          jobsByDate={jobsByDate}
          selectedDate={selectedDate}
          today={today}
          lang={lang}
          strings={listStrings}
          leaveNamesByDate={leaveNamesByDate}
          holidayByDate={holidayByDate}
          eventsByDate={eventsByDate}
          awayByDate={awayByDate}
          onSelectDate={setSelectedDate}
          selectable={canBulkDelete}
          selectedIds={selectedIds}
          onToggle={toggleJob}
          columns={listColumns}
        />
      )}
      {!searching && viewMode === 'board' && (
        <>
          <DateStrip
            jobsByDate={jobsByDate}
            selectedDate={selectedDate}
            today={today}
            lang={lang}
            leaveNamesByDate={leaveNamesByDate}
            holidayByDate={holidayByDate}
            awayByDate={awayByDate}
            onSelectDate={setSelectedDate}
          />
          <div className="px-4 pb-8 lg:pb-24">
            {/* Above the board on purpose: a day with nobody scheduled can
                still be a public holiday or have people away. */}
            <DayNotices
              leaveNames={[...new Set(leaveNamesByDate[selectedDate] ?? [])]}
              holiday={holidayByDate[selectedDate]}
              events={eventsByDate[selectedDate] ?? []}
              onLeaveLabel={listStrings.onLeave}
              holidayLabel={listStrings.publicHoliday}
              eventLabel={listStrings.companyEvent}
              awayTrips={awayByDate[selectedDate] ?? []}
              awayLabel={listStrings.away}
              lang={lang}
            />
            <DriverBoard
              jobs={jobsByDate[selectedDate] ?? []}
              drivers={drivers}
              supportPool={supportPool}
              canDrag={role === 'scheduler' || navRole === 'admin'}
              currentDate={selectedDate}
              dayWord={dayWord(selectedDate, today)}
              selectable={canBulkDelete}
              selectedIds={selectedIds}
              onToggle={toggleJob}
            />
          </div>
        </>
      )}
      {!searching && viewMode === 'week' && (
        <WeekView
          weekDays={weekDays}
          jobsByDate={jobsByDate}
          today={today}
          lang={lang}
          leaveNamesByDate={leaveNamesByDate}
          holidayByDate={holidayByDate}
          eventsByDate={eventsByDate}
          onLeaveLabel={listStrings.onLeave}
          holidayLabel={listStrings.publicHoliday}
          eventLabel={listStrings.companyEvent}
          awayByDate={awayByDate}
          awayLabel={listStrings.away}
        />
      )}
      {!searching && viewMode === 'month' && (
        <MonthView
          monthCells={monthCells}
          jobsByDate={monthJobsByDate}
          selectedDate={selectedDate}
          today={today}
          lang={lang}
          leaveNamesByDate={leaveNamesByDate}
          holidayByDate={holidayByDate}
          awayByDate={awayByDate}
          onSelectDate={setSelectedDate}
          onDrillDown={drillDown}
        />
      )}

      {/* Bulk delete bar — sits above BottomNav at lg (still fixed there,
          unchanged); below lg the nav drawer replaces BottomNav (R2-T5 / F1)
          so this bar can sit flush with the viewport bottom instead. */}
      {selectedIds.size > 0 && (
        <div className={cn(
          "fixed bottom-0 lg:bottom-[57px] left-0 right-0 z-20 bg-paper border-t border-line px-4 py-3 flex items-center justify-between gap-3",
          // Its buttons sit at the right end — keep them clear of an open
          // My Jobs panel on a PC (2026-10-14).
          panelOpen && "lg:right-80",
        )}>
          {confirmBulk ? (
            <>
              <p className="text-sm font-medium text-ink">
                {confirmBulk === 'delete'
                  ? tr(lang, 'bulkDeleteConfirm').replace('{n}', String(selectedIds.size)).replace('{date}', binDate ?? '…')
                  : confirmBulk === 'revert'
                  ? <>Revert {selectedIds.size} job{selectedIds.size !== 1 ? 's' : ''} back to the schedule?</>
                  : <>Mark {selectedIds.size} job{selectedIds.size !== 1 ? 's' : ''} as complete?</>}
              </p>
              <div className="flex gap-2 shrink-0">
                <button
                  onClick={() => setConfirmBulk(false)}
                  disabled={bulkBusy}
                  className="px-3 py-1.5 text-xs font-medium text-ink2 border border-line rounded-lg hover:border-ink2 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={
                    confirmBulk === 'delete' ? handleBulkDelete
                    : confirmBulk === 'revert' ? handleBulkRevert
                    : handleBulkComplete
                  }
                  disabled={bulkBusy}
                  className="px-3 py-1.5 text-xs font-medium text-white rounded-lg transition-colors"
                  style={{ backgroundColor: 'var(--terracotta)' }}
                >
                  {bulkBusy
                    ? (confirmBulk === 'delete' ? 'Deleting…'
                       : confirmBulk === 'revert' ? 'Reverting…'
                       : 'Completing…')
                    : 'Confirm'}
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="text-sm text-ink2">
                <span className="font-semibold text-ink">{selectedIds.size}</span> selected
              </p>
              <div className="flex gap-2 shrink-0">
                <button
                  onClick={() => setSelectedIds(new Set())}
                  className="px-3 py-1.5 text-xs font-medium text-ink2 border border-line rounded-lg hover:border-ink2 transition-colors"
                >
                  Clear
                </button>
                {canBulkRevert && (
                  <button
                    onClick={() => setConfirmBulk('revert')}
                    className="px-3 py-1.5 text-xs font-medium text-amber-800 border border-amber-400 bg-amber-50 rounded-lg transition-colors"
                  >
                    Revert {selectedIds.size}
                  </button>
                )}
                {canBulkComplete && (
                  <button
                    onClick={() => setConfirmBulk('complete')}
                    className="px-3 py-1.5 text-xs font-medium text-white rounded-lg transition-colors"
                    style={{ backgroundColor: 'var(--green)' }}
                  >
                    Complete {selectedIds.size}
                  </button>
                )}
                <button
                  onClick={() => setConfirmBulk('delete')}
                  className="px-3 py-1.5 text-xs font-medium text-white rounded-lg transition-colors"
                  style={{ backgroundColor: 'var(--terracotta)' }}
                >
                  Delete {selectedIds.size}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      </div>

      {pageMode === 'schedule' && userId && myJobsSource && (
        <MyJobsPanel jobs={myJobsSource} userId={userId} lang={lang} mode={myJobsMode} salesPeople={salesPeople}
          onPickJob={pickJob} onOpenChange={setPanelOpen} />
      )}

      {/* Nav drawer (CompanyBar) replaces this below lg — R2-T5 / F1 */}
      <div className="hidden lg:block">
        <BottomNav role={navRole ?? role ?? 'sales'} />
      </div>
    </div>
  )
}
