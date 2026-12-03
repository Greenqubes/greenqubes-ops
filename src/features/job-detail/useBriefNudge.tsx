'use client'

import { useRef, useState } from 'react'
import { Modal } from '@/components/Modal'
import { Btn } from '@/components/Btn'
import { t, type LangCode } from '@/lib/i18n'
import { briefNudgeNeeded } from '@/lib/utils/design-brief-rules'

/**
 * The soft design-brief check both job forms share (Nic, 2026-11-24): a save
 * that adds a designer with no brief asks first, and "Save anyway" always
 * goes through. `confirmBrief` resolves true = carry on with the save.
 */
export function useBriefNudge(lang: LangCode) {
  const [open, setOpen] = useState(false)
  const resolveRef = useRef<((go: boolean) => void) | null>(null)

  const confirmBrief = (input: Parameters<typeof briefNudgeNeeded>[0]): Promise<boolean> => {
    if (!briefNudgeNeeded(input)) return Promise.resolve(true)
    return new Promise<boolean>(resolve => { resolveRef.current = resolve; setOpen(true) })
  }
  const settle = (go: boolean) => {
    resolveRef.current?.(go)
    resolveRef.current = null
    setOpen(false)
  }

  // Dismiss (X / backdrop) = "Write brief": nothing is saved.
  const briefNudgeModal = (
    <Modal isOpen={open} onClose={() => settle(false)}>
      <div className="space-y-4">
        <h2 className="font-display text-lg font-medium text-ink">{t(lang, 'briefNudgeTitle')}</h2>
        <p className="text-sm text-muted">{t(lang, 'briefNudgeBody')}</p>
        <div className="flex gap-2 justify-end pt-1">
          <Btn variant="secondary" size="sm" onClick={() => settle(false)}>{t(lang, 'briefNudgeWrite')}</Btn>
          <Btn variant="primary" size="sm" onClick={() => settle(true)}>{t(lang, 'briefNudgeSave')}</Btn>
        </div>
      </div>
    </Modal>
  )

  return { confirmBrief, briefNudgeModal }
}
