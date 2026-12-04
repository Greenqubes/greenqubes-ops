'use client'
// The one way a job file's bytes reach storage (Nic, 2026-12-03). Up to 50 MB
// it is a single signed PUT, as before. Above that the file goes up in 10 MB
// pieces, three at a time, each retried by itself — so a dropped connection
// at 90% of a 2 GB file costs one piece, not the whole upload.
//
// It never writes a `files` row: the caller does that once this resolves, so
// a failed or half-finished upload can never appear in a job's file list.
// Every failure throws with the real reason.

import { useSyncExternalStore } from 'react'
import { planParts, PART_BYTES, MAX_UPLOAD_BYTES } from '@/lib/storage/upload-rules'
import { runPool } from '@/lib/utils/run-pool'
import { holdUnsavedWork } from '@/features/app-version/unsaved-work'
import type { FileKind } from '@/lib/supabase/types'

export type UploadTarget = { jobId: string; kind: FileKind } | { newJob: true }

// ── Progress of files going up in pieces, for the one on-screen indicator ──
// (UploadProgress). Kept here, not in each screen: five screens upload, and
// one of them shows nothing at all while it does.
export type UploadInFlight = { id: number; name: string; fraction: number }
let seq = 0
let inFlight: UploadInFlight[] = []
const watchers = new Set<() => void>()
function setInFlight(next: UploadInFlight[]) { inFlight = next; watchers.forEach(w => w()) }
const NONE: UploadInFlight[] = []
export function useUploadsInFlight(): UploadInFlight[] {
  return useSyncExternalStore(
    cb => { watchers.add(cb); return () => { watchers.delete(cb) } },
    () => inFlight,
    () => NONE,
  )
}

async function post<T>(url: string, body: unknown, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal,
  })
  const json = await res.json().catch(() => ({})) as T & { error?: string }
  if (!res.ok) throw new Error(json.error || `${res.status}`)
  return json
}

async function put(url: string, body: Blob, contentType: string | null, signal?: AbortSignal): Promise<void> {
  // fetch only rejects on network failure — an HTTP error must be checked.
  const res = await fetch(url, { method: 'PUT', body, signal, ...(contentType ? { headers: { 'Content-Type': contentType } } : {}) })
  if (!res.ok) throw new Error(`storage ${res.status}`)
}

/** Keeps a phone's screen on: a locked screen freezes the page and stalls
 *  the upload. A refusal or a browser without the feature is ignored. */
function keepAwake(): () => void {
  let lock: WakeLockSentinel | null = null
  let done = false
  const ask = () => {
    if (done || document.visibilityState !== 'visible') return
    navigator.wakeLock?.request('screen').then(l => { if (done) void l.release(); else lock = l }).catch(() => {})
  }
  ask()
  document.addEventListener('visibilitychange', ask) // the lock is dropped when the page is hidden
  return () => {
    done = true
    document.removeEventListener('visibilitychange', ask)
    void lock?.release().catch(() => {})
  }
}

export async function uploadToR2({ target, file, filename, contentType, onProgress, signal }: {
  target: UploadTarget
  file: Blob
  filename: string
  contentType: string
  /** 0..1 — only moves in steps for a file sent in pieces. */
  onProgress?: (fraction: number) => void
  signal?: AbortSignal
}): Promise<{ key: string }> {
  // The auto-refresh after a deploy must not kill an upload in flight.
  // Checked here so every screen that uploads gets it; the server enforces it too.
  if (file.size > MAX_UPLOAD_BYTES) throw new Error('File too large — the limit is 5 GB.')
  const release = holdUnsavedWork(`upload-to-r2:${filename}:${file.size}`)
  try {
    if (!planParts(file.size).multipart) {
      const { url, key } = 'newJob' in target
        ? await post<{ url: string; key: string }>('/api/jobs/new-attachment/upload-url', { filename, contentType, size: file.size }, signal)
        : await post<{ url: string; key: string }>('/api/r2/upload-url', { jobId: target.jobId, kind: target.kind, filename, contentType }, signal)
      await put(url, file, contentType, signal)
      onProgress?.(1)
      return { key }
    }

    const awake = keepAwake()
    const id = ++seq
    setInFlight([...inFlight, { id, name: filename, fraction: 0 }])
    try {
      const { key, uploadId, partCount } = await post<{ key: string; uploadId: string; partCount: number }>(
        '/api/r2/multipart', { action: 'create', target, filename, contentType, bytes: file.size }, signal)
      try {
        let sent = 0
        await runPool(Array.from({ length: partCount }, (_, i) => async () => {
          // A fresh link for every try, so a slow upload never meets an expired one.
          const { url } = await post<{ url: string }>('/api/r2/multipart', { action: 'sign', target, key, uploadId, partNumber: i + 1 }, signal)
          await put(url, file.slice(i * PART_BYTES, (i + 1) * PART_BYTES), null, signal)
          const fraction = ++sent / partCount
          setInFlight(inFlight.map(u => u.id === id ? { ...u, fraction } : u))
          onProgress?.(fraction)
        }), { concurrency: 3, retries: 3, signal })
        await post('/api/r2/multipart', { action: 'complete', target, key, uploadId }, signal)
        return { key }
      } catch (e) {
        // Best effort: discard the pieces already sent. Not on `signal` — it may be the reason we are here.
        void post('/api/r2/multipart', { action: 'abort', target, key, uploadId }).catch(() => {})
        throw e
      }
    } finally {
      awake()
      setInFlight(inFlight.filter(u => u.id !== id))
    }
  } finally {
    release()
  }
}
