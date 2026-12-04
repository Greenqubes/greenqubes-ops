/**
 * Standalone test for the check that a storage key really sits in one job's
 * own folder — what stops a chunked upload being signed, joined or cancelled
 * in someone else's job. Run: npx tsx src/lib/storage/upload-target.test.ts
 * Exits 1 on any failure.
 */
import { keyInJobFolder } from './upload-target'

let failures = 0
function check(name: string, actual: unknown, expected: unknown) {
  const a = JSON.stringify(actual), e = JSON.stringify(expected)
  if (a === e) console.log(`  ✓ ${name}`)
  else { console.error(`  ✗ ${name}\n      expected: ${e}\n      actual:   ${a}`); failures++ }
}

const folder = '2026-12-02_sushiro_ab12cd34'
const key = `jobs/${folder}/completion/x.jpg`
check('a key in the job\'s own folder', keyInJobFolder(key, folder), true)
check('the same key against another job', keyInJobFolder(key, '2026-12-02_tangs_ffff0000'), false)
check('a folder that is only a prefix of the real one', keyInJobFolder(key, '2026-12-02_sushiro'), false)
check('traversal', keyInJobFolder('jobs/f/../g/x.jpg', 'f'), false)
check('an empty segment', keyInJobFolder('jobs/f//x.jpg', 'f'), false)
check('another area of the bucket', keyInJobFolder('asst-chat/u/a.png', 'f'), false)
check('an empty key', keyInJobFolder('', 'f'), false)
check('an empty folder', keyInJobFolder('jobs//completion/x.jpg', ''), false)
check('the folder itself, no file', keyInJobFolder('jobs/f/', 'f'), false)

if (failures) { console.error(`\n${failures} failed`); process.exit(1) }
console.log('\nall passed')
