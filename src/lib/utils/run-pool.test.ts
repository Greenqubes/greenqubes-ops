/**
 * Standalone test for the small worker pool that sends a big file's pieces.
 * Run: npx tsx src/lib/utils/run-pool.test.ts — exits 1 on any failure.
 */
import { runPool } from './run-pool'

let failures = 0
function check(name: string, actual: unknown, expected: unknown) {
  const a = JSON.stringify(actual), e = JSON.stringify(expected)
  if (a === e) console.log(`  ✓ ${name}`)
  else { console.error(`  ✗ ${name}\n      expected: ${e}\n      actual:   ${a}`); failures++ }
}
const wait = (ms: number) => new Promise(r => setTimeout(r, ms))

async function main() {
  // Order kept, never more than 3 at once.
  let running = 0, peak = 0
  const jobs = [50, 10, 30, 5, 20, 1, 15].map((ms, i) => async () => {
    running++; peak = Math.max(peak, running)
    await wait(ms)
    running--
    return i
  })
  check('results come back in input order', await runPool(jobs, { concurrency: 3, retries: 0 }), [0, 1, 2, 3, 4, 5, 6])
  check('never more than 3 at once', peak, 3)

  // A piece that fails twice, then works.
  let tries = 0
  const flaky = async () => { if (++tries < 3) throw new Error('drop'); return 'ok' }
  check('a job failing twice then succeeding resolves', await runPool([flaky], { concurrency: 3, retries: 3 }), ['ok'])

  // A piece that never works stops everything.
  let dead = 0, laterStarted = 0
  const always = async () => { dead++; throw new Error('storage 503') }
  const later = async () => { laterStarted++; return 1 }
  const err = await runPool([always, later, later], { concurrency: 1, retries: 3 }).then(() => null, e => (e as Error).message)
  check('a job out of retries rejects with its reason', err, 'storage 503')
  check('it was tried 4 times (1 + 3 retries)', dead, 4)
  check('later jobs never start', laterStarted, 0)

  // Cancel.
  const ac = new AbortController()
  ac.abort()
  let started = 0
  const aborted = await runPool([async () => { started++ }], { concurrency: 3, retries: 3, signal: ac.signal }).then(() => 'resolved', () => 'rejected')
  check('an aborted signal rejects', aborted, 'rejected')
  check('…without starting anything', started, 0)

  check('no jobs → empty result', await runPool([], { concurrency: 3, retries: 0 }), [])

  if (failures) { console.error(`\n${failures} failed`); process.exit(1) }
  console.log('\nall passed')
}
void main()
