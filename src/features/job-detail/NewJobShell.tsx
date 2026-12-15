'use client'

import { useState, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { useForm, Controller } from 'react-hook-form'
import { createClient } from '@/lib/supabase/client'
import { t } from '@/lib/i18n'
import { useToast } from '@/components/Toast'
import { Card } from '@/components/Card'
import { Field } from '@/components/Field'
import { SuggestField } from '@/components/SuggestField'
import { SearchableSelect } from '@/components/SearchableSelect'
import { CoreSection } from './CoreSection'
import { InstallerGrid } from './InstallerGrid'
import { SubInstallerBucket } from './SubInstallerBucket'
import { useTranslateText } from './useTranslateText'
import { DesignBriefSection } from './DesignBriefSection'
import { useBriefNudge } from './useBriefNudge'
import { NewJobAttachments, discardPendingUploads, type PendingAttachment } from './NewJobAttachments'
import { DEFAULT_BUCKET_NAMES } from '@/lib/storage/new-job-attachments'
import { JobFormLayout } from './JobFormLayout'
import { CollapseCard } from './CollapseCard'
import { useRequiredFields } from './useRequiredFields'
import { useUnsavedWork } from '@/features/app-version/unsaved-work'
import { Lock, ArrowLeft } from 'lucide-react'
import Link from 'next/link'
import type { FormValues } from './JobDetailShell'
import type { InstallerUser } from '@/lib/supabase/queries/jobs'
import type { LangCode } from '@/lib/i18n'
import type { SelectOption } from '@/components/SearchableSelect'
import { CompanyBar } from '@/components/CompanyBar'
import { MultiUserSelect } from '@/components/MultiUserSelect'
import { Modal } from '@/components/Modal'
import { Btn } from '@/components/Btn'
import { ClashResolutionModal } from '@/features/approvals/ClashResolutionModal'
import type { ClashesResponse } from '@/app/api/jobs/[id]/clashes/route'
import { onLeaveIds, type LeaveRecord } from '@/lib/utils/leave-overlap'
import { awayIdsFor, type AwayTrip } from '@/lib/utils/away-overlap'
import type { Role } from '@/lib/supabase/types'
import type { Stage } from '@/lib/utils/job-stage'
import { newJobPlan } from '@/lib/utils/job-stage-rules'
import { toDbDate } from '@/lib/utils/job-form-rules'
import { designerChoiceMade } from '@/lib/utils/design-brief-rules'

interface Props {
  userId:          string
  userName:        string
  lang:            LangCode
  salesPocOptions:     SelectOption[]
  allInstallers:       InstallerUser[]
  /** Support crew pool — everyone who is not a driver (getSupportUsers). */
  supportUsers:        InstallerUser[]
  /** Every leave row (ids + dates), filtered client-side against the form. */
  leaves?:             LeaveRecord[]
  /** Every away trip — filtered client-side against the form, like leave. */
  awayTrips?:          AwayTrip[]
  role:                Role
  /** Real role, not the preview-aware one — gates the quiet push. */
  isAdmin?:            boolean
  coordinatorOptions?: Array<{ id: string; label: string }>
  designerOptions?:    Array<{ id: string; label: string }>
}

export function NewJobShell({ userId, lang, salesPocOptions, allInstallers, supportUsers, leaves = [], awayTrips = [], role, isAdmin = false, coordinatorOptions = [], designerOptions = [] }: Props) {
  const router = useRouter()
  const { error: showError, success: showSuccess } = useToast()
  const [saving,                setSaving]               = useState(false)
  const [selectedIds,           setSelectedIds]          = useState<string[]>([])
  // Support crew at creation (Nic, 2026-09-28) — it used to exist only on the
  // edit form, so crew could only be added after saving and reopening.
  const [selectedSubIds,        setSelectedSubIds]       = useState<string[]>([])
  const [showAllDrivers,        setShowAllDrivers]       = useState(false)
  const [selectedCoordIds,      setSelectedCoordIds]     = useState<string[]>([])
  const [selectedDesignerIds,   setSelectedDesignerIds]  = useState<string[]>([])
  // "None" tile (Nic, 2026-12-04): this job needs no designer.
  const [noDesigner,            setNoDesigner]           = useState(false)
  // Design brief card (Task 6).
  // Brief text, and a picked due date (with dueManual, per handleDueDate
  // below), all ride into the create payload; dueManual is only ever true
  // once the user has actually touched the date field, so an untouched due
  // date rides in as null/false exactly as if the fields were omitted.
  const [briefText,             setBriefText]            = useState('')
  const [dueDate,                setDueDate]             = useState<string | null>(null)
  const [dueManual,              setDueManual]           = useState(false)
  const handleDueDate = (v: string | null) => { setDueDate(v); setDueManual(true) }
  const { confirmBrief, briefNudgeModal } = useBriefNudge(lang)
  const [showPushedModal,       setShowPushedModal]      = useState(false)
  const [clashData,             setClashData]            = useState<ClashesResponse | null>(null)
  const [pushJobId,             setPushJobId]            = useState<string | null>(null)
  const [pushSilent,            setPushSilent]           = useState(false)
  // Files uploaded to the holding area before the job exists; copied onto it
  // the moment it is created (Nic, 2026-09-15).
  const [pendingFiles,          setPendingFiles]         = useState<PendingAttachment[]>([])
  // Bumped when Push to Schedule is refused: switches the phone to the Details
  // tab and opens the Job Details card if it was folded away on PC.
  const [revealDetails,         setRevealDetails]        = useState(0)
  const { missingFields, checkForStage } = useRequiredFields(
    () => setRevealDetails(n => n + 1),
  )

  const today = new Date().toISOString().split('T')[0]

  // Sales AND coordinator pick installers as tentative suggestions (yellow);
  // only scheduler/admin creating a job assign them formally (green). Smoke
  // feedback edit 8 (Nic explicit, 2026-08-27): coordinator loses formal
  // installer assignment everywhere, including here at job creation.
  const suggestMode = role === 'sales' || role === 'coordinator'
  // Picked non-drivers stay listed after the toggle is switched back.
  const driverPool = [...allInstallers, ...supportUsers.filter(u => showAllDrivers || selectedIds.includes(u.id))]

  // Designers picker: editable for sales/scheduler/coordinator/admin,
  // read-only chips for designer/production — matches the edit form's
  // canEditCore gate on the Team card (JobDetailShell).
  const canEditDesigners = (['sales', 'scheduler', 'coordinator', 'admin'] as Role[]).includes(role)

  const { register, control, watch, setValue, formState: { errors, isDirty } } = useForm<FormValues>({
    defaultValues: {
      project_title:           '',
      date:                    today,
      date_end:                '',
      time_start:              '',
      time_end:                '',
      client:                  '',
      location:                '',
      description:             '',
      client_poc_name:         '',
      client_poc_phone:        '',
      production_ready:        false,
      do_issued:               false,
      punctuality:             'strict',
      production_instructions: '',
      notes:                   '',
      sheet_note:              '',
      quote_amount:            '',
      supplier_cost:           '',
      margin_notes:            '',
      // A scheduler enters jobs for sales, so theirs starts empty and has to
      // be picked (Nic, 2026-12-10). A plain admin arrives as 'scheduler'.
      sales_poc_id:            role === 'scheduler' ? '' : userId,
      lat:                     null,
      lng:                     null,
    },
  })

  // A part-written new job is the worst thing a post-deploy refresh could
  // take, since nothing has been saved anywhere yet — anything typed, briefed
  // or picked holds the refresh back to a tappable bar (Nic, 2026-09-10).
  useUnsavedWork('new-job',
    isDirty || saving || briefText.trim().length > 0 ||
    selectedIds.length > 0 || selectedSubIds.length > 0 ||
    selectedCoordIds.length > 0 || selectedDesignerIds.length > 0 || noDesigner ||
    pendingFiles.length > 0,
  )

  const instructionsTranslate = useTranslateText(watch('production_instructions') ?? '', lang)
  const notesTranslate        = useTranslateText(watch('notes') ?? '', lang)

  // Who is away for the dates currently in the form — recomputed as the user
  // picks them, so the flag is right before the job even exists.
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
  // Away on work — re-evaluated as the date/time fields move, like leave.
  const awaySet = useMemo(
    () => awayIdsFor(awayTrips, watchedDate, watchedDateEnd || null, watchedStart || null, watchedEnd || null),
    [awayTrips, watchedDate, watchedDateEnd, watchedStart, watchedEnd],
  )

  // silent: admin-only quiet push — the schedulers are not Telegrammed.
  // Held in state as well as passed, because a clash sends the user through
  // the modal and the push that follows must stay just as quiet.
  async function saveJob(mode: 'draft' | 'ongoing' | 'push_to_schedule', silent = false) {
    if (mode === 'push_to_schedule') setPushSilent(silent)
    const values = watch()

    // Required fields are enforced here and only here: a Draft needs nothing,
    // Save as Ongoing needs five (no date), Push needs all six (Nic,
    // 2026-09-10 / spec 2026-10-09). This form calls saveJob directly rather
    // than through handleSubmit, so react-hook-form's own rules never run —
    // that is why an empty New Job form used to push straight through.
    const target: Stage = mode === 'push_to_schedule' ? 'scheduled' : mode
    if (!checkForStage(target, values)) {
      showError(t(lang, target === 'ongoing' ? 'requiredFieldsMissingOngoing' : 'requiredFieldsMissing'))
      return
    }
    // Past Drafts a job needs a designer or None (Nic, 2026-12-04).
    if (target !== 'draft' && !designerChoiceMade(selectedDesignerIds.length, noDesigner)) {
      showError(t(lang, 'designerChoiceNeeded'))
      return
    }
    // Designers may be picked at every stage (Nic, 2026-11-24); with no
    // brief written the form asks first, and can always be told to carry on.
    if (!(await confirmBrief({ selectedDesignerIds, savedDesignerIds: [], briefText }))) return
    // A Ongoing job takes no confirmed crew — only suggestions — so no
    // installer can ever see it. Push and Draft keep the role's usual rule.
    const plan = newJobPlan(mode, suggestMode)
    const crewAsSuggestion = plan.crewAsSuggestion

    setSaving(true)
    const supabase = createClient()
    try {
      const { data: job, error: insertError } = await (supabase
        .from('jobs')
        .insert({
          // Save as Ongoing writes the office-visible stage; Draft and Push
          // insert a private Draft (raw 'pending' — see job-stage.ts), and the
          // submit route flips a push to scheduled and notifies schedulers.
          status: plan.status,
          sales_poc_id:            values.sales_poc_id || null,
          project_title:           values.project_title || null,
          date:                    toDbDate(values.date),
          date_end:                values.date_end || null,
          time_start:              values.time_start || null,
          time_end:                values.time_end || null,
          client:                  values.client,
          location:                values.location,
          lat:                     values.lat,
          lng:                     values.lng,
          description:             values.description || null,
          client_poc_name:         values.client_poc_name || null,
          client_poc_phone:        values.client_poc_phone || null,
          production_ready:        values.production_ready,
          do_issued:               values.do_issued,
          punctuality:             values.punctuality,
          production_instructions: values.production_instructions || null,
          notes:                   values.notes || null,
          sheet_note:              values.sheet_note || null,
          design_brief:            briefText || null,
          design_due_date:         dueDate,
          design_due_manual:       dueManual,
          visibility:              ['role:sales', 'role:scheduler'],
        } as never)
        .select('id')
        .single() as unknown as Promise<{ data: { id: string } | null; error: Error | null }>)

      if (insertError || !job) throw insertError

      // Create default attachment buckets. Names come from the shared list so
      // the form's picker, this insert and the attach route cannot drift —
      // a mismatch would file an upload into no visible bucket.
      await supabase.from('attachment_buckets').insert(
        DEFAULT_BUCKET_NAMES.map((name, position) => ({ job_id: job.id, name, position })) as never,
      )

      // Move anything uploaded before the job existed onto it. After the
      // buckets, because they are where the files land.
      //
      // The result is CHECKED. This call used to be `.catch(() => {})` with no
      // look at the response, so when it failed on 2026-09-15 the job saved,
      // the files did not, and nothing anywhere said so — the exact silent-
      // failure trap this codebase keeps relearning. The file is still safe in
      // the holding area either way, so the message says to re-attach rather
      // than implying the file is lost.
      if (pendingFiles.length > 0) {
        try {
          const res = await fetch(`/api/jobs/${job.id}/attach-pending-files`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ files: pendingFiles }),
          })
          const data = await res.json().catch(() => ({})) as {
            attached?: number; skipped?: number; error?: string
          }
          if (!res.ok || (data.skipped ?? 0) > 0 || (data.attached ?? 0) < pendingFiles.length) {
            showError(
              data.error
                ? `${t(lang, 'attachmentsNotSaved')} (${data.error})`
                : t(lang, 'attachmentsNotSaved'),
            )
          }
        } catch {
          showError(t(lang, 'attachmentsNotSaved'))
        }
      }

      // Insert selected installers — suggestions for sales, formal otherwise
      if (selectedIds.length > 0) {
        await supabase.from('job_assignees').insert(
          selectedIds.map(uid => ({
            job_id:        job.id,
            user_id:       uid,
            is_suggestion: crewAsSuggestion,
            suggested_by:  crewAsSuggestion ? userId : null,
          })) as never,
        )
      }

      // Support crew — same suggestion/formal rule as drivers, flagged as sub
      // rows. Like the drivers above, no Telegram at creation; the 6pm
      // summary tells crew about tomorrow's work.
      // Checked but NOT thrown: the job already exists, and landing in the
      // catch below would leave the person on this form, one tap from saving
      // a duplicate. Say so and carry on — crew can be re-added on the job page.
      if (selectedSubIds.length > 0) {
        const { error: crewError } = await supabase.from('job_assignees').insert(
          selectedSubIds.map(uid => ({
            job_id:           job.id,
            user_id:          uid,
            is_suggestion:    crewAsSuggestion,
            suggested_by:     crewAsSuggestion ? userId : null,
            is_sub_installer: true,
          })) as never,
        )
        if (crewError) showError(t(lang, 'supportCrewNotSaved'))
      }

      // Insert selected coordinators
      if (selectedCoordIds.length > 0) {
        await supabase.from('job_coordinators').insert(
          selectedCoordIds.map(uid => ({ job_id: job.id, user_id: uid })) as never,
        )
        await fetch(`/api/jobs/${job.id}/notify-assigned`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ installerIds: [], coordinatorIds: selectedCoordIds }),
        })
      }

      // Attach selected designers (or None) — the route notifies each one
      // (bell + Telegram) unless the job is a Draft, where the pick is
      // silent. A push inserts a Draft: /submit needs the choice already on
      // it, and tells the designers itself when the job leaves Drafts.
      await attachDesigners(job.id)

      // Push onto the schedule — but first check for installer
      // double-bookings, exactly like the edit form does.
      if (mode === 'push_to_schedule') {
        const clashRes = await fetch(`/api/jobs/${job.id}/clashes`)
        if (!clashRes.ok) {
          showError(t(lang, 'saveError'))
          router.push(`/jobs/${job.id}`)
          return
        }
        const clash: ClashesResponse = await clashRes.json()
        if (clash.clashes.length > 0 || clash.softClashes.length > 0 || clash.travelWarnings.length > 0 || clash.leaveClashes.length > 0 || (clash.awayClashes ?? []).length > 0) {
          // Hold the push and let the user resolve the clash. The job is
          // already saved as pending, so nothing is lost if they cancel.
          setPushJobId(job.id)
          setClashData(clash)
          setSaving(false)
          return
        }

        // No clashes — push straight through. Sets status to scheduled and
        // notifies all schedulers to assign installers.
        const res = await fetch(`/api/jobs/${job.id}/submit`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(silent ? { silent: true } : {}),
        })
        if (!res.ok) {
          // Job was created but stayed pending — surface the failure and
          // land on the edit form so the user can retry the push there.
          showError(t(lang, 'saveError'))
          router.push(`/jobs/${job.id}`)
          return
        }
        setShowPushedModal(true)
        return
      }

      router.push(`/jobs/${job.id}`)
    } catch {
      showError(t(lang, 'saveError'))
      setSaving(false)
    }
  }

  // Designers, checked: a refused or failed call is reported, never dropped.
  async function attachDesigners(jobId: string): Promise<void> {
    if (selectedDesignerIds.length === 0 && !noDesigner) return
    try {
      const res = await fetch(`/api/jobs/${jobId}/designers`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userIds: selectedDesignerIds, none: noDesigner }),
      })
      if (!res.ok) showError(t(lang, 'designersNotSaved'))
    } catch {
      showError(t(lang, 'designersNotSaved'))
    }
  }

  // Resolve a clash from the modal: apply any installer substitutions /
  // time changes to the already-created job, then push it through.
  async function handleSendToScheduler(
    replacements: Record<string, string | 'keep'>,
    timeStart: string,
    timeEnd: string,
  ) {
    if (!pushJobId) return
    const supabase = createClient()
    try {
      for (const [oldId, newId] of Object.entries(replacements)) {
        if (newId === 'keep') continue
        await supabase.from('job_assignees').delete().eq('job_id', pushJobId).eq('user_id', oldId)
        await supabase.from('job_assignees').insert({
          job_id: pushJobId, user_id: newId,
          is_suggestion: suggestMode, suggested_by: suggestMode ? userId : null,
        } as never)
      }
      const curStart = (watch('time_start') ?? '').slice(0, 5)
      const curEnd   = (watch('time_end')   ?? '').slice(0, 5)
      if (timeStart !== curStart || timeEnd !== curEnd) {
        await supabase.from('jobs')
          .update({ time_start: timeStart || null, time_end: timeEnd || null } as never)
          .eq('id', pushJobId)
      }
      // Carries the quiet-push choice through the clash modal: resolving a
      // clash must not turn a silent push into a noisy one.
      const res = await fetch(`/api/jobs/${pushJobId}/submit`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(pushSilent ? { silent: true } : {}),
      })
      if (!res.ok) throw new Error()
      setClashData(null)
      setShowPushedModal(true)
    } catch {
      showError(t(lang, 'saveError'))
    }
  }

  // Clash modal "Notify Scheduler" — the job is already saved as pending; flag
  // the schedulers and leave it for them to resolve.
  async function handleNotifyClash(clashNames: string[]) {
    if (!pushJobId) return
    try {
      const res = await fetch(`/api/jobs/${pushJobId}/notify-clash`, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ clashNames }),
      })
      if (!res.ok) throw new Error()
      setClashData(null)
      showSuccess('Scheduler notified — job kept as a draft')
      router.push('/schedule')
    } catch {
      showError(t(lang, 'saveError'))
    }
  }

  return (
    <div className="min-h-screen bg-bg pb-28">
      <CompanyBar lang={lang} />

      {/* Back + title — same container width as the columns */}
      <div className="max-w-2xl lg:max-w-6xl mx-auto px-4 pt-5 pb-1">
        <div className="flex items-center gap-3">
          <Link href="/schedule" className="text-ink2 hover:text-ink shrink-0">
            <ArrowLeft size={18} />
          </Link>
          <h1 className="font-display text-xl font-semibold text-ink">{t(lang, 'newJob')}</h1>
        </div>
      </div>

      <JobFormLayout
        lang={lang}
        /* Files is no longer locked: attachments upload to a holding area
           before the job exists (Nic, 2026-09-15). Chat still needs a job. */
        lockedTabs={['chat', 'gallery']}
        jumpToDetails={revealDetails}
        details={
          <div className="flex flex-col gap-4">
            <div data-tour="job-details">
              <CollapseCard title={t(lang, 'jobDetails')} storageKey="gq-jobcard-details" openSignal={revealDetails}>
                <CoreSection
                  bare
                  beforeFlags={
                    <>
                    {/* Person-in-Charge + coordinators sit between Punctuality and the
                        Production ready / DO issued row (Nic, 2026-12-10). */}
                    <div className="space-y-4">
                      <div data-required-field="sales_poc_id">
                        <Field label="Person-in-Charge" error={missingFields.includes('sales_poc_id') && !watch('sales_poc_id') ? t(lang, 'requiredField') : undefined}>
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
                                disabled={false}
                              />
                            )}
                          />
                        </Field>
                      </div>
                      <Field label="Sub POC / Coordinators">
                        <MultiUserSelect
                          options={coordinatorOptions}
                          value={selectedCoordIds}
                          onChange={setSelectedCoordIds}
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
                  readOnly={false}
                  lang={lang}
                  role={role}
                  missingFields={missingFields}
                  /* On a NEW job the person filling the form is its
                     Person-in-Charge by default (sales_poc_id defaults to
                     them), so sales may tick the production flags here. */
                  isSalesPoc={watch('sales_poc_id') === userId}
                />
              </CollapseCard>
            </div>

            {/* Production — instructions now, photos/DO after the job is saved */}
            <CollapseCard title={t(lang, 'productionReadyInstructions')} storageKey="gq-jobcard-production">
              <div className="space-y-3">
                <div>
                <SuggestField
                  label={t(lang, 'productionInstructions')}
                  value={watch('production_instructions')}
                  onAccept={s => setValue('production_instructions', s, { shouldDirty: true })}
                  field="Production Instructions"
                  extraAction={instructionsTranslate.button}
                >
                  <textarea
                    {...register('production_instructions')}
                    rows={2}
                    className="w-full rounded-lg border border-line bg-paper px-3 py-2 text-sm text-ink placeholder:text-muted focus:outline-none focus:ring-2 focus:border-terracotta focus:ring-terracotta/20 transition-colors duration-150 resize-none"
                  />
                </SuggestField>
                {instructionsTranslate.panel}
                </div>
                <div className="flex items-center gap-2 text-muted text-xs">
                  <Lock size={12} />
                  Save the job first to add production photos and DO.
                </div>
              </div>
            </CollapseCard>
          </div>
        }
        team={
          <div className="flex flex-col gap-4">
          {/* Design brief leads the Team group (Nic, 2026-09-15) — on a phone
              that is the Team tab, above Team. Open at every stage (Nic,
              2026-11-24); only its attachments wait for the job to exist. */}
          <DesignBriefSection
            jobId={null}
            lang={lang}
            readOnly={false}
            canManage={canEditDesigners}
            userId={userId}
            briefText={briefText}
            onBriefText={setBriefText}
            dueDate={dueDate}
            dueManual={dueManual}
            onDueDate={handleDueDate}
            files={[]}
            designerOptions={designerOptions}
            selectedDesignerIds={selectedDesignerIds}
            onToggleDesigner={id => {
              setNoDesigner(false)
              setSelectedDesignerIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id])
            }}
            noDesigner={noDesigner}
            onToggleNoDesigner={() => { setNoDesigner(v => !v); setSelectedDesignerIds([]) }}
          />
          <CollapseCard title={t(lang, 'tabTeam')} storageKey="gq-jobcard-team" bodyClassName="p-0">
            <div className="p-4">
              <SuggestField
                label={t(lang, 'notes')}
                value={watch('notes')}
                onAccept={s => setValue('notes', s, { shouldDirty: true })}
                field="Notes"
                extraAction={notesTranslate.button}
              >
                <textarea
                  {...register('notes')}
                  rows={2}
                  className="w-full rounded-lg border border-line bg-paper px-3 py-2 text-sm text-ink placeholder:text-muted focus:outline-none focus:ring-2 focus:border-terracotta focus:ring-terracotta/20 transition-colors duration-150 resize-none"
                />
              </SuggestField>
              {notesTranslate.panel}
            </div>

            {/* Drivers — same sub-section framing as the edit page (Nic,
                2026-09-07); everyone else is picked in Support crew. */}
            <div className="border-t border-line px-4 pt-3 pb-4">
              <div className="flex items-center justify-between mb-3">
                <p className="text-[13px] font-semibold uppercase tracking-wide text-muted">Drivers</p>
                {/* The scheduler may make anyone a driver for one job (Nic, 2026-12-07). */}
                {!suggestMode && (
                  <button type="button" onClick={() => setShowAllDrivers(v => !v)} className="text-xs font-medium text-brand-green hover:underline">
                    {showAllDrivers ? 'Drivers only' : 'Show everyone'}
                  </button>
                )}
              </div>
              {driverPool.length === 0 ? (
                <p className="text-sm text-muted">No drivers found.</p>
              ) : (
                <InstallerGrid
                  installers={driverPool}
                  lang={lang}
                  stateOf={id => selectedIds.includes(id) ? (suggestMode ? 'suggested' : 'assigned') : 'none'}
                  onToggle={id => {
                    // One row per person per job: picking someone as a driver
                    // takes them out of Support crew (same rule as the edit form).
                    setSelectedSubIds(prev => prev.filter(x => x !== id))
                    setSelectedIds(prev =>
                      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
                    )
                  }}
                  noteOf={id => (suggestMode && selectedIds.includes(id)) ? 'Suggested' : null}
                  onLeaveOf={id => onLeaveSet.has(id)}
                  awayOf={id => awaySet.has(id)}
                />
              )}
            </div>

            {/* Support crew — same bucket and role filter as the edit form.
                Drivers already picked above are left out of this pool. */}
            <SubInstallerBucket
              lang={lang}
              installers={[...allInstallers, ...supportUsers].filter(i => !selectedIds.includes(i.id))}
              keepIds={new Set(selectedSubIds)}
              subCount={selectedSubIds.length}
              stateOf={id => selectedSubIds.includes(id) ? (suggestMode ? 'suggested' : 'assigned') : 'none'}
              onToggle={id => setSelectedSubIds(prev =>
                prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
              )}
              noteOf={id => (suggestMode && selectedSubIds.includes(id)) ? 'Suggested' : null}
              onLeaveOf={id => onLeaveSet.has(id)}
              awayOf={id => awaySet.has(id)}
              onClear={() => setSelectedSubIds([])}
              defaultOpen={false}
              canEdit
            />

            {/* The scheduler's note for the Google jobsheet (Nic, 2026-12-15). */}
            {(isAdmin || role === 'scheduler' || role === 'admin') && (
            <div className="border-t border-line p-4">
              <Field label={t(lang, 'sheetNote')}>
                <textarea
                  {...register('sheet_note')}
                  rows={2}
                  maxLength={200}
                  className="w-full rounded-lg border border-line bg-paper px-3 py-2 text-sm text-ink placeholder:text-muted focus:outline-none focus:ring-2 focus:border-terracotta focus:ring-terracotta/20 transition-colors duration-150 resize-none"
                />
              </Field>
              <p className="text-xs text-muted mt-1">{t(lang, 'sheetNoteHint')}</p>
            </div>
            )}

            {/* Designers grid moved into the Design Brief card, Details tab
                (edit 14, smoke feedback 2026-08-28) — see DesignBriefSection
                below. selectedDesignerIds/setSelectedDesignerIds still live
                here; it still rides into the post-create designers-assign
                call in saveJob above, unchanged. */}
          </CollapseCard>
          </div>
        }
        files={
          /* Attachments now work before the job exists (Nic, 2026-09-15):
             uploads go to the person's own holding area and are copied onto
             the job the moment it is created. */
          <NewJobAttachments lang={lang} files={pendingFiles} onChange={setPendingFiles} />
        }
        chat={
          <Card className="p-5 space-y-3 opacity-60 pointer-events-none select-none">
            <h3 className="text-sm font-medium text-ink">{t(lang, 'jobChatTitle')}</h3>
            <div className="flex items-center justify-center gap-2 py-6 text-muted text-sm">
              <Lock size={14} />
              {t(lang, 'chatDraftMessage')}
            </div>
          </Card>
        }
      />

      {/* ── Action bar (sticky bottom, same chrome as the edit page) ── */}
      <div data-tour="job-actions" className="fixed bottom-0 left-0 right-0 bg-paper border-t border-line px-4 py-3 z-10">
        <div className="max-w-2xl lg:max-w-6xl mx-auto flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              // "Discard the job and they go too" (the note on the card), and
              // it should be true NOW rather than at the next nightly sweep —
              // the person just said they are abandoning this. Fire-and-forget
              // so a slow or failing delete can never trap someone on the
              // form; the cleanup cron still backs it up.
              discardPendingUploads(pendingFiles.map(f => f.key))
              router.back()
            }}
            disabled={saving}
            className="flex items-center justify-center px-3 py-2 rounded-[10px] border border-line bg-paper text-xs font-medium text-ink2 hover:bg-bg disabled:opacity-50 transition-colors"
          >
            Cancel
          </button>
          {/* Draft = private notepad, nothing required. Ongoing = shared with the
              office while the install date is open (spec 2026-10-09). */}
          <button
            type="button"
            onClick={() => saveJob('draft')}
            disabled={saving}
            className="flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-[10px] border border-line bg-paper text-sm font-semibold text-ink2 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {saving ? 'Saving…' : t(lang, 'saveDraftBtn')}
          </button>
          <button
            type="button"
            onClick={() => saveJob('ongoing')}
            disabled={saving}
            className="flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-[10px] border border-amber-400 bg-amber-50 text-sm font-semibold text-amber-800 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {saving ? 'Saving…' : t(lang, 'saveAsOngoingBtn')}
          </button>
          <button
            type="button"
            onClick={() => saveJob('push_to_schedule')}
            disabled={saving}
            className="flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-[10px] bg-terracotta text-white text-sm font-semibold disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {saving ? 'Pushing…' : 'Push to Schedule'}
          </button>
          {/* Quiet push — admin only (Nic, 2026-09-15). Same push, no Telegram
              to the schedulers, for backfilling work the team already knows
              about. Red because it is the one button here that skips telling
              somebody. The server re-checks the real role: this flag is a
              request, never permission. */}
          {isAdmin && (
            <button
              type="button"
              onClick={() => saveJob('push_to_schedule', true)}
              disabled={saving}
              title="Puts the job on the schedule without Telegramming the schedulers"
              className="flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-[10px] border border-bad bg-bad-soft text-sm font-semibold text-bad disabled:opacity-40 disabled:cursor-not-allowed hover:brightness-95 transition-all"
            >
              {saving ? 'Pushing…' : 'Push — no Telegram'}
            </button>
          )}
        </div>
      </div>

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
          onCancel={() => {
            // Job is already saved as pending — drop the user on its edit
            // page so they can adjust the installer or time and retry.
            setClashData(null)
            if (pushJobId) router.push(`/jobs/${pushJobId}`)
          }}
        />
      )}

      {briefNudgeModal}

      <Modal isOpen={showPushedModal} onClose={() => { setShowPushedModal(false); router.push('/schedule') }}>
        <div className="space-y-4 text-center">
          <p className="font-display text-lg font-medium text-ink">Pushed to Schedule!</p>
          <p className="text-sm text-muted">The Scheduler has been notified to assign installers.</p>
          <Btn variant="primary" size="sm" onClick={() => { setShowPushedModal(false); router.push('/schedule') }}>
            OK
          </Btn>
        </div>
      </Modal>
    </div>
  )
}
