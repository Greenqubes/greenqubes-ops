'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Loader2, Share2 } from 'lucide-react'
import { t, type LangCode } from '@/lib/i18n'
import { useToast } from '@/components/Toast'
import { shareVerdict } from '@/lib/utils/share-rules'
import { fetchFileBlob } from './useSignedUrls'

class TooBig extends Error {}

/**
 * Share Gallery photos and videos straight to another app through the phone's
 * own share sheet (Nic, 2026-12-03). The files are fetched first, behind a
 * dark overlay that blocks the app, with Cancel. Nothing is saved to the phone.
 * `canShare` is false wherever the device cannot share files (most PCs).
 */
export function useShare(lang: LangCode): {
  canShare: boolean
  share: (items: { r2Key: string; name: string }[]) => void
  overlay: ReactNode
} {
  const { error: showError } = useToast()
  // Decided after mount: the server render has no navigator.
  const [canShare, setCanShare] = useState(false)
  useEffect(() => {
    try {
      setCanShare(typeof navigator.share === 'function'
        && !!navigator.canShare?.({ files: [new File([''], 'a.jpg', { type: 'image/jpeg' })] }))
    } catch { /* stays false */ }
  }, [])

  // null = closed. `ready` = files in hand, waiting for a second tap.
  const [state, setState] = useState<{ ready: File[] | null } | null>(null)
  const abort = useRef<AbortController | null>(null)

  async function hand(files: File[], fromTap: boolean) {
    try {
      await navigator.share({ files })
      setState(null)
    } catch (e) {
      const name = e instanceof Error ? e.name : ''
      // iOS drops the original tap while the file loads: ask for one more.
      if (name === 'NotAllowedError' && !fromTap) { setState({ ready: files }); return }
      setState(null)
      // AbortError = the person closed the share sheet; not a failure.
      if (name !== 'AbortError') showError(t(lang, 'shareFailed').replace('{reason}', e instanceof Error ? e.message : ''))
    }
  }

  function share(items: { r2Key: string; name: string }[]) {
    if (items.length === 0 || state) return
    const ac = new AbortController()
    abort.current = ac
    setState({ ready: null })
    void (async () => {
      try {
        const files: File[] = []
        let total = 0
        for (const it of items) {
          const blob = await fetchFileBlob(it.r2Key, it.name, ac.signal, bytes => {
            if (shareVerdict(bytes, total) === 'too-big') throw new TooBig()
          })
          if (shareVerdict(blob.size, total) === 'too-big') throw new TooBig()
          total += blob.size
          files.push(new File([blob], it.name, { type: blob.type }))
        }
        if (ac.signal.aborted) return
        await hand(files, false)
      } catch (e) {
        if (e instanceof TooBig) { ac.abort(); setState(null); showError(t(lang, 'shareTooBig')); return }
        if (ac.signal.aborted) return // Cancel already closed the overlay
        setState(null)
        showError(t(lang, 'shareFailed').replace('{reason}', e instanceof Error ? e.message : ''))
      }
    })()
  }

  function cancel() {
    abort.current?.abort()
    setState(null)
  }

  // Above the viewer (85) and the bottom nav, below the toasts (100).
  const overlay = state && typeof document !== 'undefined' ? createPortal(
    <div role="dialog" aria-modal="true" aria-live="polite"
      className="fixed inset-0 z-[90] flex flex-col items-center justify-center gap-4 bg-black/60 px-6 text-white">
      {state.ready ? (
        <button type="button" onClick={() => void hand(state.ready!, true)}
          className="flex min-h-[52px] items-center gap-2 rounded-xl bg-white px-6 text-base font-semibold text-black">
          <Share2 size={20} /> {t(lang, 'shareNow')}
        </button>
      ) : (
        <>
          <Loader2 size={36} className="animate-spin" />
          <p className="text-base font-semibold">{t(lang, 'sharePreparing')}</p>
        </>
      )}
      <button type="button" onClick={cancel}
        className="min-h-[44px] rounded-xl border border-white/60 px-6 text-sm font-semibold text-white">
        {t(lang, 'shareCancel')}
      </button>
    </div>,
    document.body,
  ) : null

  return { canShare, share, overlay }
}
