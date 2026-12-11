'use client'

import { useEffect, useState } from 'react'
import { Trash2 } from 'lucide-react'
import { Card } from '@/components/Card'
import { Btn }  from '@/components/Btn'
import { Modal } from '@/components/Modal'
import { useToast } from '@/components/Toast'
import { formatBytes, storageTypeOf, type KeepKey, type StorageType } from '@/lib/utils/storage-rules'

type Heavy = { fileId: string; name: string; bytes: number; jobId: string; jobTitle: string | null; uploadedAt: string; deletable: boolean }
type StorageData = {
  totalBytes: number
  byType: Record<StorageType, number>
  heavy: Heavy[]
  keep: KeepKey
  options: KeepKey[]
  due: { jobs: number; files: number }
}

const TYPES: { key: StorageType; label: string; color: string }[] = [
  { key: 'video',    label: 'Videos',    color: 'var(--blue)' },
  { key: 'photo',    label: 'Photos',    color: 'var(--terracotta)' },
  { key: 'document', label: 'Documents', color: 'var(--amber)' },
  { key: 'other',    label: 'Other',     color: 'var(--muted)' },
]
const TYPE_LABEL: Record<StorageType, string> = { video: 'Video', photo: 'Photo', document: 'Document', other: 'Other' }

const keepLabel = (k: KeepKey) => k === 'never' ? 'Never delete' : k === '1y' ? '1 year' : `${parseInt(k, 10)} years`

/** "3 Nov 2026" in Singapore time — English always (hard rule). */
function dayLabel(ts: string): string {
  const d = new Date(new Date(ts).getTime() + 8 * 3_600_000)
  const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
  return `${d.getUTCDate()} ${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}`
}

// Admin → Storage (Nic, 2026-12-03): how much is stored and by what, the
// heavy files, and how long completed jobs' files are kept. On a phone-width
// screen the page is VIEW ONLY (Nic, 2026-12-04): deleting and changing the
// keep-for period are done on a PC. English only, like the rest of Admin.
export function StorageTab() {
  const { success: showSuccess, error: showError } = useToast()
  const [data, setData]       = useState<StorageData | null>(null)
  const [error, setError]     = useState<string | null>(null)
  const [picked, setPicked]   = useState<Set<string>>(new Set())
  const [reasons, setReasons] = useState<Record<string, string>>({})
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy]       = useState(false)
  const [pendingKeep, setPendingKeep] = useState<KeepKey | null>(null)

  async function load() {
    const res = await fetch('/api/admin/storage')
    if (!res.ok) { setError('Could not load storage'); return }
    setData(await res.json())
  }
  useEffect(() => { void load() }, [])

  if (!data) return <p className="text-sm text-muted">{error ?? 'Adding up storage…'}</p>

  const deletable = data.heavy.filter(h => h.deletable)
  const chosen = deletable.filter(h => picked.has(h.fileId))
  const chosenBytes = chosen.reduce((n, h) => n + h.bytes, 0)
  const allPicked = deletable.length > 0 && chosen.length === deletable.length
  const toggle = (id: string) => setPicked(s => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })

  async function deleteChosen() {
    setBusy(true)
    try {
      const res = await fetch('/api/admin/storage/delete', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileIds: chosen.map(h => h.fileId) }),
      })
      const body = await res.json().catch(() => ({})) as { results?: { fileId: string; ok: boolean; reason?: string }[]; error?: string }
      if (!res.ok || !body.results) { showError(`Could not delete — ${body.error ?? res.status}`); return }
      // Anything that failed stays ticked, with its reason on the row.
      const failed = body.results.filter(r => !r.ok)
      setPicked(new Set(failed.map(r => r.fileId)))
      setReasons(Object.fromEntries(failed.map(r => [r.fileId, r.reason ?? 'failed'])))
      const done = body.results.length - failed.length
      if (failed.length === 0) showSuccess(`${done} file${done === 1 ? '' : 's'} deleted.`)
      else showError(`Deleted ${done} of ${body.results.length}. The rest are still ticked, with the reason.`)
      setConfirming(false)
      await load()
    } catch {
      showError('Could not delete — no connection.')
    } finally {
      setBusy(false)
    }
  }

  async function saveKeep(keep: KeepKey) {
    setBusy(true)
    try {
      const res = await fetch('/api/admin/storage', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ keep }),
      })
      if (!res.ok) { showError('Could not save — the setting is unchanged.'); return }
      setPendingKeep(null)
      await load()
    } catch {
      showError('Could not save — no connection.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <Card className="p-4 md:p-6">
        <p className="text-[11px] uppercase tracking-widest text-muted font-medium">Storage used</p>
        <p className="mt-1 mb-4 font-display text-4xl text-ink">{formatBytes(data.totalBytes)}</p>
        <div role="img" aria-label={TYPES.map(t => `${t.label} ${formatBytes(data.byType[t.key])}`).join(', ')}
          className="flex h-5 gap-[3px] overflow-hidden rounded-full bg-line">
          {TYPES.map(t => data.byType[t.key] > 0 && (
            <div key={t.key} style={{ flexGrow: data.byType[t.key], background: t.color }} />
          ))}
        </div>
        <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2">
          {TYPES.map(t => (
            <div key={t.key} className="flex items-center gap-2 text-sm">
              <span aria-hidden="true" className="h-3 w-3 rounded-[3px]" style={{ background: t.color }} />
              <span className="text-ink2">{t.label}</span>
              <span className="font-semibold text-ink">{formatBytes(data.byType[t.key])}</span>
            </div>
          ))}
        </div>
      </Card>

      <Card className="p-4 md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-base font-semibold text-ink">Heavy files</p>
            <p className="text-xs text-muted">Over 50 MB, biggest first</p>
          </div>
          <p className="md:hidden rounded-lg bg-bg px-3 py-2 text-xs text-ink2">View only on a phone. Deleting is done on a PC.</p>
          {deletable.length > 0 && (
            <div className="hidden md:flex gap-2">
              <Btn size="sm" variant="secondary" disabled={busy}
                onClick={() => setPicked(allPicked ? new Set() : new Set(deletable.map(h => h.fileId)))}>
                {allPicked ? 'Clear all' : 'Select all'}
              </Btn>
              <Btn size="sm" className="!bg-bad !text-white" disabled={busy || chosen.length === 0} onClick={() => setConfirming(true)}>
                <Trash2 size={14} />
                {chosen.length ? `Delete (${chosen.length} · ${formatBytes(chosenBytes)})` : 'Delete'}
              </Btn>
            </div>
          )}
        </div>

        {data.heavy.length === 0 && <p className="mt-4 text-sm text-muted">No files over 50 MB.</p>}
        <ul className="mt-3 divide-y divide-line border-t border-line">
          {data.heavy.map(h => (
            <li key={h.fileId}>
              <label className="flex min-h-[44px] items-center gap-3 py-3">
                {h.deletable
                  ? <input type="checkbox" checked={picked.has(h.fileId)} onChange={() => toggle(h.fileId)} disabled={busy}
                      className="hidden md:block h-5 w-5 shrink-0 accent-[var(--terracotta)]" />
                  : <span aria-hidden="true" className="hidden md:block h-5 w-5 shrink-0" />}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-ink">{h.name}</span>
                  <span className="block truncate text-xs text-muted">
                    {h.jobTitle ?? 'Untitled job'} · {dayLabel(h.uploadedAt)}
                    {!h.deletable && ' · can’t delete: last completion photo'}
                  </span>
                  {reasons[h.fileId] && <span className="block text-xs text-bad">Not deleted: {reasons[h.fileId]}</span>}
                </span>
                <span className="hidden sm:inline shrink-0 rounded-full border border-line px-2.5 py-0.5 text-[11px] font-semibold text-ink2">
                  {TYPE_LABEL[storageTypeOf(h.name)]}
                </span>
                <span className="w-[72px] shrink-0 text-right text-sm font-semibold text-ink">{formatBytes(h.bytes)}</span>
              </label>
            </li>
          ))}
        </ul>
      </Card>

      <Card className="p-4 md:p-6">
        <p className="text-base font-semibold text-ink">Old job files</p>
        <p className="mb-4 text-xs text-muted">
          Counted from the day a job was completed. Only the files are removed; the job stays on record.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor="files-keep" className="text-sm font-medium text-ink">Keep completed jobs&rsquo; files for</label>
          <span className="md:hidden text-sm font-semibold text-ink">
            {keepLabel(data.keep)} <span className="font-normal text-xs text-muted">· change it on a PC</span>
          </span>
          <select id="files-keep" value={pendingKeep ?? data.keep} disabled={busy}
            onChange={e => setPendingKeep(e.target.value === data.keep ? null : e.target.value as KeepKey)}
            className="hidden md:block rounded-lg border border-line bg-paper px-3 py-2 text-sm text-ink">
            {data.options.map(o => <option key={o} value={o}>{keepLabel(o)}</option>)}
          </select>
        </div>
        {/* A change is never saved by the drop-down alone: it deletes files. */}
        {pendingKeep && (
          <div className="mt-3 hidden md:block space-y-2">
            <p className="text-sm text-bad">
              Change to {keepLabel(pendingKeep)}? Files of jobs completed longer ago than that are deleted for good at the next clean-up.
            </p>
            <div className="flex gap-2">
              <Btn size="sm" onClick={() => saveKeep(pendingKeep)} disabled={busy}>{busy ? 'Saving…' : 'Save'}</Btn>
              <Btn size="sm" variant="secondary" onClick={() => setPendingKeep(null)} disabled={busy}>Cancel</Btn>
            </div>
          </div>
        )}
        <p className="mt-4 rounded-lg bg-bg px-3 py-3 text-sm text-ink">
          Next clean-up (tonight, 4:30 AM) would remove{' '}
          <strong>{data.due.files} file{data.due.files === 1 ? '' : 's'} from {data.due.jobs} job{data.due.jobs === 1 ? '' : 's'}</strong>.
        </p>
      </Card>

      <Modal isOpen={confirming} onClose={() => { if (!busy) setConfirming(false) }} title="Delete files">
        <p className="text-sm text-ink2">
          Delete {chosen.length} file{chosen.length === 1 ? '' : 's'} ({formatBytes(chosenBytes)})? They are removed from their
          jobs for good. This cannot be undone.
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <Btn size="sm" variant="secondary" onClick={() => setConfirming(false)} disabled={busy}>Cancel</Btn>
          <Btn size="sm" className="!bg-bad !text-white" onClick={deleteChosen} disabled={busy}>{busy ? 'Deleting…' : 'Delete'}</Btn>
        </div>
      </Modal>
    </div>
  )
}
