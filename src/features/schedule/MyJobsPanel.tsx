'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { AlignLeft, ChevronDown, ChevronLeft, ChevronRight, MapPin, Search, X } from 'lucide-react'
import { cn } from '@/lib/utils/cn'
import { oneLine, panelRowHead } from '@/lib/utils/panel-row'
import { t, type LangCode } from '@/lib/i18n'
import { byClient, myJobs, unassignedBySales, type MyJobsMode, type SalesPerson } from '@/lib/utils/my-jobs'
import { matchesJobSearch, parseFolded, searchMyJobs, sectionOpen, type MyJobsGroup } from '@/lib/utils/my-jobs-search'
import { scheduleJumpHref } from './job-jump'
import { toISO } from './utils'
import { desktopPanelBox, measuredEdge } from './my-jobs-panel-box'
import { jobListHref } from '@/features/stages/stage-view'
import type { StageJob } from '@/lib/supabase/queries/jobs'

/**
 * My Jobs quick links (Nic's screenshot, 2026-10-08). Tapping a row never
 * opens the job: a scheduled one moves the schedule to its date, a draft or
 * pending one opens that tab with the row highlighted.
 *
 * Open/closed is a per-device setting (localStorage), read AFTER mount —
 * /schedule is hydration-sensitive (#418), so the first render must match the
 * server's: closed on the server, then restored.
 */
const KEY = 'gq-my-jobs-open'
// Scheduler / admin: which of the two lists they last looked at, per device.
const TAB_KEY = 'gq-my-jobs-tab'
// Sections folded shut on this device (Nic's screenshot, 2026-10-26).
const FOLD_KEY = 'gq-my-jobs-folded'
const CLIENT_KEY = 'gq-my-jobs-by-client'
type SchedTab = 'mine' | 'unscheduled' | 'unassigned'
const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
const DAYS   = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat']
function label(iso: string | null, tbc: string): string {
  if (!iso) return tbc
  const d = new Date(`${iso}T00:00:00`)
  return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`
}

type Group = MyJobsGroup
// Each section wears its own soft colour so they read apart at a glance
// (Nic picked "whole section tinted", 2026-10-26). Soft tokens, not slash
// opacity — the theme colours are bare var() and `bg-x/20` never compiles.
// To arrange (2026-11-06) takes the soft green between Ongoing's grey and
// Scheduled's lime: on its way to the schedule.
const TINT: Record<Group, string> = {
  draft:     'bg-brand-amber-soft',
  ongoing:   'bg-brand-blue-soft',
  arrange:   'bg-brand-green-soft',
  scheduled: 'bg-terracotta-soft',
}

export function MyJobsPanel({ jobs, userId, lang, mode = 'mine', salesPeople, onPickJob, onOpenChange }: {
  jobs:          StageJob[]
  /** Scheduler only: the headings of the Unassigned tab (Nic, 2026-12-04). */
  salesPeople?:  SalesPerson[]
  userId:        string
  lang:          LangCode
  /** Jump the schedule to this job's date, then scroll to and blink it. */
  /** 'mine' (sales, coordinator, scheduler, admin) or 'designer' — the jobs
   *  assigned to them (Nic, 2026-10-19). */
  mode?:         MyJobsMode
  /** On the Schedule page: jump in place. Elsewhere (the Jobs tab) leave it
   *  out and a Scheduled job opens the Schedule page on its date instead. */
  onPickJob?:    (iso: string, jobId: string) => void
  /** Lets the schedule leave room for the panel on a PC. */
  onOpenChange?: (open: boolean) => void
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)          // server render: closed
  const [isDesktop, setIsDesktop] = useState(false)
  // PC only: the panel fits between the top bar and the bottom menu, both
  // measured from the page so neither is covered (Nic, 2026-10-14).
  const [box, setBox] = useState<{ top: number; bottom: number } | null>(null)

  useEffect(() => {
    if (!open || !isDesktop) return
    const measure = () => {
      // A bar that is display:none (the bottom menu below laptop width) has no
      // layout box and must not count as sitting at the top (review #2).
      const edge = (sel: string, side: 'top' | 'bottom') => {
        const el = document.querySelector(sel)
        if (!el) return null
        return measuredEdge({ hasLayoutBox: el.getClientRects().length > 0, edge: el.getBoundingClientRect()[side] })
      }
      setBox(desktopPanelBox({
        topBarBottom:   edge('[data-layout="top-bar"]', 'bottom'),
        navTop:         edge('[data-layout="bottom-nav"]', 'top'),
        viewportHeight: window.innerHeight,
      }))
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [open, isDesktop])

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 1024px)').matches
    setIsDesktop(desktop)
    let saved: string | null = null
    try { saved = localStorage.getItem(KEY) } catch { /* private window */ }
    // Phone: hidden by default (spec). PC: remembered, open the first time.
    const initial = desktop ? saved !== 'closed' : false
    setOpen(initial)
  }, [])

  // Follow the window across laptop width (snapping a PC window to half the
  // screen) instead of deciding once at load (review #2, 2026-10-19).
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)')
    const onChange = () => setIsDesktop(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  // The page makes room for the panel only while it is open on a PC.
  useEffect(() => { onOpenChange?.(open && isDesktop) }, [open, isDesktop, onOpenChange])

  const toggle = (next: boolean) => {
    setOpen(next)
    if (isDesktop) { try { localStorage.setItem(KEY, next ? 'open' : 'closed') } catch { /* ignore */ } }
  }

  // Schedulers (and admin) arrange everyone's work AND enter jobs themselves
  // (Nic, 2026-10-19): two lists — Mine (the same as sales) and Not scheduled
  // (their own drafts + every Ongoing job in the company). The company's
  // scheduled jobs are left out on purpose: they would flood the panel. The
  // last list used is remembered on this device.
  const isScheduler = mode === 'scheduler'
  const [schedTab, setSchedTab] = useState<SchedTab>('unscheduled')
  useEffect(() => {
    if (!isScheduler) return
    let saved: string | null = null
    try { saved = localStorage.getItem(TAB_KEY) } catch { /* private window */ }
    if (saved === 'mine' || saved === 'unscheduled' || saved === 'unassigned') setSchedTab(saved)
  }, [isScheduler])
  const chooseTab = (tab: SchedTab) => {
    setSchedTab(tab)
    try { localStorage.setItem(TAB_KEY, tab) } catch { /* ignore */ }
  }
  // Search: every word typed must appear in the title, company, client or
  // location (Nic, 2026-10-26). Kept while the panel is used; a reload clears it.
  const [query, setQuery] = useState('')
  const searching = query.trim() !== ''
  // Folded sections, per device — read after mount like the settings above.
  const [folded, setFolded] = useState<Group[]>([])
  useEffect(() => {
    let saved: string | null = null
    try { saved = localStorage.getItem(FOLD_KEY) } catch { /* private window */ }
    setFolded(parseFolded(saved))
  }, [])
  const toggleFold = (group: Group) => {
    const next = folded.includes(group) ? folded.filter(g => g !== group) : [...folded, group]
    setFolded(next)
    try { localStorage.setItem(FOLD_KEY, JSON.stringify(next)) } catch { /* ignore */ }
  }

  // "Group by client" tick (Nic, 2026-12-11), per device — read after mount (#418).
  const [grouped, setGrouped] = useState(false)
  useEffect(() => {
    try { setGrouped(localStorage.getItem(CLIENT_KEY) === 'on') } catch { /* private window */ }
  }, [])
  const chooseGrouped = (on: boolean) => {
    setGrouped(on)
    try { localStorage.setItem(CLIENT_KEY, on ? 'on' : 'off') } catch { /* ignore */ }
  }

  const mineGroups  = useMemo(() => searchMyJobs(myJobs(jobs, userId, isScheduler ? 'mine' : mode), query), [jobs, userId, mode, isScheduler, query])
  const officeGroups = useMemo(() => isScheduler ? searchMyJobs(myJobs(jobs, userId, 'scheduler'), query) : null, [jobs, userId, isScheduler, query])
  const groups = !isScheduler || schedTab === 'mine' || !officeGroups ? mineGroups : officeGroups
  // Unassigned (Nic, 2026-12-04): scheduled jobs with no confirmed driver,
  // under each sales person. Today's date is read here, never on the server:
  // the panel only renders once opened, after mount (#418).
  const unassigned = useMemo(
    () => isScheduler && salesPeople
      ? unassignedBySales(jobs.filter(j => matchesJobSearch(j, query)), salesPeople, toISO(new Date()))
      : null,
    [jobs, salesPeople, isScheduler, query],
  )
  const unassignedCount = unassigned?.reduce((n, g) => n + g.jobs.length, 0) ?? 0
  const showUnassigned = schedTab === 'unassigned' && !!unassigned
  // People folded shut in the Unassigned tab — this visit only.
  const [foldedPeople, setFoldedPeople] = useState<string[]>([])
  const [foldedClients, setFoldedClients] = useState<string[]>([])
  // While searching, the tab counts are the matches, so a job in the other
  // list is still findable.
  const count = (g: typeof groups) => g.draft.length + g.ongoing.length + g.arrange.length + g.scheduled.length
  const total = count(groups)

  const pick = (j: StageJob, group: Group) => {
    // On a phone the panel covers the page — get it out of the way first.
    if (!isDesktop) toggle(false)
    if (group === 'scheduled' && j.date) {
      if (onPickJob) onPickJob(j.date, j.id)
      else router.push(scheduleJumpHref(j.date, j.id))
      return
    }
    router.push(jobListHref(group === 'draft' ? 'drafts' : group === 'arrange' ? 'arrange' : 'ongoing', j.id))
  }

  const row = (j: StageJob, group: Group) => (
    <li key={`${group}-${j.id}`}>
      <button type="button" onClick={() => pick(j, group)}
        className="w-full text-left px-2 py-3 lg:py-2 hover:bg-paper rounded-lg">
        {/* Date · client on one line, so the address and description
            lines below cost only one extra line (Nic's pick A, 2026-11-10). */}
        <span className="block text-sm lg:text-[11px] text-ink2 truncate">{panelRowHead(label(j.date, t(lang, 'dateTbc')), j)}</span>
        {/* Long titles wrap to two lines, then "…" (Nic, 2026-10-26). */}
        <span className="line-clamp-2 text-lg lg:text-sm font-medium text-ink">{j.project_title || j.client || 'Untitled job'}</span>
        {oneLine(j.location) && (
          <span className="mt-0.5 flex items-center gap-1 text-sm lg:text-xs text-ink2" title={j.location}>
            <MapPin size={11} className="shrink-0" aria-hidden />
            <span className="truncate">{oneLine(j.location)}</span>
          </span>
        )}
        {oneLine(j.description) && (
          <span className="flex items-center gap-1 text-sm lg:text-xs text-muted" title={j.description ?? undefined}>
            <AlignLeft size={11} className="shrink-0" aria-hidden />
            <span className="truncate">{oneLine(j.description)}</span>
          </span>
        )}
      </button>
    </li>
  )

  // A section's rows: plain, or under company → client name when ticked.
  // Company and client headings fold too (Nic, 2026-12-11) — this visit only,
  // and never while searching, like the sections. `scope` keeps one section's
  // folds from closing the same company in another.
  const subHead = (key: string, text: string, n: number, cls: string) => {
    const isOpen = sectionOpen(foldedClients.includes(key), searching)
    return [isOpen, (
      <button type="button" disabled={searching} aria-expanded={isOpen}
        aria-label={`${text} — ${t(lang, isOpen ? 'myJobsFold' : 'myJobsUnfold')}`}
        onClick={() => setFoldedClients(prev => prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key])}
        className={cn('flex w-full items-center gap-1.5 text-left disabled:cursor-default', cls)}>
        <span className="truncate">{text}</span>
        <span className="text-ink2 font-normal">{n}</span>
        <ChevronDown size={12} className={cn('shrink-0 text-ink2 transition-transform', !isOpen && '-rotate-90')} />
      </button>
    )] as const
  }
  const rows = (list: StageJob[], group: Group, scope: string = group) => !grouped
    ? <ul className="px-1 pb-2">{list.map(j => row(j, group))}</ul>
    : (
      <div className="pb-2">
        {byClient(list).map(c => {
          const cKey = `${scope}|${c.company.toLowerCase()}`
          const [cOpen, cHead] = subHead(cKey, c.company || t(lang, 'myJobsNoCompany'),
            c.clients.reduce((n, p) => n + p.jobs.length, 0), 'px-3 pt-2 text-sm lg:text-xs font-bold text-ink')
          return (
            <div key={cKey}>
              {cHead}
              {cOpen && c.clients.map(p => {
                const pKey = `${cKey}|${p.name.toLowerCase()}`
                const [pOpen, pHead] = subHead(pKey, p.name || t(lang, 'myJobsNoClient'), p.jobs.length,
                  'px-2 pt-1 text-sm lg:text-[11px] font-semibold text-ink2')
                return (
                  <div key={pKey} className="ml-3 border-l border-line">
                    {pHead}
                    {pOpen && <ul className="px-1">{p.jobs.map(j => row(j, group))}</ul>}
                  </div>
                )
              })}
            </div>
          )
        })}
      </div>
    )

  // One fold-down heading per sales person, shown even with nothing under it.
  const person = (g: { id: string | null; name: string | null; jobs: StageJob[] }) => {
    const key = g.id ?? ''
    const isOpen = sectionOpen(foldedPeople.includes(key), searching)
    const name = g.name ?? t(lang, 'myJobsNoPic')
    return (
      <div key={key} className="border-b border-line">
        <h3>
          <button type="button" disabled={searching} aria-expanded={isOpen}
            aria-label={`${name} — ${t(lang, isOpen ? 'myJobsFold' : 'myJobsUnfold')}`}
            onClick={() => setFoldedPeople(prev => prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key])}
            className="flex w-full items-center gap-2 px-3 pt-3 pb-2 text-left text-base lg:text-[13px] font-bold text-ink disabled:cursor-default">
            <span className="truncate">{name}</span>
            <span className="rounded-full border border-line bg-bg px-2 py-[1px] text-xs lg:text-[11px] font-semibold text-ink2">{g.jobs.length}</span>
            <ChevronDown size={14} className={cn('shrink-0 text-ink2 transition-transform', !isOpen && '-rotate-90')} />
          </button>
        </h3>
        {isOpen && g.jobs.length > 0 && rows(g.jobs, 'scheduled', `person:${key}`)}
      </div>
    )
  }

  const section = (title: string, list: StageJob[], group: Group) => {
    if (list.length === 0) return null
    // A folded section opens while searching — a match must never hide inside it.
    const isOpen = sectionOpen(folded.includes(group), searching)
    return (
      <div key={group} className={cn(TINT[group], 'border-b border-line')}>
        {/* Larger, bold, with the count in its own badge (Nic, 2026-10-14);
            the whole heading folds the section (2026-10-26). */}
        <h3>
          <button type="button" onClick={() => toggleFold(group)} disabled={searching}
            aria-expanded={isOpen} aria-label={`${title} — ${t(lang, isOpen ? 'myJobsFold' : 'myJobsUnfold')}`}
            className="flex w-full items-center gap-2 px-3 pt-3 pb-2 text-left text-base lg:text-[13px] font-bold uppercase tracking-wide text-ink disabled:cursor-default">
            {title}
            <span className="rounded-full border border-line bg-paper px-2 py-[1px] text-xs lg:text-[11px] font-semibold text-ink2">{list.length}</span>
            <ChevronDown size={14} className={cn('text-ink2 transition-transform', !isOpen && '-rotate-90')} />
          </button>
        </h3>
        {isOpen && rows(list, group)}
      </div>
    )
  }

  return (
    <>
      {/* The arrow tab, on the right edge, above the bottom nav. */}
      <button type="button" onClick={() => toggle(!open)}
        aria-label={t(lang, open ? 'myJobsHide' : 'myJobsShow')}
        className={cn(
          'fixed top-1/2 -translate-y-1/2 z-[61] lg:z-[26] rounded-l-lg border border-r-0 border-line bg-paper px-1 py-3 text-ink2 shadow',
          // Open on a phone the panel covers the whole screen and has its own ✕.
          open ? 'right-80 hidden lg:block' : 'right-0',
        )}>
        {open ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
      </button>
      {/* Phone: full height over everything (overlay rule: above the bottom
          nav). PC: between the top bar and the bottom menu, measured above,
          so the bell, profile and every tab stay where they are — and on
          layer 25, UNDER the top bar (z-30), so the profile menu that drops
          out of the bar draws over the panel (Nic, 2026-10-14). Nothing on
          a PC needs it higher: it no longer overlaps the bottom menu. */}
      {open && (
        <aside
          style={isDesktop && box ? { top: box.top, bottom: box.bottom, height: 'auto' } : undefined}
          className="fixed right-0 top-0 z-[60] lg:z-[25] h-dvh w-full lg:w-80 bg-paper border-l border-line overflow-y-auto shadow-xl lg:shadow-none">
          {/* PC: the search box replaced the ✕ (Nic, 2026-10-26) — the arrow
              tab on the panel's edge opens and closes it. Phone: the panel
              covers the whole screen (Nic, 2026-12-04: a strip was "too
              crampy"), so it gets a ✕ of its own. */}
          <div className="px-3 py-3 border-b border-line">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl lg:text-sm font-semibold text-ink">{t(lang, 'myJobsTitle')}</h2>
              <label className="ml-auto mr-3 lg:mr-0 flex items-center gap-1.5 text-sm lg:text-[11px] text-ink2 cursor-pointer">
                <input type="checkbox" checked={grouped} onChange={e => chooseGrouped(e.target.checked)}
                  className="h-4 w-4 lg:h-3.5 lg:w-3.5 accent-[var(--terracotta)]" />
                {t(lang, 'myJobsByClient')}
              </label>
              <button type="button" onClick={() => toggle(false)} aria-label={t(lang, 'myJobsHide')}
                className="lg:hidden -m-2 p-2 text-ink2 hover:text-ink">
                <X size={24} />
              </button>
            </div>
            <div className="relative mt-2">
              <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" />
              <input type="search" value={query} onChange={e => setQuery(e.target.value)}
                onKeyDown={e => { if (e.key === 'Escape') setQuery('') }}
                placeholder={t(lang, 'myJobsSearch')} aria-label={t(lang, 'myJobsSearch')}
                className="w-full rounded-lg border border-line bg-bg py-2.5 lg:py-1.5 pl-8 pr-7 text-base lg:text-sm text-ink placeholder:text-muted focus:border-terracotta focus:outline-none [&::-webkit-search-cancel-button]:hidden" />
              {query && (
                <button type="button" onClick={() => setQuery('')} aria-label={t(lang, 'myJobsClearSearch')}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 text-muted hover:text-ink">
                  <X size={13} />
                </button>
              )}
            </div>
          </div>
          {isScheduler && officeGroups && (
            <div className="flex gap-1 px-3 py-3 border-b border-line">
              {([
                ['mine',        t(lang, 'myJobsTabMine'),        count(mineGroups)],
                ['unscheduled', t(lang, 'myJobsTabUnscheduled'), count(officeGroups)],
                ...(unassigned ? [['unassigned', t(lang, 'myJobsTabUnassigned'), unassignedCount] as const] : []),
              ] as const).map(([tab, label, n]) => (
                <button key={tab} type="button" onClick={() => chooseTab(tab)} aria-pressed={schedTab === tab}
                  className={cn(
                    // Three equal tabs (Nic, 2026-12-04); the PC panel is 320px so the
                    // longest label fits, and wraps rather than clips if it does not.
                    'flex-1 basis-0 min-w-0 flex items-center justify-center gap-1 rounded-lg px-1.5 py-2.5 lg:py-1.5 text-sm lg:text-[11px] leading-tight font-semibold transition-colors',
                    schedTab === tab ? 'bg-ink text-paper' : 'border border-line text-ink2 hover:bg-bg',
                  )}>
                  {label}
                  <span className={cn('rounded-full px-1.5 text-xs lg:text-[10px]', schedTab === tab ? 'bg-paper text-ink' : 'bg-bg')}>{n}</span>
                </button>
              ))}
            </div>
          )}
          {showUnassigned ? unassigned.map(person) : (
            <>
              {total === 0 && <p className="px-3 py-6 text-sm text-muted">{t(lang, searching ? 'myJobsNoMatch' : 'myJobsEmpty')}</p>}
              {section(t(lang, 'stageDrafts'), groups.draft, 'draft')}
              {section(t(lang, 'stageOngoing'), groups.ongoing, 'ongoing')}
              {section(t(lang, 'stageArrange'), groups.arrange, 'arrange')}
              {section(t(lang, 'stageScheduled'), groups.scheduled, 'scheduled')}
            </>
          )}
        </aside>
      )}
    </>
  )
}
