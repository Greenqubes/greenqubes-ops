'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { t } from '@/lib/i18n'
import type { LangCode } from '@/lib/i18n'
import { historyText, historyWhen, type HistoryRow } from '@/lib/utils/job-history'

const SHOWN = 5

interface Props {
  jobId:      string
  lang:       LangCode
  createdAt:  string
  createdBy?: string | null
  /** Any value that changes after a save, so the list reloads. */
  refreshKey: string
}

// Who changed what on this job (Nic, 2026-12-11): small faint grey text at
// the very bottom of the job page, for every role. Read after mount, so it
// never takes part in the page's first render. RLS (0075) decides the rows.
export function JobHistory({ jobId, lang, createdAt, createdBy, refreshKey }: Props) {
  const [rows, setRows] = useState<Array<HistoryRow & { text: string }>>([])
  const [all, setAll]   = useState(false)

  useEffect(() => {
    let stale = false
    createClient()
      .from('job_history' as never)
      .select('id, at, actor_name, field, old_value, new_value')
      .eq('job_id', jobId)
      .order('at', { ascending: false })
      .limit(300)
      .then(({ data }) => {
        if (stale || !data) return  // a failed read keeps what is on screen
        setRows((data as unknown as HistoryRow[]).flatMap(r => {
          const text = historyText(r)
          return text ? [{ ...r, text }] : []
        }))
      })
    return () => { stale = true }
  }, [jobId, refreshKey])

  const shown = all ? rows : rows.slice(0, SHOWN)
  return (
    <div className="max-w-2xl lg:max-w-6xl mx-auto px-4 pt-6 pb-2 text-[11px] leading-relaxed text-muted opacity-80">
      <p className="font-medium">{t(lang, 'jobHistoryTitle')}</p>
      <ul>
        {shown.map(r => (
          <li key={r.id}>
            {historyWhen(r.at)} · {r.actor_name ?? t(lang, 'jobHistorySystem')} · {r.text}
          </li>
        ))}
        {(all || rows.length <= SHOWN) && (
          <li>
            {historyWhen(createdAt)}{createdBy ? ` · ${createdBy}` : ''} · {t(lang, 'jobHistoryCreated')}
          </li>
        )}
      </ul>
      {rows.length > SHOWN && (
        <button type="button" onClick={() => setAll(v => !v)} className="underline mt-1">
          {all ? t(lang, 'jobHistoryShowLess') : `${t(lang, 'jobHistoryShowAll')} (${rows.length + 1})`}
        </button>
      )}
    </div>
  )
}
