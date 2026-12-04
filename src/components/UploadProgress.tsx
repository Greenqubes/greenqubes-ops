'use client'

import { Loader2 } from 'lucide-react'
import { useUploadsInFlight } from '@/features/job-detail/upload-to-r2'

/**
 * The one on-screen sign that a heavy file is going up in pieces (Nic,
 * 2026-12-03): its name and percent, on whichever screen started it. Small
 * files finish in one go and never show here. Sits above the bottom nav and
 * the job-page overlays, below the toasts; taps pass through it.
 */
export function UploadProgress() {
  const uploads = useUploadsInFlight()
  if (uploads.length === 0) return null
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-24 z-[70] flex flex-col items-center gap-2 px-4">
      {uploads.map(u => {
        const pct = Math.round(u.fraction * 100)
        return (
          <div key={u.id} className="w-full max-w-sm rounded-xl bg-ink px-4 py-3 text-paper shadow-lg">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Loader2 size={15} className="shrink-0 animate-spin" />
              <span className="min-w-0 flex-1 truncate">{u.name}</span>
              <span className="shrink-0">{pct}%</span>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/25">
              <div className="h-full rounded-full bg-white transition-[width]" style={{ width: `${pct}%` }} />
            </div>
          </div>
        )
      })}
    </div>
  )
}
