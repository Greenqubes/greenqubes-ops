/**
 * Standalone test for the Gallery Share size rule (a shared file is held in
 * memory, so there is a cap). Run: npx tsx src/lib/utils/share-rules.test.ts
 * Exits 1 on any failure.
 */
import { SHARE_MAX_BYTES, shareVerdict } from './share-rules'

let failures = 0
function check(name: string, actual: unknown, expected: unknown) {
  const a = JSON.stringify(actual), e = JSON.stringify(expected)
  if (a === e) console.log(`  ✓ ${name}`)
  else { console.error(`  ✗ ${name}\n      expected: ${e}\n      actual:   ${a}`); failures++ }
}

check('exactly 200 MB is fine', shareVerdict(SHARE_MAX_BYTES, 0), 'ok')
check('one byte over is too big', shareVerdict(SHARE_MAX_BYTES + 1, 0), 'too-big')
check('unknown size is let through (re-checked once fetched)', shareVerdict(null, 0), 'ok')
check('a batch is capped as a whole', shareVerdict(1, SHARE_MAX_BYTES), 'too-big')

if (failures) { console.error(`\n${failures} failed`); process.exit(1) }
console.log('\nall passed')
