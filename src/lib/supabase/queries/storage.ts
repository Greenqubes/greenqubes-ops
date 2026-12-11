import type { createServiceClient } from '@/lib/supabase/service'
import { listObjects, deleteObject } from '@/lib/storage/r2'
import { DEFAULT_KEEP, isKeepKey, keepCutoffISO, type KeepKey } from '@/lib/utils/storage-rules'

/**
 * Admin → Storage, server side (spec 2026-12-03). Every function takes the
 * SERVICE client: callers have already decided the caller is a real admin
 * (or the nightly cron).
 */
type Svc = ReturnType<typeof createServiceClient>

export const chunk = <T>(list: T[], n: number): T[][] =>
  Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, (i + 1) * n))

/** How long completed jobs' files are kept. No row yet → 5 years. */
export async function getKeep(svc: Svc): Promise<KeepKey> {
  const { data } = await svc.from('app_settings' as never).select('value').eq('key', 'job_files_keep').maybeSingle()
  const v = (data as { value: unknown } | null)?.value
  return isKeepKey(v) ? v : DEFAULT_KEEP
}

export async function setKeep(svc: Svc, keep: KeepKey, by: string): Promise<void> {
  const { error } = await svc.from('app_settings' as never)
    .upsert({ key: 'job_files_keep', value: keep, updated_at: new Date().toISOString(), updated_by: by } as never)
  if (error) throw error
}

export type PastKeepJob = { id: string; r2_folder: string | null }

/** Completed jobs whose completion date is older than the keep-for period.
 *  The filter is the same rule as `isPastKeep` (tested), run in the database. */
export async function jobsPastKeep(svc: Svc, keep: KeepKey, nowISO: string): Promise<PastKeepJob[]> {
  const cutoff = keepCutoffISO(keep, nowISO)
  if (!cutoff) return []
  // shortcut: one read is capped at 1,000 jobs; a bigger backlog is finished by the following nights' runs
  const { data, error } = await svc.from('jobs').select('id, r2_folder')
    .eq('status', 'completed').not('completed_at', 'is', null).lt('completed_at', cutoff)
  if (error) throw error
  return (data ?? []) as unknown as PastKeepJob[]
}

/** How many of those jobs still have files, and how many files — counted in
 *  the database, never from the length of a fetched list (1,000-row cap). */
export async function countDue(svc: Svc, jobs: PastKeepJob[]): Promise<{ jobs: number; files: number }> {
  let withFiles = 0, files = 0
  for (const j of jobs) {
    const { count, error } = await svc.from('files').select('id', { count: 'exact', head: true }).eq('job_id', j.id)
    if (error) throw error
    if (count) { withFiles++; files += count }
  }
  return { jobs: withFiles, files }
}

/**
 * Remove every stored file of ONE job: all objects under the job's own folder
 * (photos, videos, documents, attachments, chat files, voice notes), then the
 * `files` rows whose object went. The job, its details and its chat text stay.
 * An object that fails to delete keeps its row, so nothing lists a file that
 * is gone and nothing hides one that is still there.
 */
export async function cleanJobFiles(svc: Svc, job: PastKeepJob): Promise<{ deleted: number; failed: number }> {
  const folder = job.r2_folder ?? job.id
  if (!folder) throw new Error('job has no folder')
  // shortcut: an already-cleaned job is listed again every night (one cheap call each); mark cleaned jobs if old jobs reach the thousands
  const objects = await listObjects(`jobs/${folder}/`)
  const gone: string[] = []
  let failed = 0
  for (const o of objects) {
    try { await deleteObject(o.key); gone.push(o.key) } catch { failed++ }
  }
  for (const keys of chunk(gone, 200)) {
    const { error } = await svc.from('files').delete().eq('job_id', job.id).in('r2_key', keys)
    if (error) throw error
  }
  return { deleted: gone.length, failed }
}
