import { createServiceClient } from '@/lib/supabase/service'
import { sendTelegram } from './bot'
import { tplDesignAssigned } from './templates'

const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? 'https://greenqubes-ops.vercel.app'

/**
 * Bell + Telegram "New design job assigned". Best-effort: never throws, the
 * assignment or stage move it follows has already happened.
 *
 * `userIds` omitted = every designer on the job — used when a job leaves
 * Drafts, where designers are picked silently (Nic, 2026-11-24).
 */
export async function notifyDesignersAssigned(
  jobId: string, assignerName: string, userIds?: string[],
): Promise<void> {
  try {
    const svc = createServiceClient()

    let ids = userIds
    if (!ids) {
      const { data } = await svc.from('job_designers').select('user_id')
        .eq('job_id', jobId) as { data: { user_id: string }[] | null; error: unknown }
      ids = (data ?? []).map(r => r.user_id)
    }
    if (ids.length === 0) return

    type JobRow = { project_title: string | null; client: string; date: string }
    const { data: job } = await svc
      .from('jobs')
      .select('project_title, client, date')
      .eq('id', jobId)
      .maybeSingle() as { data: JobRow | null; error: unknown }

    type DesignerContact = { id: string; telegram_chat_id: string | null }
    const { data: designers } = await svc
      .from('users')
      .select('id, telegram_chat_id')
      .in('id', ids)
      .is('deleted_at', null) as { data: DesignerContact[] | null; error: unknown }

    // Body carries a JSON blob (projectTitle/assignedBy/client/installDate)
    // so the drawer can render the assigner + client + install date (R2-T2
    // edit 4); NotificationDrawer falls back to plain text when JSON.parse
    // fails, so older rows still render.
    const projectTitle = job?.project_title ?? 'Untitled job'
    const body = job
      ? JSON.stringify({ projectTitle, assignedBy: assignerName, client: job.client, installDate: job.date })
      : projectTitle

    await svc.from('notifications').insert(ids.map(uid => ({
      user_id: uid,
      type:    'design_assigned',
      job_id:  jobId,
      title:   'New design job assigned',
      body,
    })) as never)

    // Telegram — only designers with a chat id.
    if (job) {
      const msg = tplDesignAssigned({
        projectTitle, client: job.client, date: job.date,
        assignedBy: assignerName, jobUrl: `${APP_URL}/jobs/${jobId}`,
      })
      await Promise.all(
        (designers ?? [])
          .filter(d => d.telegram_chat_id)
          .map(d => sendTelegram(d.telegram_chat_id!, msg)),
      )
    }
  } catch (err) {
    console.error('[notify-design-assigned] failed', jobId, err)
  }
}
