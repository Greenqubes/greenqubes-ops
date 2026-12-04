import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import {
  generateKey, generateNewJobKey, createMultipart, signPart, completeMultipart, abortMultipart, UploadTooLargeError,
} from '@/lib/storage/r2'
import { checkUpload, planParts, MAX_PARTS, UPLOAD_KINDS } from '@/lib/storage/upload-rules'
import { keyInJobFolder } from '@/lib/storage/upload-target'
import { ownsNewJobScratchKey } from '@/lib/storage/new-job-attachments'
import { getEffectiveRole } from '@/lib/utils/role-override'
import type { FileKind, Role } from '@/lib/supabase/types'

// Chunked upload for files over 50 MB (Nic, 2026-12-03): create → sign each
// piece → complete, or abort. A file goes to a job's own folder, or to the
// caller's own new-job holding area.
//
// EVERY action is authorised afresh — the key and upload id arrive in the
// body each time, so a check made only at `create` would let a caller sign,
// join or cancel pieces in a job they cannot see. A job is always looked up
// by its id on the caller's own session (RLS hides jobs they may not see),
// never by folder name.

// Same roles as /api/jobs/new-attachment/upload-url.
const CREATE_ROLES: Role[] = ['sales', 'scheduler', 'coordinator', 'admin']

type Target = { jobId?: string; kind?: string; newJob?: boolean }
type Body = {
  action?: string; target?: Target
  filename?: string; contentType?: string; bytes?: number
  key?: string; uploadId?: string; partNumber?: number
}

const refuse = (error: string, status: number) => NextResponse.json({ error }, { status })

export async function POST(req: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return refuse('Unauthorized', 401)

  const body = await req.json().catch(() => ({})) as Body
  const { action, target } = body
  if (!target || (!target.newJob && !target.jobId)) return refuse('target required', 400)

  // ── Who is asking, and where may they write? ───────────────────────────────
  // `folder` set = a job the caller can see; `ownerId` set = their holding area.
  let folder: string | null = null
  let ownerId: string | null = null
  if (target.newJob) {
    const { data: profile } = await supabase
      .from('users').select('id, role').eq('auth_id', user.id)
      .maybeSingle() as { data: { id: string; role: Role } | null; error: unknown }
    if (!profile) return refuse('Not provisioned', 403)
    if (!CREATE_ROLES.includes(await getEffectiveRole(profile.role))) return refuse('Forbidden', 403)
    ownerId = profile.id
  } else {
    const { data: job } = await supabase
      .from('jobs').select('id, r2_folder').eq('id', target.jobId!)
      .maybeSingle() as { data: { id: string; r2_folder: string | null } | null; error: unknown }
    if (!job) return refuse('Job not found', 404)
    folder = job.r2_folder ?? job.id
  }

  // ── create ─────────────────────────────────────────────────────────────────
  if (action === 'create') {
    const { filename, contentType, bytes } = body
    if (!filename || !contentType || typeof bytes !== 'number' || !(bytes > 0)) {
      return refuse('filename, contentType and bytes are required', 400)
    }
    const kind = (ownerId ? 'attachment' : target.kind) as FileKind
    if (!UPLOAD_KINDS.has(kind)) return refuse(`Invalid kind: ${target.kind}`, 400)
    const check = checkUpload(kind, contentType, bytes)
    if (!check.ok) {
      return refuse(check.reason === 'type' ? 'That file type cannot be uploaded here' : 'File too large — the limit is 5 GB.', 400)
    }
    const key = ownerId ? generateNewJobKey(ownerId, filename) : generateKey(folder!, kind, filename)
    const uploadId = await createMultipart(key, contentType)
    return NextResponse.json({ key, uploadId, partCount: planParts(bytes).partCount })
  }

  // ── sign / complete / abort: the key must be the caller's to touch ────────
  const { key, uploadId } = body
  if (typeof key !== 'string' || typeof uploadId !== 'string' || !key || !uploadId) {
    return refuse('key and uploadId are required', 400)
  }
  const allowed = ownerId ? ownsNewJobScratchKey(ownerId, key) : keyInJobFolder(key, folder!)
  if (!allowed) return refuse('Forbidden', 403)

  if (action === 'sign') {
    const n = body.partNumber
    if (typeof n !== 'number' || !Number.isInteger(n) || n < 1 || n > MAX_PARTS) {
      return refuse(`partNumber must be 1 to ${MAX_PARTS}`, 400)
    }
    return NextResponse.json({ url: await signPart(key, uploadId, n) })
  }

  if (action === 'complete') {
    try {
      await completeMultipart(key, uploadId)
      return NextResponse.json({ ok: true })
    } catch (e) {
      if (e instanceof UploadTooLargeError) return refuse(e.message, 413)
      return refuse(e instanceof Error ? e.message : 'Could not finish the upload', 502)
    }
  }

  if (action === 'abort') {
    try { await abortMultipart(key, uploadId) }
    catch (e) { return refuse(e instanceof Error ? e.message : 'Could not cancel the upload', 502) }
    return NextResponse.json({ ok: true })
  }

  return refuse('Unknown action', 400)
}
