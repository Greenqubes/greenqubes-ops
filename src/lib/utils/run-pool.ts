/**
 * Run jobs a few at a time, retrying each one that fails. Results come back
 * in input order. Once a job is out of retries, no further job starts and the
 * pool rejects with that job's error. Used to send a big file's pieces.
 */
export async function runPool<T>(
  jobs: Array<() => Promise<T>>,
  opts: { concurrency: number; retries: number; signal?: AbortSignal },
): Promise<T[]> {
  const results = new Array<T>(jobs.length)
  let next = 0
  let failed = false
  const stopped = () => failed || !!opts.signal?.aborted

  async function worker() {
    while (!stopped() && next < jobs.length) {
      const i = next++
      for (let attempt = 0; ; attempt++) {
        try { results[i] = await jobs[i](); break }
        catch (e) {
          if (attempt >= opts.retries || stopped()) { failed = true; throw e }
          // A short, growing pause: a dropped connection needs a moment.
          await new Promise(r => setTimeout(r, 500 * 2 ** attempt))
        }
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(opts.concurrency, jobs.length) }, worker))
  if (opts.signal?.aborted) throw new DOMException('Aborted', 'AbortError')
  return results
}
