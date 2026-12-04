/**
 * Start saving a stored file to the device under its own name (Nic,
 * 2026-12-03: Download opened a new tab and saved a random code).
 *
 * The link is loaded in a hidden frame, never by a link click or
 * location.assign: the job form holds a "Leave site?" guard while it has
 * unsaved edits, and a top-level navigation to the file would raise it.
 * Throws the reason when the link cannot be made.
 */
export async function startDownload(key: string, filename: string): Promise<void> {
  const res = await fetch('/api/r2/download-url', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ key, filename, download: true }),
  })
  const body = await res.json().catch(() => ({})) as { url?: string; error?: string }
  if (!res.ok || !body.url) throw new Error(body.error ?? `${res.status}`)
  const frame = document.createElement('iframe')
  frame.style.display = 'none'
  frame.src = body.url
  document.body.appendChild(frame)
  // Long enough for the browser to have taken the download over.
  setTimeout(() => frame.remove(), 60_000)
}
