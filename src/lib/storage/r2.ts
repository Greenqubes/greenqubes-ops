import {
  S3Client, PutObjectCommand, GetObjectCommand, CopyObjectCommand, DeleteObjectCommand, ListObjectsV2Command,
  CreateMultipartUploadCommand, UploadPartCommand, ListPartsCommand, CompleteMultipartUploadCommand, AbortMultipartUploadCommand,
} from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { randomUUID } from 'crypto'
import type { FileKind } from '@/lib/supabase/types'
import { logApiUsage } from '@/lib/supabase/queries/admin'

const r2 = new S3Client({
  region: 'auto',
  endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId:     process.env.R2_ACCESS_KEY_ID!,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
  },
})

const BUCKET = process.env.R2_BUCKET_NAME!

const KIND_FOLDER: Record<FileKind, string> = {
  photo:                   'photos',
  completion:              'completion',
  voice:                   'voice',
  do:                      'do',
  attachment:              'attachments',
  url_link:                'links',
  production_instructions: 'production-instructions',
  external_verification:   'external-verification',
  design_brief:            'design-briefs',
}

// `folder` is the job's readable r2_folder slug (new jobs) or the bare job id
// (jobs created before migration 0042 — never renamed).
export function generateKey(folder: string, kind: FileKind, originalName: string): string {
  const ext  = originalName.includes('.') ? originalName.split('.').pop() : undefined
  const name = ext ? `${randomUUID()}.${ext}` : randomUUID()
  return `jobs/${folder}/${KIND_FOLDER[kind]}/${name}`
}

// The upload gate lives in ./upload-rules — pure, and tested standalone
// (this file builds an S3 client at module load, which a test can't).
// Re-exported here so existing callers keep importing from '@/lib/storage/r2'.
export { isImageKind, validateContentType, checkUpload, MAX_UPLOAD_BYTES } from './upload-rules'
import { MAX_UPLOAD_BYTES } from './upload-rules'
import { newJobScratchPrefix } from './new-job-attachments'
import { contentDisposition } from './content-disposition'

export async function getUploadUrlForKind(
  folder: string,
  kind: FileKind,
  filename: string,
  contentType: string,
): Promise<{ url: string; key: string }> {
  const key = generateKey(folder, kind, filename)
  const url = await getSignedUrl(
    r2,
    new PutObjectCommand({ Bucket: BUCKET, Key: key, ContentType: contentType }),
    { expiresIn: 300 },
  )
  void logApiUsage({ service: 'r2', endpoint: 'put', estimated_cost: 0 })
  return { url, key }
}

// `download` asks the browser to save the file instead of showing it.
export async function getDownloadUrl(key: string, filename?: string, download?: boolean): Promise<string> {
  const name = filename || (download ? key.split('/').pop() : undefined)
  const url = await getSignedUrl(
    r2,
    new GetObjectCommand({
      Bucket: BUCKET,
      Key:    key,
      ...(name ? { ResponseContentDisposition: contentDisposition(name, download ? 'attachment' : 'inline') } : {}),
    }),
    { expiresIn: 3600 },
  )
  void logApiUsage({ service: 'r2', endpoint: 'get', estimated_cost: 0 })
  return url
}

// Server-side R2→R2 object copy (no download/re-upload). CopySource must be
// percent-encoded per path segment — folder slugs may contain Unicode
// (Chinese project titles).
export async function copyObject(sourceKey: string, destKey: string): Promise<void> {
  await r2.send(new CopyObjectCommand({
    Bucket:     BUCKET,
    CopySource: [BUCKET, ...sourceKey.split('/')].map(encodeURIComponent).join('/'),
    Key:        destKey,
  }))
  void logApiUsage({ service: 'r2', endpoint: 'copy', estimated_cost: 0 })
}

// R2 delete is idempotent — deleting a missing key succeeds silently.
export async function deleteObject(key: string): Promise<void> {
  await r2.send(new DeleteObjectCommand({ Bucket: BUCKET, Key: key }))
  void logApiUsage({ service: 'r2', endpoint: 'delete', estimated_cost: 0 })
}

// ── Assistant chat scratch files (Phase 3) ──────────────────────────────────
// Scratch objects live under asst-chat/{userId}/ — they are never `files`
// rows and never belong to a job until create_pending_job copies them.

export async function getScratchUploadUrl(
  userId: string,
  filename: string,
  contentType: string,
): Promise<{ url: string; key: string }> {
  const ext = filename.includes('.') ? filename.split('.').pop() : undefined
  const key = `asst-chat/${userId}/${randomUUID()}${ext ? `.${ext}` : ''}`
  const url = await getSignedUrl(
    r2,
    new PutObjectCommand({ Bucket: BUCKET, Key: key, ContentType: contentType }),
    { expiresIn: 300 },
  )
  void logApiUsage({ service: 'r2', endpoint: 'put', estimated_cost: 0 })
  return { url, key }
}

// Fetch an object's bytes as base64 for a model content block. Returns null
// when the object is missing (e.g. cleaned up by the 30-day scratch cron),
// empty, or larger than maxBytes — callers substitute a text note.
export async function getObjectBase64(key: string, maxBytes: number): Promise<string | null> {
  try {
    const res   = await r2.send(new GetObjectCommand({ Bucket: BUCKET, Key: key }))
    const bytes = await res.Body?.transformToByteArray()
    if (!bytes || bytes.byteLength === 0 || bytes.byteLength > maxBytes) return null
    void logApiUsage({ service: 'r2', endpoint: 'get', estimated_cost: 0 })
    return Buffer.from(bytes).toString('base64')
  } catch {
    return null
  }
}

// Full (paginated) listing under a prefix — used by the clean-up crons and by
// Admin → Storage, which passes no prefix to size the whole bucket.
// shortcut: Admin → Storage lists the whole bucket per page open, cache the totals if this gets slow
export async function listObjects(prefix = ''): Promise<{ key: string; size: number; lastModified: Date | null }[]> {
  const out: { key: string; size: number; lastModified: Date | null }[] = []
  let token: string | undefined
  do {
    const res = await r2.send(new ListObjectsV2Command({
      Bucket: BUCKET, Prefix: prefix, ContinuationToken: token,
    }))
    for (const o of res.Contents ?? []) {
      if (o.Key) out.push({ key: o.Key, size: o.Size ?? 0, lastModified: o.LastModified ?? null })
    }
    token = res.IsTruncated ? res.NextContinuationToken : undefined
  } while (token)
  void logApiUsage({ service: 'r2', endpoint: 'list', estimated_cost: 0 })
  return out
}

// ── Assistant project files (Phase 4) ───────────────────────────────────────
// Project objects live under asst-projects/{userId}/{projectId}/ — tracked in
// asst_project_files rows, never `files` rows. The 30-day scratch-cleanup cron
// only sweeps asst-chat/, so project files are permanent until removed.

export async function getProjectUploadUrl(
  userId: string,
  projectId: string,
  filename: string,
  contentType: string,
): Promise<{ url: string; key: string }> {
  const ext = filename.includes('.') ? filename.split('.').pop() : undefined
  const key = `asst-projects/${userId}/${projectId}/${randomUUID()}${ext ? `.${ext}` : ''}`
  const url = await getSignedUrl(
    r2,
    new PutObjectCommand({ Bucket: BUCKET, Key: key, ContentType: contentType }),
    { expiresIn: 300 },
  )
  void logApiUsage({ service: 'r2', endpoint: 'put', estimated_cost: 0 })
  return { url, key }
}

export async function getBugScreenshotUploadUrl(
  filename: string,
  contentType: string,
): Promise<{ url: string; key: string }> {
  const ext = filename.includes('.') ? filename.split('.').pop() : 'jpg'
  const key = `bug-reports/${randomUUID()}.${ext}`
  const url = await getSignedUrl(
    r2,
    new PutObjectCommand({ Bucket: BUCKET, Key: key, ContentType: contentType }),
    { expiresIn: 300 },
  )
  void logApiUsage({ service: 'r2', endpoint: 'put', estimated_cost: 0 })
  return { url, key }
}

/**
 * Signed PUT for a file attached on the New Job form, before the job exists
 * (Nic, 2026-09-15). Lands in the person's own holding area; copied onto the
 * job when it is created, and swept by the cleanup cron if it never is.
 */
export function generateNewJobKey(userId: string, filename: string): string {
  const ext = filename.includes('.') ? filename.split('.').pop() : undefined
  return `${newJobScratchPrefix(userId)}${randomUUID()}${ext ? `.${ext}` : ''}`
}

export async function getNewJobUploadUrl(
  userId: string,
  filename: string,
  contentType: string,
): Promise<{ url: string; key: string }> {
  const key = generateNewJobKey(userId, filename)
  const url = await getSignedUrl(
    r2,
    new PutObjectCommand({ Bucket: BUCKET, Key: key, ContentType: contentType }),
    { expiresIn: 300 },
  )
  void logApiUsage({ service: 'r2', endpoint: 'put', estimated_cost: 0 })
  return { url, key }
}

// ── Chunked (multipart) upload: files over 50 MB go up in pieces (Nic, 2026-12-03) ──
// The route that calls these decides who may; nothing here checks access.

export class UploadTooLargeError extends Error {}

export async function createMultipart(key: string, contentType: string): Promise<string> {
  const res = await r2.send(new CreateMultipartUploadCommand({ Bucket: BUCKET, Key: key, ContentType: contentType }))
  if (!res.UploadId) throw new Error('storage gave no upload id')
  void logApiUsage({ service: 'r2', endpoint: 'multipart-create', estimated_cost: 0 })
  return res.UploadId
}

// One link per piece, asked for just before it is sent, so a slow upload
// never meets an expired link.
export async function signPart(key: string, uploadId: string, partNumber: number): Promise<string> {
  return getSignedUrl(
    r2,
    new UploadPartCommand({ Bucket: BUCKET, Key: key, UploadId: uploadId, PartNumber: partNumber }),
    { expiresIn: 3600 },
  )
}

// Joins the pieces. The pieces are read back from storage here (ListParts),
// so the browser never has to read an ETag, and their REAL sizes are added up:
// the size the browser declared at the start is not trusted. Over the limit,
// the upload is discarded and nothing is stored.
export async function completeMultipart(key: string, uploadId: string): Promise<{ bytes: number }> {
  const parts: { ETag: string; PartNumber: number }[] = []
  let bytes = 0
  let marker: string | undefined
  do {
    const res = await r2.send(new ListPartsCommand({ Bucket: BUCKET, Key: key, UploadId: uploadId, PartNumberMarker: marker }))
    for (const p of res.Parts ?? []) {
      if (!p.ETag || !p.PartNumber) continue
      parts.push({ ETag: p.ETag, PartNumber: p.PartNumber })
      bytes += p.Size ?? 0
    }
    marker = res.IsTruncated ? res.NextPartNumberMarker : undefined
  } while (marker)
  if (parts.length === 0) throw new Error('no pieces were uploaded')
  if (bytes > MAX_UPLOAD_BYTES) {
    await abortMultipart(key, uploadId)
    throw new UploadTooLargeError('File too large — the limit is 5 GB.')
  }
  await r2.send(new CompleteMultipartUploadCommand({
    Bucket: BUCKET, Key: key, UploadId: uploadId, MultipartUpload: { Parts: parts },
  }))
  void logApiUsage({ service: 'r2', endpoint: 'multipart-complete', estimated_cost: 0 })
  return { bytes }
}

export async function abortMultipart(key: string, uploadId: string): Promise<void> {
  await r2.send(new AbortMultipartUploadCommand({ Bucket: BUCKET, Key: key, UploadId: uploadId }))
  void logApiUsage({ service: 'r2', endpoint: 'multipart-abort', estimated_cost: 0 })
}
