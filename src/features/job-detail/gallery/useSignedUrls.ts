'use client'

import { startDownload } from '@/lib/storage/start-download'
import { useCallback, useEffect, useRef, useState } from 'react'
import { visibleKeysToSign } from '@/lib/utils/gallery'

/**
 * Signed links for the Gallery's tiles and viewer, fetched ONLY for keys a
 * caller says are on screen (spec: no thumbnails exist, so a full-size file
 * loads per tile — never for a whole 100-photo job at once on mobile data).
 * Links come from /api/r2/download-url, which checks the caller may see the
 * job, and are cached per page for 10 minutes (they expire after that).
 */

const TTL_MS = 10 * 60_000
const cache = new Map<string, { url: string; at: number }>()
// One request per key at a time, SHARED: a tile and the viewer asking for the
// same photo both get the link (final review I3 — one used to wait forever).
const inFlight = new Map<string, Promise<string | null>>()

async function signOne(key: string): Promise<string | null> {
  try {
    const res = await fetch('/api/r2/download-url', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key }),
    })
    if (!res.ok) return null
    const { url } = await res.json() as { url?: string }
    return url ?? null
  } catch {
    return null
  }
}

export function useSignedUrls(): { urls: Record<string, string>; sign: (keys: string[]) => void } {
  const [urls, setUrls] = useState<Record<string, string>>({})

  const sign = useCallback((keys: string[]) => {
    const now = Date.now()
    const fresh: Record<string, string> = {}
    const done = new Set<string>()
    for (const k of keys) {
      const hit = cache.get(k)
      if (hit && now - hit.at < TTL_MS) { fresh[k] = hit.url; done.add(k) }
    }
    if (Object.keys(fresh).length) setUrls(u => ({ ...u, ...fresh }))
    for (const k of visibleKeysToSign(keys, done)) {
      let p = inFlight.get(k)
      if (!p) {
        p = signOne(k).then(url => {
          inFlight.delete(k)
          if (url) cache.set(k, { url, at: Date.now() })
          return url
        })
        inFlight.set(k, p)
      }
      void p.then(url => { if (url) setUrls(u => ({ ...u, [k]: url })) })
    }
  }, [])

  return { urls, sign }
}

/** Tells `onVisible` when an element scrolls into view (once). The latest
 *  callback is kept in a ref, so a new function each render doesn't
 *  re-create the observer. */
export function useOnVisible(onVisible: () => void): (el: Element | null) => void {
  const [el, setEl] = useState<Element | null>(null)
  const cb = useRef(onVisible)
  cb.current = onVisible
  useEffect(() => {
    if (!el) return
    const io = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) { cb.current(); io.disconnect() }
    }, { rootMargin: '200px' })
    io.observe(el)
    return () => io.disconnect()
  }, [el])
  return setEl
}

/** Saves the file under its own name, with no new tab. False when it failed. */
export async function downloadFile(key: string, filename: string): Promise<boolean> {
  try { await startDownload(key, filename); return true } catch { return false }
}

/** A stored file's bytes, in memory (batch download, Share). `checkSize` is
 *  told the size the storage reports (null if it doesn't) BEFORE the body is
 *  read, and may throw to stop there. Throws the reason. */
export async function fetchFileBlob(
  key: string, filename: string, signal?: AbortSignal, checkSize?: (bytes: number | null) => void,
): Promise<Blob> {
  const res = await fetch('/api/r2/download-url', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key, filename }), signal,
  })
  if (!res.ok) throw new Error(`${res.status}`)
  const { url } = await res.json() as { url: string }
  const file = await fetch(url, { signal })
  if (!file.ok) throw new Error(`storage ${file.status}`)
  const len = file.headers.get('content-length')
  checkSize?.(len ? Number(len) : null)
  return file.blob()
}

/** For a ticked batch (Nic, 2026-11-18): a batch fetches each file's bytes and saves them as a same-page download
 *  instead (R2 allows browser reads from the app, as the scanner relies on).
 *  The browser may ask once to allow several downloads. Throws the reason. */
export async function saveFileToDevice(key: string, filename: string): Promise<void> {
  const href = URL.createObjectURL(await fetchFileBlob(key, filename))
  try {
    const a = document.createElement('a')
    a.href = href; a.download = filename
    document.body.appendChild(a)
    a.click()
    a.remove()
  } finally {
    // Long enough for the browser to have started writing the file.
    setTimeout(() => URL.revokeObjectURL(href), 60_000)
  }
}
