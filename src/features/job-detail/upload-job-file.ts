'use client'
// The one way a photo-section or chat file reaches a job from the job form:
// signed URL → R2 PUT → files row. Shared by Attach Files, Scan and job chat
// (since 2026-11-18 — chat used to skip these checks) so all take the same
// checked path.
//
// Every step's failure throws with the real reason. History (Nic, 2026-09-14):
// a refused URL request used to be read straight through as { url, key },
// giving fetch(undefined) and a bare "Save failed"; and fetch only rejects on
// network failure, so an HTTP error on the PUT was ignored and the row written
// anyway — a file in the list that opened to nothing.

import type { createClient } from '@/lib/supabase/client'
import { uploadToR2 } from './upload-to-r2'

export async function uploadJobFile({ supabase, jobId, userId, kind, body, filename, contentType, onProgress }: {
  supabase: ReturnType<typeof createClient>
  jobId: string
  userId: string
  /** `attachment` with no bucket is a chat file. */
  kind: 'production_instructions' | 'do' | 'completion' | 'attachment'
  body: Blob
  filename: string
  contentType: string
  /** 0..1, for a file big enough to go up in pieces. */
  onProgress?: (fraction: number) => void
}): Promise<void> {
  const { key } = await uploadToR2({ target: { jobId, kind }, file: body, filename, contentType, onProgress })

  await supabase.from('files').insert({
    job_id: jobId, kind, r2_key: key, name: filename, uploader_id: userId, visibility: ['public-internal'],
  } as never).throwOnError()
}
