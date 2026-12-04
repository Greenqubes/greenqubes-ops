// What may be uploaded, and how big. Pure and dependency-free so it can be
// tested standalone — r2.ts builds an S3 client at module load, which a test
// has no business doing.
//
// History worth keeping (Nic, 2026-09-14): completion photos rejected video
// even though the file picker offered video files and the file list already
// had a video icon ready to draw. The UI was built for video; only this gate
// was never updated. The upload failed with a bare 400 that the page turned
// into "Save failed — try again", so the real reason never reached anyone.

import type { FileKind } from '@/lib/supabase/types'

/** 5 GB per file, every type (Nic, 2026-12-03). Was 100MB and video only;
 *  the limit moved when files over 50 MB began uploading in retried pieces. */
export const MAX_UPLOAD_BYTES = 5 * 1024 ** 3
/** Above this a file goes up in pieces; at or under it, in one. */
export const MULTIPART_THRESHOLD_BYTES = 50 * 1024 ** 2
export const PART_BYTES = 10 * 1024 ** 2
/** The most pieces one upload may have: 5 GB in 10 MB pieces. */
export const MAX_PARTS = MAX_UPLOAD_BYTES / PART_BYTES

/** The kinds a job-file upload may name (the upload routes check against it). */
export const UPLOAD_KINDS = new Set<FileKind>(['photo', 'completion', 'voice', 'do', 'attachment', 'production_instructions', 'design_brief'])

export function planParts(bytes: number): { multipart: boolean; partCount: number } {
  const multipart = bytes > MULTIPART_THRESHOLD_BYTES
  return { multipart, partCount: multipart ? Math.ceil(bytes / PART_BYTES) : 1 }
}

/** Kinds that hold a picture of the work. `completion` also takes video. */
export function isImageKind(kind: FileKind): boolean {
  return kind === 'photo' || kind === 'completion'
}

export function isVideoType(contentType: string): boolean {
  return contentType.startsWith('video/')
}

/** photo → image only · completion → image or video · voice → audio ·
 *  everything else (do, attachment, production_instructions, …) → anything. */
export function validateContentType(kind: FileKind, contentType: string): boolean {
  if (kind === 'completion') return contentType.startsWith('image/') || isVideoType(contentType)
  if (isImageKind(kind))     return contentType.startsWith('image/')
  if (kind === 'voice')      return contentType.startsWith('audio/')
  return true
}

export type UploadCheck =
  | { ok: true }
  | { ok: false; reason: 'type' }
  | { ok: false; reason: 'size'; limitBytes: number }

/**
 * The whole gate in one call. `bytes` is optional because the server only
 * learns the real size when the object lands; the browser checks it up front
 * so nobody uploads for two minutes before being told no.
 */
export function checkUpload(kind: FileKind, contentType: string, bytes?: number): UploadCheck {
  if (!validateContentType(kind, contentType)) return { ok: false, reason: 'type' }
  if (bytes !== undefined && bytes > MAX_UPLOAD_BYTES) {
    return { ok: false, reason: 'size', limitBytes: MAX_UPLOAD_BYTES }
  }
  return { ok: true }
}
