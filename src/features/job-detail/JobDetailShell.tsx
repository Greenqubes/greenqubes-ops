'use client'

import { useState, useMemo, useRef, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useForm, Controller } from 'react-hook-form'
import { createClient } from '@/lib/supabase/client'
import { useLiveChannel, type LivePayload } from '@/lib/supabase/useLiveChannel'
import { t } from '@/lib/i18n'
import { useToast } from '@/components/Toast'
import { useBinEmptiesOn } from '@/features/bin/useBinEmptiesOn'
import { Btn } from '@/components/Btn'
import { Pill } from '@/components/Pill'
import { Field } from '@/components/Field'
import { SearchableSelect, SelectOption } from '@/components/SearchableSelect'
import { MultiUserSelect } from '@/components/MultiUserSelect'
import { SuggestField } from '@/components/SuggestField'
import { CoreSection } from './CoreSection'
import { FinancialSection } from './FinancialSection'
import { isReadOnlyOfficeRole, showsFinancialsCard } from '@/lib/auth/capabilities'
import { onLeaveIds, type LeaveRecord } from '@/lib/utils/leave-overlap'
import { awayIdsFor, type AwayTrip } from '@/lib/utils/away-overlap'
import { AttachmentBuckets } from './AttachmentBuckets'
import { DesignRatingSlider } from './DesignRatingSlider'
import { DesignBriefSection } from './DesignBriefSection'
import { useBriefNudge } from './useBriefNudge'
import { designerChoiceMade } from '@/lib/utils/design-brief-rules'
import { JobFormLayout } from './JobFormLayout'
import { JobHistory } from './JobHistory'
import { CollapseCard } from './CollapseCard'
import { useRequiredFields } from './useRequiredFields'
import { pendingPicHandover, toDbDate } from '@/lib/utils/job-form-rules'
import { rememberPreviousLocation, readPreviousLocation, forgetPreviousLocation } from './previous-location'
import { useUnsavedWork } from '@/features/app-version/unsaved-work'
import { ChatSection } from './ChatSection'
import { GallerySection } from './gallery/GallerySection'
import { ProductionReadySection } from './ProductionReadySection'
import { InstallerGrid, type InstallerCardState } from './InstallerGrid'
import { DesignerGrid } from './DesignerGrid'
import { SubInstallerBucket } from './SubInstallerBucket'
import { useTranslateText } from './useTranslateText'
import { TaskListSection } from './TaskListSection'
import { ExternalPOCBucket } from './ExternalPOCBucket'
import { ClashResolutionModal } from '@/features/approvals/ClashResolutionModal'
import { EditClashModal, type CheckClash, type LeaveCheckClash, type AwayCheckClash } from './EditClashModal'
import { Modal } from '@/components/Modal'
import { CompanyBar } from '@/components/CompanyBar'
import { installerCompleteState } from '@/lib/utils/completion-rules'
import { daysBetween, addDaysISO, todaySGT } from '@/lib/utils/design-urgency'
import { designPatchBody } from '@/lib/utils/design-date-change'
import type { ClashesResponse } from '@/app/api/jobs/[id]/clashes/route'
import type { JobDetail, InstallerUser, JobMessage, AttachmentBucket } from '@/lib/supabase/queries/jobs'
import type { Role, JobStatus, Punctuality } from '@/lib/supabase/types'
import type { LangCode } from '@/lib/i18n'
import { ArrowLeft, Bell, Trash2, CheckCircle, Copy, RotateCcw } from 'lucide-react'
import { cn } from '@/lib/utils/cn'
import { stageOf, type Stage } from '@/lib/utils/job-stage'
import { canMoveStage, canEditAtStage, pendingLocks, canDeleteAtStage, schedulerCanPush, formalCrewAllowed, pushCrewPlan, chatOpenAtStage } from '@/lib/utils/job-stage-rules'
import { StageActions } from './StageActions'
import { canAttachFiles } from '@/lib/storage/job-file-permissions'
import {
  parseArrangeState, parseArrangement, isArrangeSalesSide, isArrangeSchedulerSide,
  arrangeFieldLocks, seedCrewFromOffer, blocksPush, validateOffer, arrangeSeen,
} from '@/lib/utils/arrange-rules'
import { ArrangeCard, arrangeErrorText } from '@/features/arrange/ArrangeCard'

export type FormValues = {
  project_title:           string
  date:                    string
  date_end:                string
  time_start:              string
  time_end:                string
  client:                  string
  location:                string
  description:             string
  client_poc_name:         string
  client_poc_phone:        string
  production_ready:        boolean
  do_issued:               boolean
  punctuality:             Punctuality
  production_instructions: string
  notes:                   string
  sheet_note:              string
  sales_poc_id:            string
  quote_amount:            string
  supplier_cost:           string
  margin_notes:            string
  // Map coordinates of the picked address (migration 0061). Never typed by a
  // person — LocationInput sets them on a pick and clears them on a hand
  // edit. Nothing reads them yet; deliberate capture, see
  // src/lib/utils/location-coords.ts.
  lat:                     number | null
  lng:                     number | null
}

const TEXTAREA = 'w-full rounded-lg border border-line bg-paper px-3 py-2 text-sm text-ink placeholder:text-muted focus:outline-none focus:ring-2 focus:border-terracotta focus:ring-terracotta/20 disabled:opacity-50 disabled:cursor-not-allowed transition-colors duration-150 resize-none'

const formValuesFromJob = (job: JobDetail): FormValues => ({
  project_title:           job.project_title ?? '',
  date:                    job.date ?? '',
  date_end:                job.date_end ?? '',
  time_start:              job.time_start?.slice(0, 5) ?? '',
  time_end:                job.time_end?.slice(0, 5) ?? '',
  client:                  job.client ?? '',
  location:                job.location ?? '',
  description:             job.description ?? '',
  client_poc_name:         job.client_poc_name ?? '',
  client_poc_phone:        job.client_poc_phone ?? '',
  production_ready:        job.production_ready,
  do_issued:               job.do_issued,
  punctuality:             job.punctuality,
  production_instructions: job.production_instructions ?? '',
  notes:                   job.notes ?? '',
  sheet_note:              job.sheet_note ?? '',
  sales_poc_id:            job.sales_poc_id ?? '',
  quote_amount:            job.job_financials?.quote_amount?.toString() ?? '',
  supplier_cost:           job.job_financials?.supplier_cost?.toString() ?? '',
  margin_notes:            job.job_financials?.margin_notes ?? '',
  lat:                     job.lat ?? null,
  lng:                     job.lng ?? null,
})

// Thrown when a write is refused by RLS rather than failing outright, so
// performSave can say "you don't have permission" instead of "try again".
class SaveBlockedError extends Error {
  constructor() { super('save blocked by row-level security'); this.name = 'SaveBlockedError' }
}

interface Props {
  job:             JobDetail
  role:            Role
  /** Real role, not the preview-aware one — gates the quiet push. */
  isAdmin?:        boolean
  userId:          string
  userName:        string
  lang:            LangCode
  installers:             InstallerUser[]
  /** Non-installer users for the Support crew bucket (Nic 2026-09-04). */
  supportUsers:           InstallerUser[]
  /** Every leave row (ids + dates). Filtered client-side against the form's
   *  live date, which can change without a page load. */
  leaves?:                LeaveRecord[]
  /** Every away trip — filtered client-side against the live date, like leave. */
  awayTrips?:             AwayTrip[]
  initialMessages:        JobMessage[]
  salesPocOptions:        SelectOption[]
  initialCoordinatorIds?: string[]
  coordinatorOptions?:    Array<{ id: string; label: string }>
  initialDesignerIds?:    string[]
  designerOptions?:       Array<{ id: string; label: string }>
  // Addendum §3 — creator's display name, fetched by the page via a
  // follow-up users query. Null for every pre-existing job.
  createdByName?:         string | null
  backHref?:              string
  initialTab?:            'chat'
}

export function JobDetailShell({
  job, role, isAdmin = false, userId, userName, lang, installers, supportUsers, leaves = [], awayTrips = [], initialMessages, salesPocOptions,
  initialCoordinatorIds = [], coordinatorOptions = [],
  initialDesignerIds = [], designerOptions = [], createdByName = null,
  backHref = '/schedule', initialTab,
}: Props) {
  const { success: showSuccess, error: showError } = useToast()
  const router   = useRouter()
  const supabase = createClient()

  // Formal assignments (green) vs sales suggestions (yellow). Sub-installers
  // (Phase 4) live in their own bucket — keep them out of the main grid sets.
  const initialAssigneeIds = job.job_assignees
    .filter(a => !a.is_suggestion && !a.is_sub_installer)
    .map(a => a.user_id)
  const initialSuggestedIds = job.job_assignees
    .filter(a => a.is_suggestion && !a.is_sub_installer)
    .map(a => a.user_id)
  const initialSubAssignedIds = job.job_assignees
    .filter(a => !a.is_suggestion && a.is_sub_installer)
    .map(a => a.user_id)
  const initialSubSuggestedIds = job.job_assignees
    .filter(a => a.is_suggestion && a.is_sub_installer)
    .map(a => a.user_id)

  // Sales suggest installers; only scheduler/admin formally assign them.
  // Smoke feedback edit 8 (Nic explicit, 2026-08-27): coordinator LOSES
  // formal installer assignment — reverses part of Workflow V2 Phase 2
  // (coordinator used to sit in this set alongside scheduler). Every use of
  // `canAssign` in this file is installer/sub-installer specific (formal
  // assign write, grid state, sub bucket) — narrowing it here is enough to
  // demote coordinator to suggest-only everywhere it's read below.
  const isSales       = role === 'sales'
  const isCoordinator = role === 'coordinator'
  // canAssign is defined below `status` — it also depends on the stage.
  // Who may edit the core / team fields (title, dates, POC, coordinators, notes).
  const canEditCore = (['sales', 'scheduler', 'coordinator', 'admin'] as Role[]).includes(role)
  // The red note on the Google jobsheet is the scheduler's (Nic, 2026-12-15).
  const canEditSheetNote = isAdmin || role === 'scheduler' || role === 'admin'
  // Edit 6: assigned designers may reopen a completed design themselves —
  // membership mirrors the design-reopen route's own job_designers check.
  // initialDesignerIds (not the possibly-edited selectedDesignerIds) is the
  // source of truth here: a plain designer can't edit that list anyway.
  const isAssignedDesigner = initialDesignerIds.includes(userId)
  // Edit 9: production's attachment buckets go view-only (below).
  const isProduction = role === 'production'

  // The bottom action bar is one to four rows tall depending on role and
  // stage; pad the page by its real height so nothing is left hidden behind it.
  const pageRef      = useRef<HTMLDivElement>(null)
  const actionBarRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const bar = actionBarRef.current, page = pageRef.current
    if (!bar || !page) return
    const ro = new ResizeObserver(() => { page.style.paddingBottom = `${bar.offsetHeight + 16}px` })
    ro.observe(bar)
    return () => ro.disconnect()
  }, [])

  const [saving,               setSaving]              = useState(false)
  const [status,               setStatus]              = useState<JobStatus>(job.status)

  // Derived from the LIVE status, not job.status (Nic, 2026-09-07). It used to
  // read the server prop, which is frozen at page load, so closing a job in
  // this session left `completed` false while the pill already said Completed:
  // the form stayed editable, the sales bar kept offering "Push to Schedule"
  // on a finished job, and the Reopen button never appeared. handleStatusChange
  // does not router.refresh(), so nothing corrected it until a manual reload.
  const completed = status === 'completed'
  // Draft / Ongoing / Scheduled / Completed — the raw status words are NOT
  // what people see (raw 'pending' is a Draft); see src/lib/utils/job-stage.ts.
  const stage: Stage = stageOf(status)
  // The scheduler picks crew green at every stage — on an Ongoing job too
  // (Nic, 2026-10-21: his picks used to go in yellow, so a pushed job still
  // needed every one confirmed). What the stage decides is WHEN they are
  // written: crew is confirmed once the job is on the schedule, so an
  // installer can never see an Ongoing job (spec 2026-10-09) — there the
  // picks wait for Push to Schedule (pushCrewPlan).
  const canAssign      = role === 'scheduler'
  const crewSavesNow   = canAssign && formalCrewAllowed(status)
  const stageRulesJob = {
    status, created_by: job.created_by ?? null, sales_poc_id: job.sales_poc_id ?? null,
    coordinatorIds: initialCoordinatorIds,
  }
  const stageViewer = { id: userId, role, isAdmin }

  // To arrange (spec 2026-11-04). The slot is set through the To arrange card
  // (locks below); the scheduler's crew picks come back filled in from his
  // last offer (seed) — as picks, not as the saved baseline, so Push to
  // Schedule still writes them.
  const arrangeState         = parseArrangeState(job.arrange_state)
  const arrangement          = parseArrangement(job.arrangement)
  const arrangeSalesSide     = isArrangeSalesSide(stageViewer, stageRulesJob)
  const arrangeSchedulerSide = isArrangeSchedulerSide(stageViewer)
  const arrangeLocks         = arrangeFieldLocks(arrangeState, arrangement, { sales: arrangeSalesSide, scheduler: arrangeSchedulerSide })
  const crewSeed             = seedCrewFromOffer(arrangeState, arrangement, canAssign)

  const readOnly  = completed
  // HR / Finance (and any future read-only office role) sees the job form the
  // way everyone sees a completed job: every card locked, no action bar, no
  // chat. `readOnly` itself stays meaning "completed" — other logic below
  // reads it that way (e.g. canAssign && !readOnly) — so the lock rides on a
  // separate flag that only the display props consume.
  const isReadOnlyRole = isReadOnlyOfficeRole(role)
  // A Ongoing job is visible to the whole office but edited only by its
  // creator, PIC, coordinators on it, schedulers and admin (spec 2026-10-09).
  // ANY designer keeps the files and tasks on an Ongoing job (Nic, 2026-10-19) — the
  // Designer JO is what design-complete needs (review fix, 2026-10-09).
  const pendingLock    = pendingLocks({
    stage, canEdit: canEditAtStage(stageViewer, stageRulesJob),
    isDesigner: role === 'designer',
  })
  const formReadOnly   = readOnly || isReadOnlyRole || pendingLock.form
  const filesReadOnly  = readOnly || isReadOnlyRole || pendingLock.files
  const [clashData,            setClashData]           = useState<ClashesResponse | null>(null)
  // Clash-on-edit of a scheduled job (Workflow V2 Task 19, extended to scheduler)
  const [editClashes,          setEditClashes]         = useState<CheckClash[] | null>(null)
  // Leave rides beside the booking clashes — the modal opens when EITHER is
  // present, and editClashes stays the open/closed signal.
  const [editLeaveClashes,     setEditLeaveClashes]    = useState<LeaveCheckClash[]>([])
  const [editAwayClashes,      setEditAwayClashes]     = useState<AwayCheckClash[]>([])
  const pendingValuesRef = useRef<FormValues | null>(null)
  // Due-date-conflict decision made BEFORE the installer clash check (below)
  // ran — carried alongside pendingValuesRef so resumeSaveAfterClash can
  // still apply it once the clash is resolved (Task 14 addendum §1).
  const pendingKeepManualDueRef = useRef(false)
  // Set when the crew check opened EditClashModal for a PUSH rather than a
  // save — "Save anyway" then carries on with the push.
  const pendingPushRef = useRef<{ keepManualDue: boolean } | null>(null)
  // The same, for the scheduler's To arrange offer (spec 2026-11-04).
  const pendingOfferRef = useRef(false)
  const [offering, setOffering] = useState(false)
  const [showSuccessModal,     setShowSuccessModal]    = useState(false)
  const [showPushAnywaysModal, setShowPushAnywaysModal]= useState(false)
  const [showDeleteModal,      setShowDeleteModal]     = useState(false)
  // Deleting moves the job to the bin (2026-09-28) — the confirm names the
  // last day it can be restored, read when the confirm opens.
  const binDate = useBinEmptiesOn(showDeleteModal)
  const [deleting,             setDeleting]            = useState(false)
  const [showRevertModal,      setShowRevertModal]     = useState(false)
  const [reverting,            setReverting]           = useState(false)
  const [showInstallerCompleteModal, setShowInstallerCompleteModal] = useState(false)
  const [completing,           setCompleting]          = useState(false)
  const [duplicating,          setDuplicating]         = useState(false)
  const [selectedInstallerIds,    setSelectedInstallerIds]   = useState<string[]>(crewSeed?.driverIds ?? initialAssigneeIds)
  const [suggestedInstallerIds,   setSuggestedInstallerIds]  = useState<string[]>(initialSuggestedIds)
  const [selectedSubIds,          setSelectedSubIds]         = useState<string[]>(crewSeed?.supportIds ?? initialSubAssignedIds)
  const [showAllDrivers,          setShowAllDrivers]         = useState(false)
  const [suggestedSubIds,         setSuggestedSubIds]        = useState<string[]>(initialSubSuggestedIds)
  const [selectedCoordinatorIds, setSelectedCoordinatorIds] = useState<string[]>(initialCoordinatorIds)
  const [selectedDesignerIds,    setSelectedDesignerIds]    = useState<string[]>(initialDesignerIds)
  // "None" tile (Nic, 2026-12-04): this job needs no designer (0074).
  const [noDesigner,             setNoDesigner]             = useState(job.no_designer ?? false)
  const [staleBanner,      setStaleBanner]       = useState(false)
  const [bucketsRefreshKey, setBucketsRefreshKey] = useState(0)
  const [tasksRefreshKey,   setTasksRefreshKey]   = useState(0)
  const suppressUntilRef = useRef(0)
  const forceApplyRef    = useRef(false)
  const dirtyRef         = useRef(false)

  // Design brief card (Task 6) — parent-owned state per the brief's props
  // contract.
  const [briefText,  setBriefText]  = useState(job.design_brief ?? '')
  const [dueDate,    setDueDate]    = useState<string | null>(job.design_due_date ?? null)
  const [dueManual,  setDueManual]  = useState(job.design_due_manual ?? false)
  const [jumpToDetails, setJumpToDetails] = useState(0)
  // Required-field gate on Push to Schedule (Nic, 2026-09-10). Saving stays
  // ungated — only putting a job on the schedule demands the six fields.
  const { missingFields, checkRequired, checkForStage, checkNotClearedAtStage } = useRequiredFields(
    () => setJumpToDetails(n => n + 1),
  )
  const briefCardRef = useRef<HTMLDivElement>(null)
  // What isBriefDirty's due-date half diffs against. Normally mirrors
  // job.design_due_date, but the server-side auto-shift can compute a
  // due date different from whatever we sent — the moment the PATCH route
  // tells us the actual persisted value, both dueDate AND this baseline move
  // together, so the just-applied shift doesn't itself read as an unsaved
  // edit (which would otherwise re-arm the leave guard and re-enable Save
  // right after a successful save, and — worse — let a second save PATCH the
  // stale pre-shift date back over the server's own shift).
  const [dueDateBaseline, setDueDateBaseline] = useState<string | null>(job.design_due_date ?? null)

  // Design-completed flow (Task 8). `buckets` is AttachmentBuckets' own
  // fetched state, lifted up via onBucketsChange — the designer completion
  // button gates on the real DESIGNER JO bucket's file count this way,
  // without a second, possibly-stale buckets query living in the shell too.
  const [designCompletedAt,       setDesignCompletedAt]       = useState<string | null>(job.design_completed_at ?? null)
  const [buckets,                 setBuckets]                 = useState<AttachmentBucket[]>([])
  const [designSliderOpen,        setDesignSliderOpen]        = useState(false)
  const [designSubmitting,        setDesignSubmitting]        = useState(false)
  const [showDesignCompleteModal, setShowDesignCompleteModal] = useState(false)
  const [designCompleteSubmitting, setDesignCompleteSubmitting] = useState(false)
  const [showDesignReopenModal,   setShowDesignReopenModal]   = useState(false)
  const [designReopening,         setDesignReopening]         = useState(false)

  // Same-save due-date conflict (Task 14 addendum §1). dueEditedThisSession
  // tracks whether the user typed a due date THIS session — vs it merely
  // being loaded from the DB, which must never trigger the prompt. A ref
  // (not state) because it drives a plain condition check, not a render.
  // Reset inside saveDesignBriefFields on a successful save — the single
  // choke point both performSave and handlePushToSchedule funnel through —
  // so the decision is "consumed" for both paths without duplicating the
  // reset.
  const dueEditedThisSessionRef = useRef(false)
  const handleDueDate = (v: string | null) => { setDueDate(v); setDueManual(true); dueEditedThisSessionRef.current = true }
  // Soft brief check (Nic, 2026-11-24): adding a designer with no brief asks
  // first, on Save (the push does not write designer picks). "Write brief" brings the card into view.
  const { confirmBrief, briefNudgeModal } = useBriefNudge(lang)
  const briefConfirmed = async (): Promise<boolean> => {
    if (!canEditCore) return true
    if (await confirmBrief({ selectedDesignerIds, savedDesignerIds: initialDesignerIds, briefText })) return true
    requestAnimationFrame(() => briefCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }))
    return false
  }

  // Static-English date display for the conflict modal — never
  // toLocaleDateString (the /schedule hydration saga; CLAUDE.md hard rule
  // on date labels always being English). Mirrors DesignerBar's fmtDate /
  // NotificationDrawer's fmtOverdueDate.
  const DUE_CONFLICT_MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
  const fmtConflictDate = (iso: string): string => {
    const [y, m, d] = iso.split('-')
    return `${+d} ${DUE_CONFLICT_MONTHS[+m - 1]} ${y}`
  }

  // Resolves the keepManualDue flag a save should use. Resolves immediately
  // with false (no modal) unless the trigger condition holds: a due date
  // typed this session AND this save also changes the install date. Keep →
  // true (server skips the auto-shift and keeps the typed date); decline or
  // dismiss (backdrop/X) → false, the safe default — automatic shift wins.
  const [dueConflictPrompt, setDueConflictPrompt] = useState<{ typed: string; shifted: string } | null>(null)
  const dueConflictResolveRef = useRef<((keep: boolean) => void) | null>(null)
  const resolveDueConflict = (newDate: string | null): Promise<boolean> => {
    // No shift happens from or to a missing install date (design-date-change.ts),
    // so there is nothing to ask about (2026-10-09).
    if (!job.date || !newDate) return Promise.resolve(false)
    if (!dueEditedThisSessionRef.current || dueDate == null || newDate === job.date || dueDateBaseline == null) {
      return Promise.resolve(false)
    }
    // Base the preview on dueDateBaseline (mirrors the DB's current
    // design_due_date), NOT the just-typed `dueDate` — on decline, the
    // route's shift block (byte-identical, above) computes from its own
    // fresh `job.design_due_date` read and overwrites whatever due date the
    // body carried, so shifting from `dueDate` here would preview a number
    // the server would never actually produce. When there's no baseline
    // due date at all, the route's shift block never runs either way
    // (`if (job.design_due_date && ...)`), so keep vs. shift are the same
    // save — the guard above skips the prompt rather than show a false choice.
    const shiftedRaw = addDaysISO(dueDateBaseline, daysBetween(job.date, newDate))
    const today      = todaySGT()
    const shifted    = shiftedRaw < today ? today : shiftedRaw
    return new Promise<boolean>(resolve => {
      dueConflictResolveRef.current = resolve
      setDueConflictPrompt({ typed: dueDate, shifted })
    })
  }
  const settleDueConflict = (keep: boolean) => {
    dueConflictResolveRef.current?.(keep)
    dueConflictResolveRef.current = null
    setDueConflictPrompt(null)
  }

  // Own writes echo back as realtime events; a short window swallows them so
  // the user never sees a banner for their own save.
  const bumpSuppression = () => { suppressUntilRef.current = Date.now() + 5000 }

  const {
    register, handleSubmit, getValues, setValue, reset, control, watch,
    // defaultValues is what the job holds right now: every successful save
    // ends in reset(values), so it re-baselines with the job (see saveValues).
    formState: { isDirty, errors, defaultValues },
  } = useForm<FormValues>({
    defaultValues: formValuesFromJob(job),
  })

  const notesTranslate = useTranslateText(watch('notes') ?? '', lang)

  // Who is away for the dates currently IN THE FORM — recomputed as the user
  // edits them, so moving a job's date re-flags the crew before they save.
  const watchedDate    = watch('date')
  const watchedDateEnd = watch('date_end')
  const watchedStart   = watch('time_start')
  const watchedEnd     = watch('time_end')
  const onLeaveSet = useMemo(
    () => !watchedDate ? new Set<string>() : onLeaveIds(
      leaves.map(l => l.user_id), watchedDate, watchedDateEnd || null,
      watchedStart || null, watchedEnd || null, leaves,
    ),
    [leaves, watchedDate, watchedDateEnd, watchedStart, watchedEnd],
  )
  const isOnLeave = (id: string) => onLeaveSet.has(id)
  // Away on work — re-evaluated as the date/time fields move, like leave.
  const awaySet = useMemo(
    () => awayIdsFor(awayTrips, watchedDate, watchedDateEnd || null, watchedStart || null, watchedEnd || null),
    [awayTrips, watchedDate, watchedDateEnd, watchedStart, watchedEnd],
  )
  const isAway = (id: string) => awaySet.has(id)

  // A job arrived at by Duplicate has a blank Location on purpose, and the
  // address it came from waiting in sessionStorage (Nic, 2026-09-15). Offer it
  // under the empty box; tapping fills it, and either using or dismissing it
  // clears the stash so it never resurfaces on a later visit to this job.
  const [previousLocation, setPreviousLocation] = useState<string | null>(null)
  useEffect(() => { setPreviousLocation(readPreviousLocation(job.id)) }, [job.id])

  const usePreviousLocation = () => {
    if (!previousLocation) return
    setValue('location', previousLocation, { shouldDirty: true })
    forgetPreviousLocation(job.id)
    setPreviousLocation(null)
  }
  const dismissPreviousLocation = () => {
    forgetPreviousLocation(job.id)
    setPreviousLocation(null)
  }

  // .select('id') is load-bearing, not decoration: an UPDATE that RLS filters
  // out is NOT an error — PostgREST answers 204, no rows, no error, so a bare
  // .throwOnError() passes and the form would reset and toast "saved" having
  // written nothing (Nic's director hit exactly this on a scheduled job,
  // 2026-09-07). Asking for the row back turns a silently-refused write into a
  // real failure the catch in performSave can report.
  //
  // A DRAFT changing hands is the one exception (final review, 2026-09-28):
  // drafts are private to their sharers (0062), so a PIC-only sharer cannot
  // write a PIC that is not them — Postgres refuses the whole UPDATE. The
  // ordinary save keeps the old PIC, and handOverDraft() moves it last.
  const saveValues = async (values: FormValues) => {
    const handover = pendingPicHandover({ status, originalPic: job.sales_poc_id, newPic: values.sales_poc_id })
    const { data: saved } = await supabase.from('jobs').update({
      project_title:           values.project_title || null,
      // '' would be refused by Postgres; an empty box is NULL (review fix).
      date:                    toDbDate(values.date),
      date_end:                values.date_end || null,
      time_start:              values.time_start || null,
      time_end:                values.time_end || null,
      client:                  values.client,
      location:                values.location,
      description:             values.description || null,
      client_poc_name:         values.client_poc_name || null,
      client_poc_phone:        values.client_poc_phone || null,
      production_ready:        values.production_ready,
      do_issued:               values.do_issued,
      punctuality:             values.punctuality,
      production_instructions: values.production_instructions || null,
      notes:                   values.notes || null,
      // Sent only by those who may edit it, so anyone else's older open page can't undo it.
      ...(canEditSheetNote ? { sheet_note: values.sheet_note || null } : {}),
      sales_poc_id:            handover ? (job.sales_poc_id ?? null) : (values.sales_poc_id || null),
      lat:                     values.lat,
      lng:                     values.lng,
    } as never).eq('id', job.id).select('id').throwOnError()
    if (!saved || saved.length === 0) throw new SaveBlockedError()
    reset(values)
  }

  // Runs LAST in a save, after every other write, because handing a draft
  // away can take the caller's own access with it. Returns whether they can
  // still see the job; false sends them back to their list.
  const handOverDraft = async (values: FormValues): Promise<boolean> => {
    const handover = pendingPicHandover({ status, originalPic: job.sales_poc_id, newPic: values.sales_poc_id })
    if (!handover) return true
    const res = await fetch(`/api/jobs/${job.id}/handover`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ salesPocId: handover.to }),
    })
    if (!res.ok) throw new Error()
    const { stillVisible } = await res.json() as { stillVisible: boolean }
    return stillVisible
  }

  // Sales toggles a tentative suggestion (yellow). Persists immediately via the
  // suggest-installer route so nothing depends on the Save button. The same
  // route also handles SUB-installer suggestions (is_sub — Phase 4 bucket).
  const toggleSuggestionFor = async (
    installerId: string,
    isSub: boolean,
    ids: string[],
    setIds: React.Dispatch<React.SetStateAction<string[]>>,
  ) => {
    bumpSuppression()
    const wasSuggested = ids.includes(installerId)
    const action = wasSuggested ? 'remove' : 'add'
    setIds(prev =>
      wasSuggested ? prev.filter(id => id !== installerId) : [...prev, installerId],
    )
    try {
      const res = await fetch(`/api/jobs/${job.id}/suggest-installer`, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ user_id: installerId, action, is_sub: isSub }),
      })
      if (!res.ok) throw new Error()
    } catch {
      // revert optimistic update
      setIds(prev =>
        wasSuggested ? [...prev, installerId] : prev.filter(id => id !== installerId),
      )
      showError(t(lang, 'saveError'))
    }
  }

  const toggleSuggestion    = (id: string) => toggleSuggestionFor(id, false, suggestedInstallerIds, setSuggestedInstallerIds)
  const toggleSubSuggestion = (id: string) => toggleSuggestionFor(id, true,  suggestedSubIds,       setSuggestedSubIds)

  const saveCoordinatorDiff = async (): Promise<string[]> => {
    const added   = selectedCoordinatorIds.filter(id => !initialCoordinatorIds.includes(id))
    const removed = initialCoordinatorIds.filter(id => !selectedCoordinatorIds.includes(id))
    for (const id of removed) {
      await supabase.from('job_coordinators').delete().eq('job_id', job.id).eq('user_id', id).throwOnError()
    }
    for (const id of added) {
      await supabase.from('job_coordinators').insert({ job_id: job.id, user_id: id } as never).throwOnError()
    }
    return added
  }

  // Design brief fields + due-date auto-shift (Task 6). Shared by performSave
  // AND handlePushToSchedule — both write `date` and both must persist the
  // brief. Callers must run this BEFORE any local jobs.update() of their own
  // that also touches `date` — the route reads the job's CURRENT `date` and
  // `design_due_date` from the database to compute the shift delta, so it has
  // to see the pre-save row. Telegram needs the server-only bot token, so
  // this can't be a plain client-side jobs.update() like the rest of this
  // form's fields.
  //
  // Applies the response's design_due_date back into local state (and its
  // dirty-diff baseline) — the auto-shift can compute a due date different
  // from whatever we sent, and skipping this would (a) leave the shift
  // invisible in the UI until the next full reload and (b) let a second save
  // PATCH the stale pre-shift date straight back over the server's shift.
  const saveDesignBriefFields = async (
    newDate: string | null,
    opts: { keepManualDue?: boolean; proposedDate?: boolean } = {},
  ): Promise<void> => {
    const designRes = await fetch(`/api/jobs/${job.id}`, {
      method:  'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify(designPatchBody({
        brief: briefText, dueDate, dueManual, newDate, jobDate: job.date,
        keepManualDue: opts.keepManualDue, proposedDate: opts.proposedDate,
      })),
    })
    if (!designRes.ok) throw new Error()
    const { design_due_date } = await designRes.json() as { ok: boolean; design_due_date: string | null }
    setDueDate(design_due_date)
    setDueDateBaseline(design_due_date)
    // The due-conflict decision (if any) is consumed on a successful save —
    // a later save with no further due-date edits must not re-prompt.
    dueEditedThisSessionRef.current = false
  }

  // The scheduler's crew picks, written as confirmed crew. Shared by the save
  // and by Push to Schedule, which calls it once the job is on the schedule.
  const saveCrewPicks = async () => {
    // Formal installer assignment (scheduler / admin). The route clears sales
    // suggestions, sets the formal list, and notifies installers + sales POC
    // + coordinators.
    if (isInstallerDirty) {
      const res = await fetch(`/api/jobs/${job.id}/assign-installers`, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ installer_ids: selectedInstallerIds }),
      })
      if (!res.ok) throw new Error()
    }

    // Sub-installer bucket (Phase 4) — separate route, sub rows only.
    // Newly-confirmed subs get their job link via Telegram.
    if (isSubDirty) {
      const res = await fetch(`/api/jobs/${job.id}/sub-installers`, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ installer_ids: selectedSubIds }),
      })
      if (!res.ok) throw new Error()
    }
  }

  const performSave = async (values: FormValues, keepManualDue = false) => {
    bumpSuppression()
    setSaving(true)
    try {
      // A job in To arrange holds a proposed date — saving it never moves the
      // designers' due date or messages them (Nic 2026-11-04).
      const proposedDate = arrangeState !== null
      if (isBriefDirty || (!proposedDate && (values.date || null) !== job.date)) {
        await saveDesignBriefFields(values.date || null, { keepManualDue, proposedDate })
      }

      const [, addedCoordinatorIds] = await Promise.all([
        saveValues(values), saveCoordinatorDiff(),
      ])

      // On an Ongoing job the picks wait for Push to Schedule — the route
      // would refuse them, and the person is told so below.
      if (crewSavesNow) await saveCrewPicks()
      const crewWaitsForPush = canAssign && !crewSavesNow && crewDirty

      // Design-team assignment (sales / scheduler / coordinator / admin).
      // Unlike coordinators, this has a dedicated route — it diffs against
      // job_designers itself and notifies newly added designers (bell +
      // Telegram), so no separate notify call is needed here. Gated on
      // canEditCore too: the route 403s for roles that can't edit the list
      // (designer / production), and their selection never changes anyway.
      if (canEditCore && isDesignerDirty) {
        const res = await fetch(`/api/jobs/${job.id}/designers`, {
          method:  'POST',
          headers: { 'Content-Type': 'application/json' },
          body:    JSON.stringify({ userIds: selectedDesignerIds, none: noDesigner }),
        })
        if (!res.ok) throw new Error()
      }

      // Newly-added coordinators still get their own notification.
      if (addedCoordinatorIds.length > 0) {
        await fetch(`/api/jobs/${job.id}/notify-assigned`, {
          method:  'POST',
          headers: { 'Content-Type': 'application/json' },
          body:    JSON.stringify({ installerIds: [], coordinatorIds: addedCoordinatorIds }),
        })
      }

      const stillVisible = await handOverDraft(values)
      showSuccess(t(lang, crewWaitsForPush ? 'crewConfirmedOnPush' : 'savedSuccessfully'))
      if (!stillVisible) { router.push(backHref); return }
      router.refresh()
    } catch (err) {
      showError(t(lang, err instanceof SaveBlockedError ? 'saveBlocked' : 'saveError'))
    } finally {
      setSaving(false)
    }
  }

  // Editing an already-scheduled job used to run NO clash check — moving its
  // time or installer onto another booking saved silently (deferred from
  // Phase 1). Scheduler saves are checked for both an installer change and a
  // time change; coordinator (edit 8: suggest-only, can no longer touch the
  // formal installer list) is still checked when THEY move the job's time —
  // that can double-book the already-assigned installers regardless of who
  // assigned them. Coordinator can alert the schedulers via the modal;
  // scheduler can save anyway.
  const onSubmit = async (values: FormValues) => {
    // Details already on the job may be replaced but not deleted (Nic,
    // 2026-09-10) — an emptied field leaves the job incomplete for whoever
    // works it. A field that was already blank (a parked draft) is not the
    // rule's business, so those still save and can be finished later.
    // At the job's CURRENT stage: a Draft requires nothing, a Ongoing job may
    // clear its date, a Scheduled one may not (spec 2026-10-09).
    if (!checkNotClearedAtStage(stage, defaultValues ?? {}, values)) {
      showError(t(lang, 'requiredFieldCleared'))
      return
    }

    if (!(await briefConfirmed())) return

    // Same-save due-date conflict (Task 14 addendum §1) — detected before
    // ANY save path runs (including the installer clash check below), so
    // whichever branch eventually calls performSave already has the
    // decision. Resolves instantly with false when the trigger condition
    // isn't met — no modal, no behaviour change. A job in To arrange never
    // shifts the due date (performSave), so there is nothing to ask.
    const keepManualDue = arrangeState !== null ? false : await resolveDueConflict(values.date)

    const timeChanged =
      values.date        !== (job.date ?? '') ||
      values.time_start  !== (job.time_start?.slice(0, 5) ?? '') ||
      values.time_end    !== (job.time_end?.slice(0, 5) ?? '') ||
      values.punctuality !== job.punctuality

    // canAssign is scheduler-only since edit 8, so the installer-dirty half
    // of this check is scheduler-only too (a coordinator's save can never
    // dirty the formal installer list — their grid interactions write
    // suggestions instead). But the TIME-change half is NOT assignment-
    // gated: coordinator can still edit date/time on a scheduled job
    // (canEditCore), and moving the time can double-book installers who are
    // already formally assigned, regardless of who assigned them or who's
    // saving now. So coordinator still gets the checkOnly pre-flight (and
    // EditClashModal's "Alert Scheduler & Save" / "Re-assign" branch is
    // reachable for them again) on a time change; assign-installers' route
    // gate keeps the checkOnly branch readable for coordinator while the
    // write branch (below, in performSave) stays scheduler/admin-only —
    // see that route for the exact ordering.
    const needsCheck =
      status === 'scheduled' && selectedInstallerIds.length > 0 &&
      ((canAssign && isInstallerDirty) || ((canAssign || isCoordinator || isSales) && timeChanged))

    if (needsCheck) {
      setSaving(true)
      const shown = await showCrewClashes(values)
      setSaving(false)
      if (shown) {
        pendingValuesRef.current = values
        pendingKeepManualDueRef.current = keepManualDue
        return
      }
    }

    await performSave(values, keepManualDue)
  }

  // The read-only crew check (assign-installers?checkOnly) against the date
  // and time on screen, shared by Save & notify and Push to Schedule. Opens
  // EditClashModal and answers true when there is something to show. A
  // failed check never blocks — it answers false and the caller carries on.
  const showCrewClashes = async (values: FormValues): Promise<boolean> => {
    try {
      const res = await fetch(`/api/jobs/${job.id}/assign-installers?checkOnly=true`, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({
          installer_ids: selectedInstallerIds,
          date:          values.date,
          // Sent so the leave check spans the whole job, not just day one.
          date_end:      values.date_end,
          time_start:    values.time_start,
          time_end:      values.time_end,
          punctuality:   values.punctuality,
        }),
      })
      if (!res.ok) return false
      const data: {
        hasClash: boolean; clashes: CheckClash[]
        leaveClashes?: LeaveCheckClash[]; awayClashes?: AwayCheckClash[]
      } = await res.json()
      // Away on work is not part of hasClash (it never blocks), but it is
      // still shown before saving so nobody is surprised (Nic, 2026-10-09).
      if (!data.hasClash && (data.awayClashes ?? []).length === 0) return false
      setEditLeaveClashes(data.leaveClashes ?? [])
      setEditAwayClashes(data.awayClashes ?? [])
      // Set last: it is the modal's open/closed signal, and may be an
      // empty array when only leave or away is the issue.
      setEditClashes(data.clashes)
      return true
    } catch {
      return false
    }
  }

  const resumeSaveAfterClash = async (alertSchedulers: boolean) => {
    // A To arrange offer that stopped for the crew check carries on as an
    // offer — the server records the clashes he offered past.
    if (pendingOfferRef.current) {
      pendingOfferRef.current = false
      setEditClashes(null)
      await runOffer()
      return
    }
    // A push that stopped for the crew check carries on as a push.
    const push = pendingPushRef.current
    if (push) {
      pendingPushRef.current = null
      setEditClashes(null)
      await runPush(push.keepManualDue, true)
      return
    }
    const values         = pendingValuesRef.current
    const keepManualDue  = pendingKeepManualDueRef.current
    const names  = [...new Set((editClashes ?? []).map(c => c.installerName).filter(Boolean))]
    setEditClashes(null)
    pendingValuesRef.current = null
    pendingKeepManualDueRef.current = false
    if (!values) return
    if (alertSchedulers) {
      // Best-effort — the save must not fail because a Telegram send did.
      fetch(`/api/jobs/${job.id}/notify-clash`, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ clashNames: names }),
      }).catch(() => {})
    }
    await performSave(values, keepManualDue)
  }

  const handleStatusChange = async (newStatus: JobStatus, newDate?: string) => {
    bumpSuppression()
    try {
      const patch: Record<string, unknown> = { status: newStatus }
      if (newStatus === 'completed') patch.completed_at = new Date().toISOString()
      if (newDate) patch.date = newDate
      // .select('id') for the same reason as saveValues: an UPDATE refused by
      // RLS returns 204 with no rows and NO error, so a bare .throwOnError()
      // would toast "saved" over a status that never changed. Covers every
      // transition through here — submit for approval, push to schedule,
      // mark complete.
      const { data: updated } = await supabase.from('jobs')
        .update(patch as never).eq('id', job.id).select('id').throwOnError()
      if (!updated || updated.length === 0) throw new SaveBlockedError()
      setStatus(newStatus)
      if (newDate) setValue('date', newDate)
      showSuccess(t(lang, 'savedSuccessfully'))
    } catch (err) {
      showError(t(lang, err instanceof SaveBlockedError ? 'saveBlocked' : 'saveError'))
    }
  }

  // Undo an accidental completion: server route (RLS blocks sales/designer
  // from updating completed jobs client-side) puts the job back on the
  // schedule and keeps its original FCFS rank. router.refresh() re-renders
  // the server component so the form unlocks without a manual reload.
  const handleRevertComplete = async () => {
    setReverting(true)
    bumpSuppression()
    try {
      const res = await fetch(`/api/jobs/${job.id}/revert-complete`, { method: 'POST' })
      if (!res.ok) throw new Error()
      setStatus('scheduled')
      setShowRevertModal(false)
      showSuccess(t(lang, 'savedSuccessfully'))
      router.refresh()
    } catch {
      showError(t(lang, 'saveError'))
    } finally {
      setReverting(false)
    }
  }

  // Installer finishes their own job — server route enforces formal
  // assignment + scheduled status + ≥1 completion photo, then Telegrams
  // the sales POC. Installers cannot undo this themselves (office-only
  // Revert), hence the confirm modal.
  const handleInstallerComplete = async () => {
    setCompleting(true)
    bumpSuppression()
    try {
      const res = await fetch(`/api/jobs/${job.id}/complete`, { method: 'POST' })
      if (!res.ok) {
        const code = await errorCodeOf(res)
        showError(t(lang, code === 'no_completion_photo' ? 'installerCompleteNeedsPhoto' : 'saveError'))
        setShowInstallerCompleteModal(false)
        return
      }
      setStatus('completed')
      setShowInstallerCompleteModal(false)
      showSuccess(t(lang, 'savedSuccessfully'))
      router.refresh()
    } catch {
      showError(t(lang, 'saveError'))
    } finally {
      setCompleting(false)
    }
  }

  // Reads a JSON { error } body off a failed response, if there is one —
  // used to turn a 409 no-jo-file into the same hint text as the disabled
  // button, instead of the generic save-failed toast.
  const errorCodeOf = async (res: Response): Promise<string | null> => {
    try {
      const body = await res.json() as { error?: string }
      return body.error ?? null
    } catch {
      return null
    }
  }

  // Designer path: POSTs the confirmed rating from the inline slider panel.
  const handleDesignComplete = async (rating: number) => {
    setDesignSubmitting(true)
    bumpSuppression()
    try {
      const res = await fetch(`/api/jobs/${job.id}/design-complete`, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ rating }),
      })
      if (!res.ok) {
        if (res.status === 409 && await errorCodeOf(res) === 'no-jo-file') {
          showError(t(lang, 'designCompletedNeedsJo'))
          return
        }
        throw new Error()
      }
      setDesignCompletedAt(new Date().toISOString())
      setDesignSliderOpen(false)
      showSuccess(t(lang, 'savedSuccessfully'))
      router.refresh()
    } catch {
      showError(t(lang, 'saveError'))
    } finally {
      setDesignSubmitting(false)
    }
  }

  // Scheduler/admin override path — no rating, straight confirm.
  const handleDesignCompleteOverride = async () => {
    setDesignCompleteSubmitting(true)
    bumpSuppression()
    try {
      const res = await fetch(`/api/jobs/${job.id}/design-complete`, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({}),
      })
      if (!res.ok) {
        if (res.status === 409 && await errorCodeOf(res) === 'no-jo-file') {
          showError(t(lang, 'designCompletedNeedsJo'))
          setShowDesignCompleteModal(false)
          return
        }
        throw new Error()
      }
      setDesignCompletedAt(new Date().toISOString())
      setShowDesignCompleteModal(false)
      showSuccess(t(lang, 'savedSuccessfully'))
      router.refresh()
    } catch {
      showError(t(lang, 'saveError'))
    } finally {
      setDesignCompleteSubmitting(false)
    }
  }

  // Scheduler/admin only — clears the completion + rating, job reappears on
  // the Design Load board (design_completed_at is null there).
  const handleDesignReopen = async () => {
    setDesignReopening(true)
    bumpSuppression()
    try {
      const res = await fetch(`/api/jobs/${job.id}/design-reopen`, { method: 'POST' })
      if (!res.ok) throw new Error()
      setDesignCompletedAt(null)
      setShowDesignReopenModal(false)
      showSuccess(t(lang, 'savedSuccessfully'))
      router.refresh()
    } catch {
      showError(t(lang, 'saveError'))
    } finally {
      setDesignReopening(false)
    }
  }

  const handleDuplicate = async () => {
    setDuplicating(true)
    try {
      const res = await fetch(`/api/jobs/${job.id}/duplicate`, { method: 'POST' })
      if (!res.ok) throw new Error()
      const data = await res.json() as { id: string; skippedFiles: number; previousLocation?: string }
      // The copy's Location is blank on purpose; keep the source address for
      // the new form to offer as a one-tap fill (Nic, 2026-09-15).
      if (data.previousLocation) rememberPreviousLocation(data.id, data.previousLocation)
      showSuccess(data.skippedFiles > 0
        ? `${t(lang, 'duplicateSuccess')} (${data.skippedFiles} file(s) skipped)`
        : t(lang, 'duplicateSuccess'))
      router.push(`/jobs/${data.id}`)
    } catch {
      showError(t(lang, 'saveError'))
      setDuplicating(false)
    }
  }

  const handleDelete = async () => {
    setDeleting(true)
    try {
      const res = await fetch(`/api/jobs/${job.id}`, { method: 'DELETE' })
      if (!res.ok) throw new Error()
      router.push(backHref)
    } catch {
      showError(t(lang, 'saveError'))
      setDeleting(false)
      setShowDeleteModal(false)
    }
  }

  // Quiet push — admin only, no Telegram to the schedulers (Nic, 2026-09-15).
  // Kept in a ref as well as passed, so a clash that routes the user through
  // the resolution modal does not turn a silent push into a noisy one on the
  // way out. The server re-checks the real role; this is a request, not
  // permission.
  const pushSilentRef = useRef(false)

  const handlePushToSchedule = async (silent = false) => {
    pushSilentRef.current = silent
    // Required fields first — before any write, so a refused push leaves the
    // job exactly as it was.
    if (!checkRequired(getValues())) {
      showError(t(lang, 'requiredFieldsMissing'))
      return
    }
    if (!designerChoiceOk()) return
    // Same due-date-conflict detection as onSubmit, before touching saving
    // state — this path shares saveDesignBriefFields (Task 14 addendum §1).
    const keepManualDue  = await resolveDueConflict(getValues().date)

    // A scheduler's crew picks are confirmed BY the push (pushCrewPlan) —
    // checked first, exactly as a Scheduled job's Save & notify checks them.
    const plan = pushCrewPlan({
      assignsCrew: canAssign, installerDirty: isInstallerDirty, subDirty: isSubDirty,
      installerCount: selectedInstallerIds.length,
    })
    if (plan.checkPicks) {
      setSaving(true)
      const shown = await showCrewClashes(getValues())
      setSaving(false)
      if (shown) { pendingPushRef.current = { keepManualDue }; return }
    }
    await runPush(keepManualDue, plan.confirmCrew)
  }

  const submitPush = async () => {
    const res = await fetch(`/api/jobs/${job.id}/submit`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(pushSilentRef.current ? { silent: true } : {}),
    })
    if (!res.ok) throw new Error()
  }

  const runPush = async (keepManualDue: boolean, confirmCrew: boolean) => {
    const pushDate = getValues().date
    bumpSuppression()
    setSaving(true)
    let pushed = false
    try {
      // Same design-brief persistence + auto-shift performSave gets — this
      // path also writes `date` (below, via saveValues) and previously
      // skipped both entirely (react-hook-form's isDirty knows nothing about
      // briefText/dueDate/dueManual, which live outside the form).
      if (isBriefDirty || (pushDate || null) !== job.date) await saveDesignBriefFields(pushDate || null, { keepManualDue })
      if (isDirty) await saveValues(getValues())
      // Still a draft here, so a PIC change goes through the handover route
      // before the push (after it, the job is scheduled and the route refuses).
      await handOverDraft(getValues())
      if (confirmCrew) {
        // The picks were checked above. The push's own clash step is skipped:
        // it reads the crew already on the job, not these picks, and the
        // write below replaces that crew. Crew is written only once the job
        // is on the schedule — never while an installer could see it Ongoing.
        await submitPush()
        pushed = true
        setStatus('scheduled')
        await saveCrewPicks()
        setShowSuccessModal(true)
        return
      }
      const res = await fetch(`/api/jobs/${job.id}/clashes`)
      if (!res.ok) throw new Error()
      const data: ClashesResponse = await res.json()
      if (data.clashes.length === 0 && data.softClashes.length === 0 && data.travelWarnings.length === 0 && data.leaveClashes.length === 0 && (data.awayClashes ?? []).length === 0) {
        await submitPush()
        setStatus('scheduled')
        setShowSuccessModal(true)
      } else {
        setClashData(data)
      }
    } catch {
      // On the schedule but the crew did not save: the picks are still on
      // screen, and Save & notify now writes them.
      showError(t(lang, pushed ? 'pushedCrewNotSaved' : 'saveError'))
    } finally {
      setSaving(false)
    }
  }

  // ── To arrange: the scheduler's offer (spec 2026-11-04) ────────────────────
  // Composed on this page — the date/time fields and his green crew picks —
  // so it gets the same crew check as Push to Schedule. The server checks the
  // slot again against sales' guide and records the clashes he offered past.
  const handleOffer = async () => {
    const v = getValues()
    if (!checkForStage('scheduled', v)) { showError(t(lang, 'requiredFieldsMissing')); return }
    const todaySG = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Singapore' })
    const bad = arrangement && validateOffer(arrangement,
      { date: v.date || null, dateEnd: v.date_end || null, timeStart: v.time_start || null, timeEnd: v.time_end || null }, todaySG)
    if (bad) { showError(t(lang, `arrangeOfferErr_${bad}` as 'arrangeOfferErr_in_past')); return }
    if (selectedInstallerIds.length > 0) {
      setOffering(true)
      const shown = await showCrewClashes(v)
      setOffering(false)
      if (shown) { pendingOfferRef.current = true; return }
    }
    await runOffer()
  }

  const runOffer = async () => {
    bumpSuppression()
    setOffering(true)
    try {
      // The offer is what is SAVED — save the slot (and anything else typed)
      // first. The offered date is only a proposal, so it never moves the
      // designers' due date or messages them (Nic 2026-11-04): it is saved
      // with the form, and the design route only gets a typed brief/due date.
      const v = getValues()
      if (isBriefDirty) await saveDesignBriefFields(v.date || null, { proposedDate: true })
      if (isDirty) await saveValues(v)
      const res = await fetch(`/api/jobs/${job.id}/arrange`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'offer', driverIds: selectedInstallerIds, supportIds: selectedSubIds,
          seen: arrangeSeen(arrangeState, arrangement),
        }),
      })
      const data = await res.json().catch(() => ({})) as { error?: string }
      if (!res.ok) { showError(arrangeErrorText(lang, data.error, 'offer')); return }
      showSuccess(t(lang, 'arrangeOfferSent'))
      router.refresh()
    } catch {
      showError(t(lang, 'saveError'))
    } finally {
      setOffering(false)
    }
  }

  const handleSendToScheduler = async (
    replacements: Record<string, string | 'keep'>,
    timeStart: string,
    timeEnd: string,
  ) => {
    bumpSuppression()
    try {
      for (const [oldId, newId] of Object.entries(replacements)) {
        if (newId === 'keep') continue
        await supabase.from('job_assignees').delete().eq('job_id', job.id).eq('user_id', oldId)
        // Edit 8: coordinator substitutes as a suggestion too, same as sales
        // — /api/jobs/[id]/clashes (above) doesn't filter is_suggestion, so
        // this same substitute flow already ran for sales' suggested picks
        // pre-edit-8; coordinator now gets the identical suggest-only write.
        await supabase.from('job_assignees').insert({
          job_id: job.id, user_id: newId,
          is_suggestion: isSales || isCoordinator, suggested_by: (isSales || isCoordinator) ? userId : null,
        } as never)
      }
      if (timeStart !== (job.time_start ?? '').slice(0, 5) || timeEnd !== (job.time_end ?? '').slice(0, 5)) {
        await supabase.from('jobs').update({ time_start: timeStart || null, time_end: timeEnd || null } as never).eq('id', job.id)
        if (timeStart) setValue('time_start', timeStart)
        if (timeEnd)   setValue('time_end', timeEnd)
      }
      const res = await fetch(`/api/jobs/${job.id}/submit`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(pushSilentRef.current ? { silent: true } : {}),
      })
      if (!res.ok) throw new Error()
      setStatus('scheduled')
      setClashData(null)
      setShowSuccessModal(true)
    } catch {
      showError(t(lang, 'saveError'))
    }
  }

  // Clash modal "Notify Scheduler" — leaves the job pending and flags schedulers.
  const handleNotifyClash = async (clashNames: string[]) => {
    try {
      const res = await fetch(`/api/jobs/${job.id}/notify-clash`, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ clashNames }),
      })
      if (!res.ok) throw new Error()
      setClashData(null)
      showSuccess('Scheduler notified — job kept pending')
    } catch {
      showError(t(lang, 'saveError'))
    }
  }

  const handlePushAnyways = async () => {
    bumpSuppression()
    try {
      const res = await fetch(`/api/jobs/${job.id}/submit`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(pushSilentRef.current ? { silent: true } : {}),
      })
      if (!res.ok) throw new Error()
      setStatus('scheduled')
      setClashData(null)
      setShowPushAnywaysModal(true)
    } catch {
      showError(t(lang, 'saveError'))
    }
  }

  const isInstaller        = role === 'installer'
  // Installer Completed button (Nic, 2026-09-04): grey until a completion
  // photo exists, green after. job.files refreshes via router.refresh() on
  // every upload, so the colour flips live. Server route re-checks it all.
  const installerCompleteBtn = installerCompleteState({
    role,
    status,
    completionPhotoCount: job.files.filter(f => f.kind === 'completion').length,
  })
  // Coordinator gains sales-level delete on pending jobs only (Addendum §2) —
  // scheduled-job behaviour for coordinator is unchanged (still no delete;
  // that's scheduler-only). NOTE: sales' delete likely silently no-ops today
  // (no jobs DELETE RLS policy for sales — the DELETE call returns ok with
  // zero rows affected rather than an error). Coordinator inherits that same
  // pre-existing gap by parity; not fixed here (out of scope, RLS-level).
  // The delete route bins only Drafts for sales/coordinators (review fix).
  const showDelete         = canDeleteAtStage(role, stage)
  // Sales close their OWN job (Nic, 2026-09-07). The overdue alert is sent to
  // the sales POC (api/notifications/overdue), so sales were being nagged about
  // jobs only the scheduler could close. Scheduler still closes anything,
  // anywhere. `role` is the EFFECTIVE role, so admin is already covered by the
  // scheduler arm. Installers are deliberately absent: they complete through the
  // photo-gated /api/jobs/[id]/complete route (installerCompleteBtn above),
  // which runs on the service client and shares nothing with this path.
  const isSalesPocOfJob    = isSales && (job.sales_poc_id ?? '') === userId
  // Coordinators assigned to THIS job close it too (Nic, 2026-09-07): the
  // notification drawer shows them overdue jobs they coordinate
  // (NotificationDrawer's job_coordinators arm), so they were being nagged with
  // no way to act. Unlike the sales rule this is a UI-level scope, not an RLS
  // one — 0037 grants coordinator (and production) blanket jobs UPDATE with no
  // job or status limit, and narrowing it would cut off the 15 production staff
  // who share that same policy. Consistent with every other coordinator limit,
  // which 0037's own comment says is enforced in the form.
  const isCoordinatorOfJob = isCoordinator && initialCoordinatorIds.includes(userId)
  const showMarkComplete   = status === 'scheduled'
    && (role === 'scheduler' || isSalesPocOfJob || isCoordinatorOfJob)
  const originalSalesPocId = job.sales_poc_id ?? ''

  // Lives on the SAVE row, not the row above (Nic, 2026-09-07): that top row is
  // a single non-wrapping flex and had grown to six buttons, pushing Cancel off
  // the right edge of a phone screen. Moving the completion action down also
  // reads better — it sits beside Save as the other "finish this" action.
  // Rendered by both save branches below (sales' "Save Changes" and
  // scheduler's "Save & notify"), which is why it is a variable, not inline.
  const markCompleteBtn = showMarkComplete ? (
    <button
      type="button"
      onClick={() => handleStatusChange('completed')}
      className="shrink-0 flex items-center justify-center gap-1.5 px-4 py-3 rounded-[10px] border border-line bg-paper text-sm font-medium text-ink2 hover:bg-bg transition-colors"
    >
      <CheckCircle size={14} />
      Mark job complete
    </button>
  ) : null

  // Design-completed flow (Task 8). hasJoFile mirrors the route's own
  // `ilike '%designer jo%'` + files-count check, so the button's disabled
  // state and the server's 409 always agree.
  const joBucket = buckets.find(b => /designer\s*jo/i.test(b.name))
  const hasJoFile = !!joBucket && joBucket.files.length > 0
  // Smoke feedback edit 13 (Nic, 2026-08-28): sales/coordinator join the
  // override allow-list — they complete on the designer's behalf after
  // client confirmation (e.g. sales uploads the confirmed JO). No rating is
  // ever written on this path (route-enforced); buttons below sit in the
  // shared top action row, rendered for every non-installer role, so no
  // extra placement wiring is needed beyond this flag.
  const canOverrideDesign = (['scheduler', 'sales', 'coordinator'] as Role[]).includes(role)   // effective role — covers admin (getEffectiveRole never returns 'admin' itself)

  const isInstallerDirty = useMemo(() => {
    const a = new Set(selectedInstallerIds)
    const b = new Set(initialAssigneeIds)
    if (a.size !== b.size) return true
    for (const id of a) if (!b.has(id)) return true
    return false
  }, [selectedInstallerIds, initialAssigneeIds])

  const isSubDirty = useMemo(() => {
    const a = new Set(selectedSubIds)
    const b = new Set(initialSubAssignedIds)
    if (a.size !== b.size) return true
    for (const id of a) if (!b.has(id)) return true
    return false
  }, [selectedSubIds, initialSubAssignedIds])

  const isCoordDirty = useMemo(() => {
    const a = new Set(selectedCoordinatorIds)
    const b = new Set(initialCoordinatorIds)
    if (a.size !== b.size) return true
    for (const id of a) if (!b.has(id)) return true
    return false
  }, [selectedCoordinatorIds, initialCoordinatorIds])

  const isDesignerDirty = useMemo(() => {
    if (noDesigner !== (job.no_designer ?? false)) return true
    const a = new Set(selectedDesignerIds)
    const b = new Set(initialDesignerIds)
    if (a.size !== b.size) return true
    for (const id of a) if (!b.has(id)) return true
    return false
  }, [selectedDesignerIds, initialDesignerIds, noDesigner, job.no_designer])

  // Leaving Drafts, and every Push to Schedule, needs a designer or None
  // (Nic, 2026-12-04). The server reads what is SAVED, so unsaved picks are
  // sent to Save first.
  const designerChoiceOk = (): boolean => {
    if (isDesignerDirty) { showError(t(lang, 'saveChangesFirst')); return false }
    if (designerChoiceMade(selectedDesignerIds.length, noDesigner)) return true
    showError(t(lang, 'designerChoiceNeeded'))
    requestAnimationFrame(() => briefCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }))
    return false
  }

  const isBriefDirty =
    briefText  !== (job.design_brief ?? '') ||
    dueDate    !== dueDateBaseline ||
    dueManual  !== (job.design_due_manual ?? false)

  // Crew picks still exactly as refilled from the last To arrange offer are
  // not unsaved work — nothing on an Ongoing job saves crew, and counting them
  // would block every To arrange button with "save your changes first".
  const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every(id => b.includes(id))
  const crewSeedPristine = !!crewSeed
    && sameSet(selectedInstallerIds, crewSeed.driverIds) && sameSet(selectedSubIds, crewSeed.supportIds)
  const crewDirty  = (isInstallerDirty || isSubDirty) && !crewSeedPristine
  const isAnyDirty = isDirty || crewDirty || isCoordDirty || isDesignerDirty || isBriefDirty
  dirtyRef.current = isAnyDirty

  // Stage moves (StageActions) act on what is SAVED — the server reads the
  // row — so unsaved edits must be saved first rather than silently left
  // behind. Draft → Ongoing also needs its five fields (spec 2026-10-09).
  const beforeStageMove = async (to: Stage): Promise<boolean> => {
    if (isAnyDirty) {
      showError(t(lang, 'saveChangesFirst'))
      return false
    }
    if (to === 'ongoing' && stage === 'draft' && !checkForStage('ongoing', getValues())) {
      showError(t(lang, 'requiredFieldsMissingOngoing'))
      return false
    }
    if (to === 'ongoing' && stage === 'draft' && !designerChoiceOk()) return false
    return true
  }

  const onStageMoved = (newStatus: string) => {
    // Scheduled → Ongoing clears the date on the server; mirror it so the
    // form is not left showing a date that no longer exists.
    if (stage === 'scheduled' && stageOf(newStatus) === 'ongoing') reset({ ...getValues(), date: '' })
    setStatus(newStatus as JobStatus)
    router.refresh()
  }

  // Same rule the leave guard below uses, told to the auto-refresh watcher:
  // unsaved edits turn a post-deploy refresh into a bar the person taps when
  // they are ready (Nic, 2026-09-10).
  useUnsavedWork('job-form', isAnyDirty || saving)

  // Leave guard (Task 6): native "leave page?" prompt on refresh/close while
  // anything is unsaved. The in-app back arrow is an in-app move and goes
  // untouched — this only covers refresh/close, per spec.
  useEffect(() => {
    if (!isAnyDirty) return
    const handler = (e: BeforeUnloadEvent) => { e.preventDefault() }
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [isAnyDirty])

  // Live updates for this job. Hybrid rule ("clean syncs, dirty warns"):
  // section data (files, tasks, team) applies silently — it never collides
  // with typing; a jobs-row change only applies silently when the form has
  // no unsaved edits, otherwise the amber banner offers an explicit reload.
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const handleLiveEvent = (payload: LivePayload) => {
    if (Date.now() < suppressUntilRef.current) return
    const row = (payload.new ?? payload.old) as { kind?: string; bucket_id?: string | null } | null
    if (payload.table === 'files') {
      // A DELETE event carries only the id (no kind, no bucket): it could be
      // any of them — e.g. deleted from the Gallery — so refresh the folders
      // and, once, the page (a bulk delete of 40 is one refresh, not 40).
      if (!row?.kind) {
        setBucketsRefreshKey(k => k + 1)
        if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current)
        refreshTimerRef.current = setTimeout(() => router.refresh(), 800)
        return
      }
      if (row?.kind === 'attachment' && !row?.bucket_id) return   // chat's domain (ChatSection handles)
      if (row?.bucket_id) { setBucketsRefreshKey(k => k + 1); return }
      router.refresh()                                            // production / DO / completion photos (prop-driven)
      return
    }
    if (payload.table === 'job_tasks')     { setTasksRefreshKey(k => k + 1); return }
    if (payload.table === 'job_assignees') { router.refresh(); return }
    // jobs row — typed fields + status
    if (dirtyRef.current) setStaleBanner(true)
    else router.refresh()
  }

  useLiveChannel({
    name:   `job-form-live-${job.id}`,
    tables: [
      { table: 'jobs',          event: 'UPDATE', filter: `id=eq.${job.id}` },
      { table: 'job_assignees',                  filter: `job_id=eq.${job.id}` },
      { table: 'job_tasks',                      filter: `job_id=eq.${job.id}` },
      { table: 'files',                          filter: `job_id=eq.${job.id}` },
    ],
    onEvent: handleLiveEvent,
  })

  // router.refresh() delivers a fresh `job` prop, but react-hook-form and the
  // selection states only read it at mount. Re-baseline whenever fresh data
  // arrives AND nothing is dirty (or the banner tap forced it). This also runs
  // after the user's own save — keeping the assignment baselines honest.
  const firstJobApply = useRef(true)
  useEffect(() => {
    if (firstJobApply.current) { firstJobApply.current = false; return }
    if (dirtyRef.current && !forceApplyRef.current) return
    forceApplyRef.current = false
    reset(formValuesFromJob(job))
    setStatus(job.status)
    // The To arrange refill applies on every fresh job, not only at mount.
    const seed = seedCrewFromOffer(parseArrangeState(job.arrange_state), parseArrangement(job.arrangement), canAssign)
    setSelectedInstallerIds(seed?.driverIds ?? job.job_assignees.filter(a => !a.is_suggestion && !a.is_sub_installer).map(a => a.user_id))
    setSuggestedInstallerIds(job.job_assignees.filter(a => a.is_suggestion && !a.is_sub_installer).map(a => a.user_id))
    setSelectedSubIds(seed?.supportIds ?? job.job_assignees.filter(a => !a.is_suggestion && a.is_sub_installer).map(a => a.user_id))
    setSuggestedSubIds(job.job_assignees.filter(a => a.is_suggestion && a.is_sub_installer).map(a => a.user_id))
    setSelectedCoordinatorIds(initialCoordinatorIds)
    setSelectedDesignerIds(initialDesignerIds)
    setNoDesigner(job.no_designer ?? false)
    setBriefText(job.design_brief ?? '')
    setDueDate(job.design_due_date ?? null)
    setDueDateBaseline(job.design_due_date ?? null)
    setDueManual(job.design_due_manual ?? false)
    setStaleBanner(false)
    setDesignCompletedAt(job.design_completed_at ?? null)
  }, [job])  // eslint-disable-line react-hooks/exhaustive-deps

  // Banner tap — the only path that discards unsaved edits, and it's explicit.
  const reloadFresh = () => {
    forceApplyRef.current = true
    router.refresh()
  }

  // ── Installer grid: per-role behaviour ──────────────────────────────────────
  const toggleFormal = (id: string) => {
    // One row per person per job: a driver pick leaves Support crew.
    setSelectedSubIds(prev => prev.filter(x => x !== id))
    setSelectedInstallerIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id])
  }

  const salesCanSuggest = isSales && !readOnly && status !== 'scheduled'
  // Coordinator suggests at ANY job status (edit 8) — unlike sales, whose
  // suggest window closes once a job is scheduled, coordinator stays active
  // on scheduled jobs (Addendum §2's "Save & notify" bar), just downgraded
  // from formally assigning to suggesting only.
  const coordinatorCanSuggest = isCoordinator && !readOnly

  const installerStateOf = (id: string): InstallerCardState => {
    if (canAssign) {
      if (selectedInstallerIds.includes(id)) return 'assigned'
      if (initialSuggestedIds.includes(id))  return 'suggested'
      return 'none'
    }
    if (initialAssigneeIds.includes(id))    return 'assigned'
    if (suggestedInstallerIds.includes(id)) return 'suggested'
    return 'none'
  }

  const installerOnToggle =
    canAssign && !readOnly                        ? toggleFormal :
    (salesCanSuggest || coordinatorCanSuggest) ? toggleSuggestion :
    undefined

  // Sales/coordinator cannot un-assign a formally assigned installer — only
  // their own suggestions (edit 8 extends this lock to coordinator).
  const installerDisabledOf = (isSales || isCoordinator) ? (id: string) => initialAssigneeIds.includes(id) : undefined

  const installerNoteOf = (id: string): string | null => {
    if (canAssign) {
      return (initialSuggestedIds.includes(id) && !selectedInstallerIds.includes(id)) ? 'Suggested' : null
    }
    if (isSales || isCoordinator) return suggestedInstallerIds.includes(id) ? 'You suggested' : null
    return null
  }

  // ── Sub-installer bucket (Phase 4): same rules, separate bucket ─────────────
  const toggleSubFormal = (id: string) =>
    setSelectedSubIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id])

  const subStateOf = (id: string): InstallerCardState => {
    if (canAssign) {
      if (selectedSubIds.includes(id))         return 'assigned'
      if (initialSubSuggestedIds.includes(id)) return 'suggested'
      return 'none'
    }
    if (initialSubAssignedIds.includes(id)) return 'assigned'
    if (suggestedSubIds.includes(id))       return 'suggested'
    return 'none'
  }

  const subOnToggle =
    canAssign && !readOnly                    ? toggleSubFormal :
    (salesCanSuggest || coordinatorCanSuggest) ? toggleSubSuggestion :
    undefined

  // Sales/coordinator cannot un-assign a confirmed sub — only their own suggestions.
  const subDisabledOf = (isSales || isCoordinator) ? (id: string) => initialSubAssignedIds.includes(id) : undefined

  const subNoteOf = (id: string): string | null => {
    if (canAssign) {
      return (initialSubSuggestedIds.includes(id) && !selectedSubIds.includes(id)) ? 'Suggested' : null
    }
    if (isSales || isCoordinator) return suggestedSubIds.includes(id) ? 'You suggested' : null
    return null
  }

  // Sub pool = everyone not already engaged on the main grid (mockup rule:
  // main picks disappear from the sub bucket to prevent double assignment).
  const mainEngagedIds = new Set(
    canAssign
      ? [...selectedInstallerIds, ...initialSuggestedIds]
      : [...initialAssigneeIds, ...((isSales || isCoordinator) ? suggestedInstallerIds : initialSuggestedIds)],
  )
  // Support crew (Nic 2026-09-04): the bucket pool = remaining installers
  // PLUS every other role, dispatched for night jobs / manpower shortage.
  // All of them ride the existing is_sub_installer flag and save paths.
  // Narrowed to SUPPORT_CREW_ROLES inside the bucket (2026-09-28).
  const subPool = [...installers, ...supportUsers].filter(i => !mainEngagedIds.has(i.id))
  // The scheduler may make anyone a driver for one job (Nic, 2026-12-07).
  // Whoever is already on the main crew stays listed, so they can be taken off.
  const mainShownIds = new Set([...mainEngagedIds, ...initialAssigneeIds])
  const driverPool = [...installers, ...supportUsers.filter(u => showAllDrivers || mainShownIds.has(u.id))]
  // Anyone already on this job's crew stays listed even if their role is now
  // excluded — otherwise an earlier pick could never be taken off.
  const subKeepIds = new Set([
    ...initialSubAssignedIds, ...initialSubSuggestedIds, ...selectedSubIds, ...suggestedSubIds,
  ])

  const subCount = canAssign
    ? new Set([...selectedSubIds, ...initialSubSuggestedIds]).size
    : (isSales || isCoordinator)
      ? new Set([...initialSubAssignedIds, ...suggestedSubIds]).size
      : initialSubAssignedIds.length

  const subBucketDefaultOpen =
    initialSubAssignedIds.length + initialSubSuggestedIds.length > 0

  // "Remove" — clear this role's sub picks; assigners persist on Save & notify.
  const clearSubs = () => {
    if (canAssign) {
      setSelectedSubIds([])
    } else if (salesCanSuggest || coordinatorCanSuggest) {
      for (const id of [...suggestedSubIds]) void toggleSubSuggestion(id)
    }
  }

  return (
    <div ref={pageRef} className={cn('min-h-screen bg-bg', isReadOnlyRole ? 'pb-8' : 'pb-28')}>

      <CompanyBar lang={lang} />

      {staleBanner && (
        <button
          type="button"
          onClick={reloadFresh}
          className="sticky top-[45px] z-40 w-full flex items-center justify-center gap-2 px-4 py-2 bg-brand-amber-soft border-b border-brand-amber/40 text-xs font-semibold text-brand-amber"
        >
          <Bell size={12} />
          {t(lang, 'jobUpdatedBanner')} — {t(lang, 'jobUpdatedReload')}
        </button>
      )}

      {/* ── Header ──────────────────────────────────────────────── */}
      <div className="max-w-2xl lg:max-w-6xl mx-auto px-4 pt-5 pb-1">
        <button
          type="button"
          // Go to the list the label names, not one step back — after Duplicate
          // or a job-to-job hop, "back" was just the previous job.
          onClick={() => router.push(backHref)}
          className="flex items-center gap-1.5 text-sm text-ink2 hover:text-ink mb-2"
        >
          <ArrowLeft size={14} />
          {isInstaller ? 'Back to Jobs' : 'Back to Schedule'}
        </button>
        <div className="flex items-center gap-2.5 flex-wrap">
          <h1 className="font-display text-xl font-semibold text-ink">
            {isInstaller || isReadOnlyRole ? 'View job' : 'Edit job'}
          </h1>
          <Pill variant={status} />
        </div>
      </div>

      <JobFormLayout
        lang={lang}
        initialTab={initialTab}
        jumpToDetails={jumpToDetails}
        details={
          <div className="flex flex-col gap-4">
            {/* To arrange (spec 2026-11-04): Ongoing jobs only. Renders nothing
                for someone who can neither see a round trip nor start one. */}
            {stage === 'ongoing' && !isInstaller && (
              <ArrangeCard jobId={job.id} lang={lang} state={arrangeState} arrangement={arrangement}
                salesSide={arrangeSalesSide && !isReadOnlyRole} schedulerSide={arrangeSchedulerSide && !isReadOnlyRole}
                canStart={arrangeSalesSide && !isReadOnlyRole}
                savedSlot={{ date: job.date, timeStart: job.time_start, timeEnd: job.time_end }}
                beforeAction={() => beforeStageMove('ongoing')} onOffer={handleOffer}
                offerBusy={offering || saving} onChanged={() => router.refresh()} />
            )}
            <CollapseCard title={t(lang, 'jobDetails')} storageKey="gq-jobcard-details" openSignal={jumpToDetails}>
              {createdByName && (
                <p className="text-xs text-muted mb-3">{t(lang, 'createdByLabel')} {createdByName}</p>
              )}
              <CoreSection
                bare
                beforeFlags={
                  <>
                  {/* Person-in-Charge + coordinators sit between Punctuality and the
                      Production ready / DO issued row (Nic, 2026-12-10). */}
                  <div className="space-y-4" data-required-field="sales_poc_id">
                    {/* Person-in-Charge */}
                    <Field label="Person-in-Charge" error={missingFields.includes('sales_poc_id') && !watch('sales_poc_id') ? t(lang, 'requiredField') : undefined}>
                      {isInstaller ? (
                        <div className="w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink2">
                          {salesPocOptions.find(o => o.id === watch('sales_poc_id'))?.label ?? '—'}
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <div className="flex-1">
                            <Controller
                              control={control}
                              name="sales_poc_id"
                              render={({ field }) => (
                                <SearchableSelect
                                  value={salesPocOptions.find(o => o.id === field.value)?.label ?? ''}
                                  onChange={label => {
                                    const found = salesPocOptions.find(o => o.label === label)
                                    if (found) field.onChange(found.id)
                                  }}
                                  options={salesPocOptions}
                                  disabled={readOnly || !canEditCore}
                                />
                              )}
                            />
                          </div>
                          {watch('sales_poc_id') !== originalSalesPocId && !readOnly && canEditCore && (
                            <button
                              type="button"
                              onClick={() => setValue('sales_poc_id', originalSalesPocId, { shouldDirty: true })}
                              className="w-7 h-7 flex items-center justify-center rounded-full border border-line bg-bg text-muted hover:text-terracotta hover:border-terracotta transition-colors shrink-0 text-base leading-none"
                            >
                              ×
                            </button>
                          )}
                        </div>
                      )}
                    </Field>

                    {/* Sub POC / Coordinators */}
                    <Field label="Sub POC / Coordinators">
                      <MultiUserSelect
                        options={coordinatorOptions}
                        value={selectedCoordinatorIds}
                        onChange={setSelectedCoordinatorIds}
                        disabled={readOnly || !canEditCore}
                      />
                    </Field>
                  </div>
                  </>
                }
                register={register}
                errors={errors}
                control={control}
                watch={watch}
                setValue={setValue}
                readOnly={formReadOnly}
                lang={lang}
                role={role}
                missingFields={missingFields}
                installerView={isInstaller}
                previousLocation={previousLocation}
                onUsePreviousLocation={usePreviousLocation}
                onDismissPreviousLocation={dismissPreviousLocation}
                isSalesPoc={job.sales_poc_id === userId}
                jobId={job.id}
                dateLocked={arrangeLocks.date}
                dateEndLocked={arrangeLocks.dateEnd}
                timeLocked={arrangeLocks.time}
              />
            </CollapseCard>
            {/* Prices — the Finance half of the hr/finance role. Dead since
                session 17.6 for everyone else and staying that way: sales
                and scheduler lost this card on purpose and are not getting
                it back. Read-only always — sales still enters the figures. */}
            {showsFinancialsCard(role) && (
              <CollapseCard title={t(lang, 'financials')} storageKey="gq-jobcard-financials">
                <FinancialSection register={register} errors={errors} readOnly lang={lang} />
              </CollapseCard>
            )}
            <CollapseCard title={t(lang, 'productionReadyInstructions')} storageKey="gq-jobcard-production">
              <ProductionReadySection
                bare
                register={register}
                watch={watch}
                setValue={setValue}
                readOnly={formReadOnly}
                role={role}
                lang={lang}
                jobId={job.id}
                userId={userId}
                files={job.files.filter(f =>
                  f.kind === 'production_instructions' || f.kind === 'do' || f.kind === 'completion'
                )}
                jobStatus={job.status}
                completedAt={job.completed_at}
                jobTitle={job.project_title}
              />
            </CollapseCard>
          </div>
        }
        team={
          <div className="flex flex-col gap-4">
        {/* Design brief leads the Team group (Nic, 2026-09-15): on a phone
            that puts it on the Team tab above Team, which is where the people
            who do the design work already live. Rendered ONCE, not copied per
            breakpoint — a second mount would duplicate its uploads and state. */}
        {!isInstaller && (
          <DesignBriefSection
            ref={briefCardRef}
            jobId={job.id}
            lang={lang}
            /* Open at every stage, Drafts included (Nic, 2026-11-24). A
               designer picked on a Draft is told when it leaves Drafts. */
            readOnly={formReadOnly}
            canManage={canEditCore}
            userId={userId}
            briefText={briefText}
            onBriefText={setBriefText}
            dueDate={dueDate}
            dueManual={dueManual}
            onDueDate={handleDueDate}
            files={job.files.filter(f => f.kind === 'design_brief')}
            designerOptions={designerOptions}
            selectedDesignerIds={selectedDesignerIds}
            onToggleDesigner={id => {
              setNoDesigner(false)
              setSelectedDesignerIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id])
            }}
            noDesigner={noDesigner}
            onToggleNoDesigner={() => { setNoDesigner(v => !v); setSelectedDesignerIds([]) }}
          />
        )}
        {/* ── Team card ───────────────────────────────────────────── */}
        <CollapseCard title={t(lang, 'tabTeam')} storageKey="gq-jobcard-team" bodyClassName="p-0">
          <div className="p-4 space-y-4">

            {/* Notes — label shares its row with the Suggest button */}
            {isInstaller ? (
              <Field label={t(lang, 'notes')} action={notesTranslate.button}>
                <div className="w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink2 min-h-[3rem] leading-relaxed">
                  {watch('notes') || <span className="italic text-muted">No notes</span>}
                </div>
                {notesTranslate.panel}
              </Field>
            ) : (
              <div>
                <SuggestField
                  label={t(lang, 'notes')}
                  value={watch('notes')}
                  onAccept={s => setValue('notes', s, { shouldDirty: true })}
                  readOnly={readOnly || !canEditCore}
                  field="Notes"
                  extraAction={notesTranslate.button}
                >
                  <textarea
                    {...register('notes')}
                    disabled={readOnly || !canEditCore}
                    rows={2}
                    className={TEXTAREA}
                  />
                </SuggestField>
                {notesTranslate.panel}
              </div>
            )}

          </div>

          {/* Drivers sub-section — installers ticked as Driver in provisioning
              (Nic, 2026-09-07). Drivers are the booking constraint and the only
              people clash-checked; every other installer is picked in the
              Support crew bucket below. */}
          <div className="border-t border-line px-4 pt-3 pb-4">
            <div className="flex items-center justify-between mb-3">
              <p className="text-[13px] font-semibold uppercase tracking-wide text-muted">Drivers</p>
              {canAssign && !readOnly && (
                <button type="button" onClick={() => setShowAllDrivers(v => !v)} className="text-xs font-medium text-brand-green hover:underline">
                  {showAllDrivers ? 'Drivers only' : 'Show everyone'}
                </button>
              )}
            </div>
            {stage === 'ongoing' && !isInstaller && (
              <p className="text-xs text-muted -mt-2 mb-3">{t(lang, 'crewNeedsSchedule')}</p>
            )}
            {isInstaller ? (
              /* installer sees only the confirmed (formal) assignees, read-only */
              <InstallerGrid
                installers={installers.filter(i => initialAssigneeIds.includes(i.id))}
                lang={lang}
                stateOf={() => 'assigned'}
              />
            ) : (
              <InstallerGrid
                installers={driverPool}
                lang={lang}
                stateOf={installerStateOf}
                onToggle={installerOnToggle}
                disabledOf={installerDisabledOf}
                noteOf={installerNoteOf}
                onLeaveOf={isOnLeave}
                awayOf={isAway}
              />
            )}
          </div>

          {/* Designers grid moved into the Design Brief card, Details tab, for
              every role that can reach that card (edit 14, smoke feedback
              2026-08-28) — see DesignBriefSection. selectedDesignerIds/
              setSelectedDesignerIds still live here; the brief card just
              hosts DesignerGrid via props now. installer NEVER sees the
              brief card at all (`{!isInstaller && <DesignBriefSection/>}`
              a few screens up, unrelated to this edit) — they used to see
              this same grid read-only right here in the Team tab, so that
              one carve-out stays put to avoid regressing their view. */}
          {isInstaller && (
            <div className="border-t border-line px-4 pt-3 pb-4">
              <p className="text-[13px] font-semibold uppercase tracking-wide text-muted mb-3">{t(lang, 'designersLabel')}</p>
              {designerOptions.length === 0 ? (
                <p className="text-sm text-muted">{t(lang, 'noDesigners')}</p>
              ) : (
                <DesignerGrid designers={designerOptions} selectedIds={selectedDesignerIds} />
              )}
            </div>
          )}

          {/* Sub-installer bucket (Phase 4) — same pool, separate bucket */}
          {!isInstaller && (
            <SubInstallerBucket
              lang={lang}
              installers={subPool}
              keepIds={subKeepIds}
              subCount={subCount}
              stateOf={subStateOf}
              onToggle={subOnToggle}
              disabledOf={subDisabledOf}
              noteOf={subNoteOf}
              onLeaveOf={isOnLeave}
              awayOf={isAway}
              onClear={clearSubs}
              defaultOpen={subBucketDefaultOpen}
              canEdit={(canAssign && !readOnly) || salesCanSuggest || coordinatorCanSuggest}
            />
          )}

          {/* External installer bucket (Phase 4) — every office role sees it;
              managers assign, sales suggest, designer/production view-only */}
          {!isInstaller && (
            <ExternalPOCBucket jobId={job.id} lang={lang} role={role} readOnly={formReadOnly} ongoing={stage === 'ongoing'} />
          )}

          {/* The scheduler's note for the Google jobsheet (Nic, 2026-12-15). */}
          <div className="border-t border-line p-4">
            <Field label={t(lang, 'sheetNote')}>
              <textarea
                {...register('sheet_note')}
                disabled={formReadOnly || !canEditSheetNote}
                rows={2}
                maxLength={200}
                className={TEXTAREA}
              />
            </Field>
            <p className="text-xs text-muted mt-1">{t(lang, 'sheetNoteHint')}</p>
          </div>
        </CollapseCard>

        {/* ── Notifications placeholder (non-installer only) ────────  */}
        {!isInstaller && (
          <CollapseCard title="Notifications" storageKey="gq-jobcard-notifications" bodyClassName="p-0">
            <div className="px-4 py-5 flex flex-col items-center gap-2 text-center">
              <Bell size={20} className="text-line" />
              <p className="text-sm font-medium text-ink2">Coming soon</p>
              <p className="text-xs text-muted">Telegram notification tracker</p>
            </div>
          </CollapseCard>
        )}
          </div>
        }
        files={
          <div className="flex flex-col gap-4">
            <CollapseCard title={t(lang, 'attachments')} storageKey="gq-jobcard-attachments">
              {/* Designers get FULL Files access here — uploads, URL links,
                  add bucket — identical to sales (Task 8, 2026-08-26). No
                  designer-specific readOnly flag: `completed` (job status),
                  `isInstaller`, and (edit 9, 2026-08-27) `isProduction` are
                  the gates — production is view/download-only here; their
                  separate ProductionReadySection (production photos etc.)
                  stays fully editable, untouched by this flag. The Designer
                  JO bucket's own rename/delete controls are protected for
                  every role inside AttachmentBuckets itself. */}
              <AttachmentBuckets
                jobId={job.id}
                userId={userId}
                lang={lang}
                readOnly={filesReadOnly || isInstaller || isProduction}
                // Adding files is wider than managing them: on a job in progress
                // every role but installers may attach (Nic, 2026-10-19).
                canUpload={canAttachFiles(role, status)}
                refreshKey={bucketsRefreshKey}
                onBucketsChange={setBuckets}
              />
            </CollapseCard>
            <TaskListSection
              jobId={job.id}
              role={role}
              lang={lang}
              readOnly={filesReadOnly}
              refreshKey={tasksRefreshKey}
            />
          </div>
        }
        hiddenTabs={isReadOnlyRole ? ['chat'] : []}
        chat={isReadOnlyRole ? null : (
          <ChatSection
            jobId={job.id}
            userId={userId}
            userName={userName}
            lang={lang}
            completedAt={job.completed_at}
            initialMessages={initialMessages}
            chatFiles={job.files.filter(f => f.kind === 'attachment' && !f.bucket_id)}
            draftLocked={!chatOpenAtStage(stage)}
          />
        )}
        // The job Gallery (Nic, 2026-11-11): only what this page shows this
        // person — HR gets no chat items, installers no design-brief files.
        gallery={
          <GallerySection
            jobId={job.id}
            userId={userId}
            role={role}
            isAdmin={isAdmin}
            lang={lang}
            job={{ ...stageRulesJob, completed_at: job.completed_at }}
            show={{ chat: !isReadOnlyRole, designBrief: !isInstaller }}
          />
        }
      />

      <JobHistory jobId={job.id} lang={lang} createdAt={job.created_at} createdBy={createdByName}
        refreshKey={`${job.updated_at}|${saving}`} />

      {/* ── Action bar (sticky bottom) ─────────────────────────────
          Read-only office roles (hr) get no bar at all: nothing in it is
          something they may do, and an empty bar would just be a grey strip. */}
      {!isReadOnlyRole && (
      <div ref={actionBarRef} className="fixed bottom-0 left-0 right-0 bg-paper border-t border-line px-4 py-3 z-10">
        <div className="max-w-2xl lg:max-w-6xl mx-auto space-y-2">
          {/* Draft → Ongoing, Ongoing → Draft, Scheduled → Ongoing (spec
              2026-10-09). Renders nothing for anyone who may not move it. */}
          {!isInstaller && !readOnly && (
            <StageActions
              jobId={job.id}
              stage={stage}
              lang={lang}
              canMove={to => canMoveStage(stageViewer, stageRulesJob, to)}
              beforeMove={beforeStageMove}
              onMoved={onStageMoved}
            />
          )}
          {isInstaller ? (
            <>
              {installerCompleteBtn !== 'hidden' && (
                <div>
                  <button
                    type="button"
                    onClick={() => setShowInstallerCompleteModal(true)}
                    disabled={installerCompleteBtn === 'disabled' || completing}
                    className={cn(
                      'w-full flex items-center justify-center gap-2 px-4 py-3 rounded-[10px] text-sm font-semibold transition-colors',
                      installerCompleteBtn === 'enabled'
                        ? 'bg-brand-green text-white'
                        : 'bg-line text-muted cursor-not-allowed',
                    )}
                  >
                    <CheckCircle size={14} />
                    {t(lang, 'installerCompletedBtn')}
                  </button>
                  {installerCompleteBtn === 'disabled' && (
                    <p className="text-center text-xs text-muted mt-1.5">{t(lang, 'installerCompleteNeedsPhoto')}</p>
                  )}
                </div>
              )}
              <button
                type="button"
                onClick={() => router.back()}
                className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-[10px] bg-terracotta text-white text-sm font-semibold"
              >
                <ArrowLeft size={14} />
                Back to Jobs
              </button>
            </>
          ) : (
            <>
              {/* flex-wrap so a long button set falls to a second line instead of
                  running off the right edge of a phone (Nic, 2026-09-07 — Cancel
                  was overflowing). Which buttons appear here varies by role and
                  status, so this row has no fixed width to design against. */}
              <div className="flex flex-wrap gap-2">
                {showDelete && (
                  <button
                    type="button"
                    onClick={() => setShowDeleteModal(true)}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-[10px] border border-line bg-paper text-xs font-medium text-ink2 hover:text-terracotta hover:border-terracotta transition-colors"
                  >
                    <Trash2 size={12} />
                    Delete
                  </button>
                )}
                {completed && (
                  <button
                    type="button"
                    onClick={() => setShowRevertModal(true)}
                    className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-[10px] border border-line bg-paper text-xs font-medium text-ink2 hover:bg-bg transition-colors"
                  >
                    <RotateCcw size={12} />
                    {t(lang, 'revertJob')}
                  </button>
                )}
                {canOverrideDesign && initialDesignerIds.length > 0 && !designCompletedAt && (
                  <button
                    type="button"
                    onClick={() => setShowDesignCompleteModal(true)}
                    className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-[10px] border border-line bg-paper text-xs font-medium text-ink2 hover:bg-bg transition-colors"
                  >
                    <CheckCircle size={12} />
                    {t(lang, 'designCompletedBtn')}
                  </button>
                )}
                {canOverrideDesign && designCompletedAt && (
                  <button
                    type="button"
                    onClick={() => setShowDesignReopenModal(true)}
                    className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-[10px] border border-line bg-paper text-xs font-medium text-ink2 hover:bg-bg transition-colors"
                  >
                    <RotateCcw size={12} />
                    {t(lang, 'designReopenBtn')}
                  </button>
                )}
                {canEditCore && (
                  <button
                    type="button"
                    onClick={handleDuplicate}
                    disabled={duplicating}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-[10px] border border-line bg-paper text-xs font-medium text-ink2 hover:bg-bg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <Copy size={12} />
                    {duplicating ? '…' : t(lang, 'duplicateJob')}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => router.back()}
                  className={cn(
                    'flex items-center justify-center px-3 py-2 rounded-[10px] border border-line bg-paper text-xs font-medium text-ink2 hover:bg-bg transition-colors',
                    !showDelete && 'flex-1',
                  )}
                >
                  Cancel
                </button>
              </div>
              {readOnly ? null : role === 'designer' ? (
                <div>
                  {/* Inline rating panel — height-animated, stays inside this
                      sticky action-bar container so it layers above BottomNav
                      (z-50) without a modal/popup (Nic, 2026-08-26). */}
                  <div className={cn(
                    'overflow-hidden transition-[max-height] duration-300 ease-in-out',
                    designSliderOpen ? 'max-h-[240px]' : 'max-h-0',
                  )}>
                    <DesignRatingSlider
                      lang={lang}
                      busy={designSubmitting}
                      onCancel={() => setDesignSliderOpen(false)}
                      onConfirm={handleDesignComplete}
                    />
                  </div>
                  {!designSliderOpen && (
                    designCompletedAt ? (
                      <div className="flex gap-2">
                        <div className="flex-1 flex items-center justify-center gap-1.5 px-4 py-3 rounded-[10px] bg-brand-green-soft text-brand-green text-sm font-semibold">
                          {t(lang, 'designCompletedDone')}
                        </div>
                        {/* Edit 6 (Nic, 2026-08-27): the ASSIGNED designer may
                            also reopen (last-minute artwork changes) — mirrors
                            scheduler/admin's reopen button above, same modal +
                            handler. Reopen always clears the rating; re-
                            completing re-rates fresh (unchanged). */}
                        {isAssignedDesigner && (
                          <button
                            type="button"
                            onClick={() => setShowDesignReopenModal(true)}
                            className="flex items-center justify-center gap-1.5 px-4 py-3 rounded-[10px] border border-line bg-paper text-sm font-medium text-ink2 hover:bg-bg transition-colors"
                          >
                            <RotateCcw size={14} />
                            {t(lang, 'designReopenBtn')}
                          </button>
                        )}
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => setDesignSliderOpen(true)}
                          disabled={!hasJoFile}
                          className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-[10px] bg-brand-green text-white text-sm font-semibold disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          {t(lang, 'designCompletedBtn')}
                        </button>
                        {!hasJoFile && (
                          <p className="text-center text-xs text-muted mt-1.5">{t(lang, 'designCompletedNeedsJo')}</p>
                        )}
                      </>
                    )
                  )}
                </div>
              ) : (role === 'sales' || (role === 'coordinator' && status !== 'scheduled')) ? (
                // Addendum §2: coordinator gets the sales pending bar (Save
                // Changes / Push to Schedule) on pending/awaiting_approval
                // jobs only — status !== 'scheduled' above hands scheduled
                // jobs to the else-branch below. That branch's label is now
                // canAssign-driven ("Save & notify" vs "Save Changes"), and
                // canAssign is scheduler-only since edit 8 — so a coordinator
                // on a SCHEDULED job now sees "Save Changes" there too (no
                // installer-assignment semantics implied), even though the
                // rest of that bar (core fields, coordinators, designers)
                // still saves normally for them.
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleSubmit(onSubmit)}
                    disabled={saving || (!isDirty && !isInstallerDirty && !isCoordDirty && !isDesignerDirty && !isBriefDirty)}
                    className={cn(
                      'flex items-center justify-center gap-2 px-4 py-3 rounded-[10px] border border-amber-400 bg-amber-50 text-sm font-semibold text-amber-800 disabled:opacity-40 disabled:cursor-not-allowed',
                      status === 'scheduled' && !markCompleteBtn ? 'w-full' : 'flex-1',
                    )}
                  >
                    {saving ? 'Saving…' : 'Save Changes'}
                  </button>
                  {/* Not while a To arrange offer is with the client — Client OK
                      or a withdraw first (the server refuses it too). */}
                  {status !== 'scheduled' && !blocksPush(arrangeState) && (
                    <button
                      type="button"
                      /* Wrapped, not passed directly: onClick hands the
                         click event to the first argument, and a MouseEvent
                         is truthy — every sales push would have gone out
                         silently. */
                      onClick={() => handlePushToSchedule()}
                      disabled={saving}
                      className="flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-[10px] bg-terracotta text-white text-sm font-semibold disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <Bell size={14} />
                      {saving ? t(lang, 'loading') : 'Push to Schedule'}
                    </button>
                  )}
                  {markCompleteBtn}
                </div>
              ) : (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleSubmit(onSubmit)}
                    disabled={saving || (!isDirty && !crewDirty && !isCoordDirty && !isDesignerDirty && !isBriefDirty)}
                    className="flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-[10px] bg-terracotta text-white text-sm font-semibold disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <Bell size={14} />
                    {saving ? t(lang, 'loading') : (crewSavesNow ? 'Save & notify' : 'Save Changes')}
                  </button>
                  {/* Scheduler/admin push, on a job not yet scheduled. This bar
                      never had a Push to Schedule at all: the old StatusSection
                      carried the status actions, stopped being rendered when
                      this action bar replaced it, and sat unused until it was
                      deleted on 2026-09-15 — so an admin could not push a
                      pending job from the edit form without previewing as
                      sales. Schedulers got it 2026-10-21 (Nic): they add the
                      date to Ongoing jobs and must be able to push them.
                      Nic's quiet one, which skips the Telegram to the
                      schedulers, stays admin only. */}
                  {schedulerCanPush(role, isAdmin, stage) && !blocksPush(arrangeState) && (
                    <button
                      type="button"
                      onClick={() => handlePushToSchedule()}
                      disabled={saving}
                      className="flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-[10px] bg-terracotta text-white text-sm font-semibold disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <Bell size={14} />
                      {saving ? t(lang, 'loading') : 'Push to Schedule'}
                    </button>
                  )}
                  {isAdmin && status !== 'scheduled' && !blocksPush(arrangeState) && (
                    <button
                      type="button"
                      onClick={() => handlePushToSchedule(true)}
                      disabled={saving}
                      title="Puts the job on the schedule without Telegramming the schedulers"
                      className="flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-[10px] border border-bad bg-bad-soft text-sm font-semibold text-bad disabled:opacity-40 disabled:cursor-not-allowed hover:brightness-95 transition-all"
                    >
                      {saving ? t(lang, 'loading') : 'Push — no Telegram'}
                    </button>
                  )}
                  {markCompleteBtn}
                </div>
              )}
            </>
          )}
        </div>
      </div>
      )}

      {/* ── Modals ──────────────────────────────────────────────── */}
      <EditClashModal
        isOpen={editClashes !== null}
        clashes={editClashes ?? []}
        leaveClashes={editLeaveClashes}
        awayClashes={editAwayClashes}
        role={role}
        lang={lang}
        onAlertScheduler={() => resumeSaveAfterClash(true)}
        onProceed={() => resumeSaveAfterClash(false)}
        onClose={() => { setEditClashes(null); setEditLeaveClashes([]); setEditAwayClashes([]); pendingValuesRef.current = null; pendingKeepManualDueRef.current = false; pendingPushRef.current = null; pendingOfferRef.current = false }}
      />
      {clashData && (
        <ClashResolutionModal
          jobDate={clashData.jobDate}
          jobTimeStart={clashData.jobTimeStart}
          jobTimeEnd={clashData.jobTimeEnd}
          clashes={clashData.clashes}
          softClashes={clashData.softClashes}
          travelWarnings={clashData.travelWarnings}
          leaveClashes={clashData.leaveClashes}
          awayClashes={clashData.awayClashes ?? []}
          substitutes={clashData.substitutes}
          weekDays={clashData.weekDays}
          lang={lang}
          onSendToScheduler={handleSendToScheduler}
          onNotifyScheduler={handleNotifyClash}
          onCancel={() => setClashData(null)}
        />
      )}

      <Modal isOpen={showSuccessModal} onClose={() => { setShowSuccessModal(false); router.push('/schedule') }}>
        <div className="space-y-4 text-center">
          <p className="font-display text-lg font-medium text-ink">Pushed to Schedule!</p>
          <Btn variant="primary" size="sm" onClick={() => { setShowSuccessModal(false); router.push('/schedule') }}>
            OK
          </Btn>
        </div>
      </Modal>

      <Modal isOpen={showPushAnywaysModal} onClose={() => { setShowPushAnywaysModal(false); router.push('/schedule') }}>
        <div className="space-y-4 text-center">
          <p className="font-display text-lg font-medium text-ink">Pushed to Schedule!</p>
          <p className="text-sm text-muted">The Scheduler has been notified to assign installers.</p>
          <Btn variant="primary" size="sm" onClick={() => { setShowPushAnywaysModal(false); router.push('/schedule') }}>
            OK
          </Btn>
        </div>
      </Modal>

      <Modal isOpen={showInstallerCompleteModal} onClose={() => setShowInstallerCompleteModal(false)}>
        <div className="space-y-4">
          <h2 className="font-display text-lg font-medium text-ink">
            {t(lang, 'installerCompleteConfirmTitle')}
          </h2>
          <p className="text-sm text-muted">{t(lang, 'installerCompleteConfirmBody')}</p>
          <div className="flex gap-2 justify-end pt-1">
            <Btn variant="secondary" size="sm" onClick={() => setShowInstallerCompleteModal(false)} disabled={completing}>
              {t(lang, 'cancel')}
            </Btn>
            <Btn variant="primary" size="sm" onClick={handleInstallerComplete} disabled={completing}>
              {completing ? t(lang, 'loading') : t(lang, 'installerCompletedBtn')}
            </Btn>
          </div>
        </div>
      </Modal>

      <Modal isOpen={showRevertModal} onClose={() => setShowRevertModal(false)}>
        <div className="space-y-4">
          <h2 className="font-display text-lg font-medium text-ink">
            {t(lang, 'revertJobConfirmTitle')}
          </h2>
          <p className="text-sm text-muted">{t(lang, 'revertJobConfirmBody')}</p>
          <div className="flex gap-2 justify-end pt-1">
            <Btn variant="secondary" size="sm" onClick={() => setShowRevertModal(false)} disabled={reverting}>
              {t(lang, 'cancel')}
            </Btn>
            <Btn variant="primary" size="sm" onClick={handleRevertComplete} disabled={reverting}>
              {reverting ? t(lang, 'loading') : t(lang, 'revertJob')}
            </Btn>
          </div>
        </div>
      </Modal>

      <Modal isOpen={showDesignCompleteModal} onClose={() => setShowDesignCompleteModal(false)}>
        <div className="space-y-4">
          <h2 className="font-display text-lg font-medium text-ink">
            {t(lang, 'designCompleteConfirmTitle')}
          </h2>
          <p className="text-sm text-muted">{t(lang, 'designCompleteConfirmBody')}</p>
          <div className="flex gap-2 justify-end pt-1">
            <Btn variant="secondary" size="sm" onClick={() => setShowDesignCompleteModal(false)} disabled={designCompleteSubmitting}>
              {t(lang, 'cancel')}
            </Btn>
            <Btn variant="primary" size="sm" onClick={handleDesignCompleteOverride} disabled={designCompleteSubmitting}>
              {designCompleteSubmitting ? t(lang, 'loading') : t(lang, 'confirm')}
            </Btn>
          </div>
        </div>
      </Modal>

      <Modal isOpen={showDesignReopenModal} onClose={() => setShowDesignReopenModal(false)}>
        <div className="space-y-4">
          <h2 className="font-display text-lg font-medium text-ink">
            {t(lang, 'designReopenConfirmTitle')}
          </h2>
          <p className="text-sm text-muted">{t(lang, 'designReopenConfirmBody')}</p>
          <div className="flex gap-2 justify-end pt-1">
            <Btn variant="secondary" size="sm" onClick={() => setShowDesignReopenModal(false)} disabled={designReopening}>
              {t(lang, 'cancel')}
            </Btn>
            <Btn variant="primary" size="sm" onClick={handleDesignReopen} disabled={designReopening}>
              {designReopening ? t(lang, 'loading') : t(lang, 'designReopenBtn')}
            </Btn>
          </div>
        </div>
      </Modal>

      <Modal isOpen={showDeleteModal} onClose={() => setShowDeleteModal(false)}>
        <div className="space-y-4">
          <h2 className="font-display text-lg font-medium text-ink">
            {t(lang, 'deleteJobConfirmTitle')}
          </h2>
          <p className="text-sm text-muted">{t(lang, 'deleteJobConfirmBody').replace('{date}', binDate ?? '…')}</p>
          <div className="flex gap-2 justify-end pt-1">
            <Btn variant="secondary" size="sm" onClick={() => setShowDeleteModal(false)} disabled={deleting}>
              {t(lang, 'cancel')}
            </Btn>
            <Btn variant="primary" size="sm" onClick={handleDelete} disabled={deleting}>
              {deleting ? t(lang, 'loading') : t(lang, 'deleteJob')}
            </Btn>
          </div>
        </div>
      </Modal>

      {briefNudgeModal}

      {/* Same-save due-date conflict (Task 14 addendum §1). Dismiss (X /
          backdrop) resolves via Modal's onClose — routed to "use shifted",
          the safe default per Nic ("if no, automatic wins"). */}
      <Modal isOpen={!!dueConflictPrompt} onClose={() => settleDueConflict(false)}>
        <div className="space-y-4">
          <h2 className="font-display text-lg font-medium text-ink">
            {t(lang, 'dueConflictTitle')}
          </h2>
          <p className="text-sm text-muted">
            {dueConflictPrompt && t(lang, 'dueConflictBody')
              .replace('{typed}', fmtConflictDate(dueConflictPrompt.typed))
              .replace('{shifted}', fmtConflictDate(dueConflictPrompt.shifted))}
          </p>
          <div className="flex gap-2 justify-end pt-1">
            <Btn variant="secondary" size="sm" onClick={() => settleDueConflict(false)}>
              {t(lang, 'dueConflictShift')}
            </Btn>
            <Btn variant="primary" size="sm" onClick={() => settleDueConflict(true)}>
              {t(lang, 'dueConflictKeep')}
            </Btn>
          </div>
        </div>
      </Modal>

    </div>
  )
}
