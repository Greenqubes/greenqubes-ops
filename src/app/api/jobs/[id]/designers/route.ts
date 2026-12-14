import { NextRequest, NextResponse, after } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { getEffectiveRole } from '@/lib/utils/role-override'
import { setJobDesigners } from '@/lib/supabase/queries/designers'
import { notifyDesignersAssigned } from '@/lib/telegram/notify-design-assigned'
import { scoreDesignJob } from '@/lib/ai/design-score'
import type { Role } from '@/lib/supabase/types'
import { designersToldNow, designersEditable } from '@/lib/utils/job-stage-rules'

// Sales / scheduler / coordinator / admin set the design-team list for a job.
// Diffs against the current job_designers set and notifies only the newly
// added designers — bell + Telegram, unless the job is a Draft (told when it
// leaves Drafts instead). Removed designers get no notification,
// and re-saving an unchanged set (empty diff) sends nothing.
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: jobId } = await params

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  type ProfileRow = { id: string; role: Role; name: string; email: string | null }
  const { data: profile } = await supabase
    .from('users')
    .select('id, role, name, email')
    .eq('auth_id', user.id)
    .maybeSingle() as { data: ProfileRow | null; error: unknown }
  if (!profile) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  // Who's assigning — any role can (R2-T2 edit 4): display name, fall back
  // to email, so the assigned designer sees a real person, not a role.
  const assignerName = profile.name?.trim() || profile.email || 'Someone'

  const effectiveRole = await getEffectiveRole(profile.role)
  if (!['sales', 'scheduler', 'coordinator', 'admin'].includes(effectiveRole)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  // Service client below bypasses RLS — ask the caller's own session first,
  // so a draft they do not share stays out of reach (pending privacy, 0062).
  type JobRow = { status: string; created_by: string | null; sales_poc_id: string | null; job_coordinators: Array<{ user_id: string }> }
  const { data: job } = await supabase.from('jobs')
    .select('status, created_by, sales_poc_id, job_coordinators(user_id)')
    .eq('id', jobId).maybeSingle() as { data: JobRow | null; error: unknown }
  if (!job) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  // The form locks these; the server must too (review fix, 2026-12-07).
  if (!designersEditable({ id: profile.id, role: effectiveRole }, {
    status: job.status, created_by: job.created_by, sales_poc_id: job.sales_poc_id,
    coordinatorIds: job.job_coordinators.map(c => c.user_id),
  })) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const { userIds, none } = await req.json().catch(() => ({})) as { userIds?: string[]; none?: boolean }
  if (!Array.isArray(userIds)) {
    return NextResponse.json({ error: 'userIds required' }, { status: 400 })
  }

  // "None" (0074): this job needs no designer. Never true alongside a
  // designer. Older callers send no flag and leave it as it was.
  if (typeof none === 'boolean') {
    const { error } = await createServiceClient(profile.id).from('jobs')
      .update({ no_designer: none && userIds.length === 0 } as never).eq('id', jobId)
    if (error) return NextResponse.json({ error: 'not_saved' }, { status: 500 })
  }

  const { added } = await setJobDesigners(jobId, userIds, profile.id)

  // On a Draft the pick is silent — the designer cannot see the job yet
  // (0062). They are told when it leaves Drafts (/stage, /submit).
  if (added.length > 0 && designersToldNow(job.status)) {
    await notifyDesignersAssigned(jobId, assignerName, added)
  }

  // Dispatched via after() (review fix, controller ruling): a bare
  // `void scoreDesignJob(...)` can be frozen by the serverless runtime once
  // this handler's response is sent, since nothing is left awaiting it.
  // after() keeps it alive until the callback settles. A freshly assigned
  // designer means there's now someone to score for, even if the brief text
  // itself didn't just change.
  if (added.length > 0) after(() => scoreDesignJob(jobId, 'assign'))

  return NextResponse.json({ ok: true, added })
}
