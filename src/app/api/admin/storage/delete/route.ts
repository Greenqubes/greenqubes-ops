import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { guardAdmin } from '@/lib/auth/guard-admin'
import { deleteObject } from '@/lib/storage/r2'
import { adminMayDelete } from '@/lib/utils/storage-rules'

// Admin → Storage: delete ticked heavy files for good (object + row). An
// admin override of the job form's own delete rules, except that the last
// completion file of a completed job is still refused. One answer per file,
// so the page can say exactly which did not go and why.
export async function POST(req: NextRequest) {
  const adminId = await guardAdmin()
  if (!adminId) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const { fileIds } = await req.json().catch(() => ({})) as { fileIds?: unknown }
  if (!Array.isArray(fileIds) || fileIds.length === 0 || fileIds.length > 200 || fileIds.some(i => typeof i !== 'string')) {
    return NextResponse.json({ error: 'fileIds: 1 to 200 ids' }, { status: 400 })
  }
  const svc = createServiceClient()
  const results: { fileId: string; ok: boolean; reason?: string }[] = []

  for (const fileId of fileIds as string[]) {
    const fail = (reason: string) => results.push({ fileId, ok: false, reason })
    try {
      const { data: row } = await svc.from('files').select('id, name, r2_key, kind, job_id').eq('id', fileId)
        .maybeSingle() as { data: { id: string; name: string | null; r2_key: string; kind: string; job_id: string | null } | null }
      if (!row || !row.job_id) { fail('not found'); continue }
      const { data: job } = await svc.from('jobs').select('status').eq('id', row.job_id)
        .maybeSingle() as { data: { status: string } | null }
      // Counted fresh for every file, so a batch cannot remove a job's last one.
      const { count } = await svc.from('files').select('id', { count: 'exact', head: true })
        .eq('job_id', row.job_id).eq('kind', 'completion').neq('id', row.id)
      if (!adminMayDelete({ fileKind: row.kind, jobStatus: job?.status ?? null, otherCompletionFiles: count ?? 0 })) {
        fail('last completion photo of a completed job'); continue
      }
      await deleteObject(row.r2_key)
      const { data: gone, error } = await svc.from('files').delete().eq('id', row.id).select('id')
      if (error || !gone?.length) { fail(error?.message ?? 'the record could not be removed'); continue }
      await svc.from('events').insert({
        kind: 'storage_file_deleted', actor_id: adminId, target_id: row.job_id, target_table: 'jobs',
        payload: { fileId: row.id, name: row.name, r2_key: row.r2_key, fileKind: row.kind }, visibility: [],
      } as never)
      results.push({ fileId, ok: true })
    } catch (e) {
      fail(e instanceof Error ? e.message : 'failed')
    }
  }
  return NextResponse.json({ results })
}
