// Gallery Share holds the whole file in memory before the phone's share sheet
// takes it, so a share (one file or a ticked batch) is capped.
export const SHARE_MAX_BYTES = 200 * 1024 * 1024

/** `bytes` null = the size is not known yet; the caller re-checks once fetched. */
export function shareVerdict(bytes: number | null, runningTotal: number): 'ok' | 'too-big' {
  return (bytes ?? 0) + runningTotal > SHARE_MAX_BYTES ? 'too-big' : 'ok'
}
