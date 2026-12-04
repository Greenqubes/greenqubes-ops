import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getEffectiveRole } from '@/lib/utils/role-override'
import { shouldNotifyOnPush } from '@/lib/utils/job-form-rules'
import { arrangeClearPatch, blocksPush, parseArrangeState } from '@/lib/utils/arrange-rules'
import { getSchedulers, getJobNotifData } from '@/lib/supabase/queries/notifications'
import { sendTelegram } from '@/lib/telegram/bot'
import { tplNewJobCreated } from '@/lib/telegram/templates'
import { notifyDesignersAssigned } from '@/lib/telegram/notify-design-assigned'
import { stageOf } from '@/lib/utils/job-stage'
import { designerChoiceMade } from '@/lib/utils/design-brief-rules'
import type { Role } from '@/lib/supabase/types'

const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? 'https://greenqubes-ops.vercel.app'

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: jobId } = await params

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  type ProfileRow = { id: string; name: string; role: Role }
  const { data: profile } = await supabase
    .from('users')
    .select('id, name, role')
    .eq('auth_id', user.id)
    .maybeSingle() as { data: ProfileRow | null; error: unknown }

  if (!profile) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const effectiveRole = await getEffectiveRole(profile.role)
  if (!['sales', 'scheduler', 'coordinator', 'admin'].includes(effectiveRole)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const body = await req.json().catch(() => ({}))
  const newDate: string | undefined = typeof body.date === 'string' ? body.date : undefined

  // Quiet push — admin only, and decided HERE from the real role, never from
  // the flag alone (Nic, 2026-09-15). The client can ask; only the server may
  // agree. `profile.role` and not getEffectiveRole: that never returns 'admin',
  // so an admin previewing as another role is still an admin, and a genuine
  // sales user can never become one by sending an extra field.
  const notify = shouldNotifyOnPush({
    realRole:        profile.role,
    silentRequested: body.silent === true,
  })

  // A completed job is never pushed back onto the schedule (Nic, 2026-09-07):
  // reopening is the Revert button's job (/revert-complete), which restores the
  // FCFS rank too. Without this guard the button reported success on a finished
  // job and Telegrammed every scheduler about a push that never happened.
  type StatusRow = {
    status: string; date: string | null; arrange_state: string | null
    no_designer: boolean; job_designers: Array<{ user_id: string }>
  }
  const { data: current } = await supabase
    .from('jobs')
    .select('status, date, arrange_state, no_designer, job_designers(user_id)')
    .eq('id', jobId)
    .maybeSingle() as { data: StatusRow | null; error: unknown }
  if (!current) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  if (current.status === 'completed') {
    return NextResponse.json({ error: 'job_completed' }, { status: 409 })
  }
  // While a To arrange offer is with the client, pushing would skip the
  // client's answer — Client OK or a withdraw first (spec 2026-11-04). The
  // page hides the button; this catches a stale tab that does not.
  if (blocksPush(parseArrangeState(current.arrange_state))) {
    return NextResponse.json({ error: 'offer_with_client' }, { status: 409 })
  }
  // Nothing goes on the schedule without a designer or None — from Drafts or
  // from Ongoing, so a job moved back and pushed again is asked too (Nic, 2026-12-04).
  if (!designerChoiceMade(current.job_designers.length, current.no_designer)) {
    return NextResponse.json({ error: 'designer_choice' }, { status: 422 })
  }
  // A Ongoing job may have no date; the schedule needs one (spec 2026-10-09).
  // The DB check constraint would refuse it anyway — this gives a clear reason.
  if (!newDate && !current.date) {
    return NextResponse.json({ error: 'date_required' }, { status: 422 })
  }

  // Workflow V2: no approval step — sales pushes directly onto the schedule.
  // A push also ends any To arrange round trip, in the same update (migration
  // 0068 refuses an arrange_state on a scheduled job) — this is how the
  // scheduler finishes a job the client agreed but whose crew clashed.
  const patch: Record<string, unknown> = { status: 'scheduled', ...arrangeClearPatch() }
  if (newDate) patch.date = newDate

  // .select('id') so an UPDATE that RLS filters out cannot pass as success:
  // PostgREST returns 204 with no rows and NO error, so the bare
  // .throwOnError() that used to be here reported ok, wrote nothing, and still
  // fired the scheduler Telegrams below. Same trap as 0055/0056 fixed on the
  // client side.
  const { data: updated } = await supabase
    .from('jobs')
    .update(patch as never)
    .eq('id', jobId)
    .select('id')
    .throwOnError()
  if (!updated || updated.length === 0) {
    return NextResponse.json({ error: 'not_permitted' }, { status: 403 })
  }

  // Designers picked while it was a Draft were never told (Nic, 2026-11-24).
  // Not part of the quiet push — that only spares the schedulers.
  if (stageOf(current.status) === 'draft') await notifyDesignersAssigned(jobId, profile.name)

  // The job IS on the schedule either way — a quiet push only skips the
  // message, so there is nothing left to do once the row is updated.
  if (!notify) return NextResponse.json({ ok: true, notified: false })

  // Fetch after update so date reflects any change
  const job = await getJobNotifData(jobId)
  if (!job) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const message = tplNewJobCreated({
    projectTitle: job.project_title,
    jobClient:    job.client,
    pocName:      job.client_poc_name,
    pocPhone:     job.client_poc_phone,
    jobDate:      job.date,
    timeStart:    job.time_start,
    timeEnd:      job.time_end,
    location:     job.location,
    salesName:    profile.name,
    jobUrl:       `${APP_URL}/jobs/${jobId}`,
  })

  const schedulers = await getSchedulers()
  await Promise.all(
    schedulers
      .filter(s => s.telegram_chat_id)
      .map(s => sendTelegram(s.telegram_chat_id!, message)),
  )

  return NextResponse.json({ ok: true, notified: true })
}
