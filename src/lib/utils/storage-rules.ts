// Rules for Admin → Storage (Nic, 2026-12-03). Pure, tested standalone.

/** A file over this is "heavy" and listed on the Storage page. */
export const HEAVY_BYTES = 50 * 1024 ** 2

export type StorageType = 'video' | 'photo' | 'document' | 'other'

const ENDINGS: Record<Exclude<StorageType, 'other'>, string[]> = {
  video:    ['mp4', 'mov', 'm4v', 'webm', 'avi', 'mkv', '3gp'],
  photo:    ['jpg', 'jpeg', 'png', 'heic', 'heif', 'webp', 'gif'],
  document: ['pdf', 'ai', 'psd', 'eps', 'svg', 'tif', 'tiff', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'zip', 'rar', '7z', 'dwg', 'dxf', 'cdr', 'indd'],
}

/** By file ending, from a file name or a storage key. */
export function storageTypeOf(nameOrKey: string): StorageType {
  const last = nameOrKey.split('/').pop() ?? ''
  const ext = last.includes('.') ? last.split('.').pop()!.toLowerCase() : ''
  for (const type of ['video', 'photo', 'document'] as const) if (ENDINGS[type].includes(ext)) return type
  return 'other'
}

export function summarise(objects: { key: string; size: number }[]): { totalBytes: number; byType: Record<StorageType, number> } {
  const byType: Record<StorageType, number> = { video: 0, photo: 0, document: 0, other: 0 }
  let totalBytes = 0
  for (const o of objects) { byType[storageTypeOf(o.key)] += o.size; totalBytes += o.size }
  return { totalBytes, byType }
}

// How long a completed job's files are kept. Stored in app_settings as
// `job_files_keep`.
export const KEEP_OPTIONS = ['1y', '2y', '3y', '5y', '7y', '10y', 'never'] as const
export type KeepKey = typeof KEEP_OPTIONS[number]
export const DEFAULT_KEEP: KeepKey = '5y'
export function isKeepKey(v: unknown): v is KeepKey {
  return typeof v === 'string' && (KEEP_OPTIONS as readonly string[]).includes(v)
}

/**
 * Whether the nightly clean-up may remove this job's files. Only a COMPLETED
 * job with a completion date older than the keep-for period — a job that is
 * not completed, or has no completion date, is never cleaned, and `never`
 * cleans nothing. The Storage page's "would remove" line uses this same rule.
 */
export function isPastKeep(job: { status: string; completed_at: string | null }, keep: KeepKey, nowISO: string): boolean {
  const cutoff = keepCutoffISO(keep, nowISO)
  if (!cutoff || job.status !== 'completed' || !job.completed_at) return false
  return new Date(job.completed_at).getTime() < new Date(cutoff).getTime()
}

/** Jobs completed before this moment are past the keep-for period; null = Never. */
export function keepCutoffISO(keep: KeepKey, nowISO: string): string | null {
  if (keep === 'never') return null
  const cutoff = new Date(nowISO)
  cutoff.setUTCFullYear(cutoff.getUTCFullYear() - parseInt(keep, 10))
  return cutoff.toISOString()
}

/** Admin may delete any file from the Storage page except the last
 *  completion file of a completed job (the proof the job was done). */
export function adminMayDelete(f: { fileKind: string; jobStatus: string | null; otherCompletionFiles: number }): boolean {
  return !(f.fileKind === 'completion' && f.jobStatus === 'completed' && f.otherCompletionFiles === 0)
}

/** '640 MB', '1.2 GB'. */
export function formatBytes(n: number): string {
  return n >= 1024 ** 3 ? `${(n / 1024 ** 3).toFixed(1)} GB` : `${Math.round(n / 1024 ** 2)} MB`
}
